-- Google Sheet sync. An Admin connects a sheet tab (Settings > Integrations); every 10 minutes
-- (pg_cron + pg_net, scheduled by scripts/provision.mjs) and on "Sync now" the app:
--   sheet → CRM: adds new rows as leads (with the usual duplicate checks) and copies edits to
--                contact fields (name, phone, email, LinkedIn, university) onto the lead;
--   CRM → sheet: writes CRM ID, Stage, Last outcome, Owner and Next follow-up columns back.
-- Conflict rule: the sheet wins for contact fields, the CRM wins for stage and call data.
-- The sync runs on the server with the secret key; Admins read and configure through RLS.

create table public.sheet_syncs (
  id uuid primary key default gen_random_uuid(),
  spreadsheet_id text not null constraint sheet_syncs_spreadsheet_id_format check (spreadsheet_id ~ '^[A-Za-z0-9_-]{20,100}$'),
  spreadsheet_title text not null default '',
  sheet_id bigint not null,
  sheet_title text not null,
  -- CRM field → sheet header name, e.g. {"full_name": "Name", "phone": "Mobile"}. By name, so
  -- moving columns around in the sheet doesn't break the sync.
  mapping jsonb not null constraint sheet_syncs_mapping_object check (jsonb_typeof(mapping) = 'object'),
  vendor_id uuid references public.vendors (id) on delete set null,
  list_name text not null constraint sheet_syncs_list_name_length check (length(trim(list_name)) between 1 and 120),
  -- Leads added by this sync belong to one import batch (shows in Import history and filters).
  batch_id uuid references public.import_batches (id) on delete set null,
  enabled boolean not null default true,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  -- Set while a run is in progress so the schedule and "Sync now" never overlap.
  running_since timestamptz,
  last_synced_at timestamptz,
  last_status text constraint sheet_syncs_last_status check (last_status in ('ok', 'partial', 'failed')),
  last_error text,
  constraint sheet_syncs_one_per_tab unique (spreadsheet_id, sheet_id)
);

-- Which leads a sync manages: ones it added, and existing leads a sheet row matched.
create table public.sheet_sync_links (
  sync_id uuid not null references public.sheet_syncs (id) on delete cascade,
  lead_id uuid not null references public.leads (id) on delete cascade,
  linked_at timestamptz not null default now(),
  primary key (sync_id, lead_id)
);
create index sheet_sync_links_lead_idx on public.sheet_sync_links (lead_id);

-- The sync log.
create table public.sheet_sync_runs (
  id uuid primary key default gen_random_uuid(),
  sync_id uuid not null references public.sheet_syncs (id) on delete cascade,
  trigger text not null constraint sheet_sync_runs_trigger check (trigger in ('schedule', 'manual', 'setup')),
  run_by uuid references public.profiles (id) on delete set null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null default 'running' constraint sheet_sync_runs_status check (status in ('running', 'ok', 'partial', 'failed')),
  rows_added integer not null default 0,
  rows_updated integer not null default 0,
  rows_matched integer not null default 0,
  rows_skipped integer not null default 0,
  rows_errors integer not null default 0,
  -- [{"line": 12, "kind": "skipped" | "error", "message": "..."}], first 100.
  messages jsonb not null default '[]'::jsonb,
  -- Why the whole run failed (sheet not shared, column removed, ...).
  error text
);
create index sheet_sync_runs_sync_idx on public.sheet_sync_runs (sync_id, started_at desc);

-- ─── Access ─────────────────────────────────────────────────────────────────────

alter table public.sheet_syncs enable row level security;
alter table public.sheet_sync_links enable row level security;
alter table public.sheet_sync_runs enable row level security;

create policy "sheet syncs: admins read" on public.sheet_syncs for select to authenticated using ((select public.has_role('admin')));
create policy "sheet syncs: admins add" on public.sheet_syncs for insert to authenticated with check ((select public.has_role('admin')));
create policy "sheet syncs: admins change" on public.sheet_syncs for update to authenticated
  using ((select public.has_role('admin'))) with check ((select public.has_role('admin')));
create policy "sheet syncs: admins remove" on public.sheet_syncs for delete to authenticated using ((select public.has_role('admin')));
create policy "sheet sync links: admins read" on public.sheet_sync_links for select to authenticated using ((select public.has_role('admin')));
create policy "sheet sync runs: admins read" on public.sheet_sync_runs for select to authenticated using ((select public.has_role('admin')));

revoke all on public.sheet_syncs, public.sheet_sync_links, public.sheet_sync_runs from anon;
grant select, insert, update, delete on public.sheet_syncs to authenticated;
revoke insert, update, delete, truncate on public.sheet_sync_links, public.sheet_sync_runs from authenticated;
grant select on public.sheet_sync_links, public.sheet_sync_runs to authenticated;
grant all on public.sheet_syncs, public.sheet_sync_links, public.sheet_sync_runs to service_role;

-- Connecting, changing and removing a sheet go in the audit log.
create function public.sheet_syncs_audit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform public.write_audit('sheet.connect', 'sheet_sync', new.id::text,
      jsonb_build_object('name', new.list_name, 'sheet', new.spreadsheet_title, 'tab', new.sheet_title));
  elsif tg_op = 'DELETE' then
    perform public.write_audit('sheet.disconnect', 'sheet_sync', old.id::text,
      jsonb_build_object('name', old.list_name, 'sheet', old.spreadsheet_title, 'tab', old.sheet_title));
    return old;
  elsif new.mapping is distinct from old.mapping or new.enabled is distinct from old.enabled
        or new.vendor_id is distinct from old.vendor_id or new.list_name is distinct from old.list_name then
    perform public.write_audit('sheet.update', 'sheet_sync', new.id::text,
      jsonb_build_object('name', new.list_name, 'sheet', new.spreadsheet_title, 'tab', new.sheet_title,
        'enabled', jsonb_build_array(old.enabled, new.enabled)));
  end if;
  return new;
end $$;

create trigger sheet_syncs_audit after insert or update or delete on public.sheet_syncs
  for each row execute function public.sheet_syncs_audit();

-- ─── Functions the sync calls (secret key only) ─────────────────────────────────

-- Adds cleaned rows as leads in the sync's batch and links them. A row that collides with an
-- existing phone, email or LinkedIn (a race with another import) comes back with a problem.
create function public.sheet_sync_insert(p_sync_id uuid, p_rows jsonb)
returns table (row_idx integer, new_lead_id uuid, problem text)
language plpgsql security definer set search_path = '' as $$
declare
  v_sync public.sheet_syncs;
  v_batch uuid;
  v_id uuid;
  v_added integer := 0;
  r record;
begin
  select * into v_sync from public.sheet_syncs where id = p_sync_id;
  if not found then
    raise exception 'Sheet sync not found' using errcode = 'P0002';
  end if;
  v_batch := v_sync.batch_id;
  if v_batch is null then
    insert into public.import_batches (vendor_id, file_name, sheet_name, list_name, status, imported_by, completed_at)
    values (v_sync.vendor_id, coalesce(nullif(v_sync.spreadsheet_title, ''), 'Google Sheet'), v_sync.sheet_title,
            v_sync.list_name, 'completed', v_sync.created_by, now())
    returning id into v_batch;
    update public.sheet_syncs set batch_id = v_batch where id = p_sync_id;
  end if;

  perform set_config('app.change_source', 'sheet', true);

  for r in
    select (x.ordinality - 1)::integer as idx, x.*
      from rows from (jsonb_to_recordset(p_rows) as (
        full_name text, phone_e164 text, email text, linkedin_url text, university text, grad_date text,
        target_role text, visa_status text, market text, timezone text, stage text, notes text, dnc boolean)
      ) with ordinality as x
  loop
    begin
      insert into public.leads (
        full_name, phone_e164, email, linkedin_url, university, grad_date, target_role, visa_status,
        market, timezone, stage, vendor_id, batch_id, imported_by, notes, dnc
      ) values (
        trim(r.full_name), r.phone_e164, lower(r.email), r.linkedin_url, r.university, r.grad_date, r.target_role,
        r.visa_status, r.market::public.lead_market, r.timezone, coalesce(r.stage, 'new')::public.lead_stage,
        v_sync.vendor_id, v_batch, v_sync.created_by, r.notes, coalesce(r.dnc, false)
      ) returning id into v_id;
      insert into public.sheet_sync_links (sync_id, lead_id) values (p_sync_id, v_id);
      v_added := v_added + 1;
      row_idx := r.idx; new_lead_id := v_id; problem := null;
    exception
      when unique_violation then
        row_idx := r.idx; new_lead_id := null; problem := 'Already in the CRM';
      when check_violation or invalid_text_representation then
        row_idx := r.idx; new_lead_id := null; problem := 'Needs a name and a valid phone or email';
    end;
    return next;
  end loop;

  update public.import_batches
     set rows_added = rows_added + v_added, rows_total = rows_total + v_added
   where id = v_batch;
end $$;

-- Links existing leads that a new sheet row matched by phone, email or LinkedIn.
create function public.sheet_sync_link(p_sync_id uuid, p_lead_ids uuid[]) returns integer
language sql security definer set search_path = '' as $$
  with added as (
    insert into public.sheet_sync_links (sync_id, lead_id)
    select p_sync_id, id from public.leads where id = any (p_lead_ids)
    on conflict do nothing
    returning 1
  )
  select count(*)::integer from added;
$$;

-- Copies contact-field edits from the sheet onto leads. Only the keys sent change. A value that
-- already belongs to another lead comes back as a problem and that lead is left as it was.
create function public.sheet_sync_update(p_rows jsonb)
returns table (out_lead_id uuid, problem text)
language plpgsql security definer set search_path = '' as $$
declare
  r jsonb;
begin
  perform set_config('app.change_source', 'sheet', true);
  for r in select value from jsonb_array_elements(p_rows) loop
    begin
      update public.leads set
        full_name = coalesce(r ->> 'full_name', full_name),
        phone_e164 = coalesce(r ->> 'phone_e164', phone_e164),
        email = coalesce(lower(r ->> 'email'), email),
        linkedin_url = coalesce(r ->> 'linkedin_url', linkedin_url),
        university = coalesce(r ->> 'university', university),
        market = coalesce((r ->> 'market')::public.lead_market, market),
        timezone = coalesce(r ->> 'timezone', timezone)
      where id = (r ->> 'lead_id')::uuid;
      out_lead_id := (r ->> 'lead_id')::uuid; problem := null;
    exception
      when unique_violation then
        out_lead_id := (r ->> 'lead_id')::uuid; problem := 'That phone, email or LinkedIn already belongs to another lead';
      when check_violation then
        out_lead_id := (r ->> 'lead_id')::uuid; problem := 'That value isn''t valid for a lead';
    end;
    return next;
  end loop;
end $$;

-- What the sync writes back to the sheet for each lead.
create function public.sheet_sync_status(p_lead_ids uuid[])
returns table (lead_id uuid, stage text, owner_name text, next_follow_up_at timestamptz, last_outcome text)
language sql stable security definer set search_path = '' as $$
  select l.id, l.stage::text, p.display_name, l.next_follow_up_at, c.outcome::text
    from public.leads l
    left join public.profiles p on p.id = l.owner_id
    left join lateral (
      select outcome from public.calls where calls.lead_id = l.id order by started_at desc limit 1
    ) c on true
   where l.id = any (p_lead_ids);
$$;

-- The sync log keeps the last 200 runs per sheet.
create function public.sheet_sync_prune_runs() returns integer
language sql security definer set search_path = '' as $$
  with old as (
    delete from public.sheet_sync_runs r
     where r.id in (
       select id from (
         select id, row_number() over (partition by sync_id order by started_at desc) as n from public.sheet_sync_runs
       ) ranked where n > 200
     )
    returning 1
  )
  select count(*)::integer from old;
$$;

revoke execute on function public.sheet_syncs_audit() from public, anon, authenticated;
revoke execute on function public.sheet_sync_prune_runs() from public, anon, authenticated;
grant execute on function public.sheet_sync_prune_runs() to service_role;
revoke execute on function public.sheet_sync_insert(uuid, jsonb) from public, anon, authenticated;
revoke execute on function public.sheet_sync_link(uuid, uuid[]) from public, anon, authenticated;
revoke execute on function public.sheet_sync_update(jsonb) from public, anon, authenticated;
revoke execute on function public.sheet_sync_status(uuid[]) from public, anon, authenticated;
grant execute on function public.sheet_sync_insert(uuid, jsonb) to service_role;
grant execute on function public.sheet_sync_link(uuid, uuid[]) to service_role;
grant execute on function public.sheet_sync_update(jsonb) to service_role;
grant execute on function public.sheet_sync_status(uuid[]) to service_role;
