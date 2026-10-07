-- StarTech Career CRM: schema, indexes, triggers.
-- Roles and Row Level Security live in 20261007000200_security.sql;
-- business logic (call logging, assignment, import, reports) in 20261007000300_functions.sql.

-- ─── Types ──────────────────────────────────────────────────────────────────────

create type public.app_role as enum ('admin', 'sales_manager', 'career_advisor', 'lead_gen');

-- Keys match the Lead Desk stages (src/lib/stages.ts).
create type public.lead_stage as enum (
  'new', 'attempting', 'callback', 'interested', 'consultation_booked', 'consultation_done',
  'proposal_sent', 'payment_pending', 'enrolled', 'nurture', 'lost', 'invalid'
);

create type public.lead_market as enum ('USA', 'Canada');

create type public.call_outcome as enum (
  'no_answer', 'voicemail', 'busy', 'call_back', 'interested', 'consultation_booked',
  'not_interested', 'wrong_number', 'do_not_call'
);

-- ─── Tables ─────────────────────────────────────────────────────────────────────

-- One row per CRM user, created by a trigger when an Admin creates the auth account.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null,
  email text not null,
  role public.app_role not null default 'career_advisor',
  active boolean not null default true,
  must_change_password boolean not null default true,
  zoom_user_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index profiles_email_key on public.profiles (lower(email));

create table public.vendors (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  cost_per_lead_usd numeric(10, 2) not null default 0 check (cost_per_lead_usd >= 0),
  contact text,
  notes text,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index vendors_name_key on public.vendors (lower(name));

create table public.import_batches (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid references public.vendors (id) on delete set null,
  file_name text not null,
  sheet_name text,
  list_name text not null,
  rows_total integer not null default 0,
  rows_added integer not null default 0,
  rows_duplicate integer not null default 0,        -- already in the CRM
  rows_in_file_duplicate integer not null default 0, -- repeated inside the file
  rows_missing_contact integer not null default 0,   -- no name, or neither phone nor email
  rows_removed integer not null default 0,           -- removed by undo
  status text not null default 'importing' check (status in ('importing', 'completed', 'undone')),
  imported_by uuid references public.profiles (id) on delete set null default auth.uid(),
  imported_at timestamptz not null default now(),
  completed_at timestamptz,
  undone_at timestamptz,
  undone_by uuid references public.profiles (id) on delete set null
);
create index import_batches_imported_at_idx on public.import_batches (imported_at desc);
create index import_batches_imported_by_idx on public.import_batches (imported_by);

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (length(trim(full_name)) > 0),
  phone_e164 text check (phone_e164 ~ '^\+[1-9][0-9]{6,14}$'),
  email text check (email = lower(email)),
  linkedin_url text,
  university text,
  grad_date text,
  target_role text,
  visa_status text,
  market public.lead_market,
  timezone text,
  stage public.lead_stage not null default 'new',
  owner_id uuid references public.profiles (id) on delete set null,
  vendor_id uuid references public.vendors (id) on delete set null,
  batch_id uuid references public.import_batches (id) on delete set null,
  imported_by uuid references public.profiles (id) on delete set null default auth.uid(),
  attempts integer not null default 0 check (attempts >= 0),
  last_called_at timestamptz,
  next_follow_up_at timestamptz,
  dnc boolean not null default false,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint leads_contact_required check (phone_e164 is not null or email is not null)
);
-- Duplicate protection (PLAN.md): one lead per phone, per email and per LinkedIn profile.
create unique index leads_phone_key on public.leads (phone_e164);
create unique index leads_email_key on public.leads (lower(email));
create unique index leads_linkedin_key on public.leads (lower(linkedin_url));
create index leads_owner_queue_idx on public.leads (owner_id, next_follow_up_at);
create index leads_stage_idx on public.leads (stage);
create index leads_batch_idx on public.leads (batch_id);
create index leads_vendor_idx on public.leads (vendor_id);
create index leads_imported_by_idx on public.leads (imported_by);
create index leads_created_at_idx on public.leads (created_at desc);

create table public.calls (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads (id) on delete cascade,
  user_id uuid references public.profiles (id) on delete set null default auth.uid(),
  direction text not null default 'outbound' check (direction in ('outbound', 'inbound')),
  started_at timestamptz not null default now(),
  duration_sec integer check (duration_sec >= 0),
  outcome public.call_outcome not null,
  note text,
  stage_before public.lead_stage,
  stage_after public.lead_stage,
  follow_up_at timestamptz,
  zoom_call_id text unique,
  recording_url text,
  summary text,
  created_at timestamptz not null default now()
);
create index calls_lead_idx on public.calls (lead_id, started_at desc);
create index calls_user_idx on public.calls (user_id, started_at desc);
create index calls_started_at_idx on public.calls (started_at desc);

create table public.stage_history (
  id bigint generated always as identity primary key,
  lead_id uuid not null references public.leads (id) on delete cascade,
  from_stage public.lead_stage,
  to_stage public.lead_stage not null,
  changed_by uuid references public.profiles (id) on delete set null,
  changed_at timestamptz not null default now(),
  source text not null default 'edit'
);
create index stage_history_lead_idx on public.stage_history (lead_id, changed_at desc);
create index stage_history_changed_at_idx on public.stage_history (changed_at desc);

create table public.audit_log (
  id bigint generated always as identity primary key,
  user_id uuid references public.profiles (id) on delete set null,
  action text not null,
  entity text not null,
  entity_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_log_created_at_idx on public.audit_log (created_at desc);
create index audit_log_entity_idx on public.audit_log (entity, entity_id);

-- ─── Triggers: timestamps, profiles, history and audit ─────────────────────────

create function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();
create trigger vendors_updated_at before update on public.vendors
  for each row execute function public.set_updated_at();
create trigger leads_updated_at before update on public.leads
  for each row execute function public.set_updated_at();

-- Writes one audit row as the signed-in user. Used by triggers and functions only.
create function public.write_audit(p_action text, p_entity text, p_entity_id text, p_details jsonb default '{}'::jsonb)
returns void
language sql security definer set search_path = '' as $$
  insert into public.audit_log (user_id, action, entity, entity_id, details)
  values (
    (select id from public.profiles where id = auth.uid()),
    p_action, p_entity, p_entity_id, coalesce(p_details, '{}'::jsonb)
  );
$$;

-- A new auth user gets a profile. Role and the first-login flag come from app_metadata,
-- which only the server (secret key) can set; sign-up is disabled in Supabase Auth.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, email, role, must_change_password)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(new.email, '@', 1)),
    lower(new.email),
    coalesce((new.raw_app_meta_data ->> 'role')::public.app_role, 'career_advisor'),
    coalesce((new.raw_app_meta_data ->> 'must_change_password')::boolean, true)
  );
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Where a stage change came from ('call', 'board', 'bulk', 'import', 'edit').
-- Functions set it per transaction with set_config('app.change_source', ..., true).
create function public.change_source() returns text
language sql stable set search_path = '' as $$
  select coalesce(nullif(current_setting('app.change_source', true), ''), 'edit');
$$;

create function public.leads_history() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_changes jsonb := '{}'::jsonb;
  v_key text;
  v_old jsonb;
  v_new jsonb;
begin
  if tg_op = 'INSERT' then
    insert into public.stage_history (lead_id, from_stage, to_stage, changed_by, source)
    values (new.id, null, new.stage, auth.uid(), case when new.batch_id is null then public.change_source() else 'import' end);
    -- Imports write one audit row per batch instead of one per lead.
    if new.batch_id is null then
      perform public.write_audit('lead.create', 'lead', new.id::text, jsonb_build_object('name', new.full_name));
    end if;
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if new.stage is distinct from old.stage then
      insert into public.stage_history (lead_id, from_stage, to_stage, changed_by, source)
      values (new.id, old.stage, new.stage, auth.uid(), public.change_source());
    end if;
    v_old := to_jsonb(old);
    v_new := to_jsonb(new);
    for v_key in select jsonb_object_keys(v_new) loop
      if v_key not in ('updated_at') and v_new -> v_key is distinct from v_old -> v_key then
        v_changes := v_changes || jsonb_build_object(v_key, jsonb_build_array(v_old -> v_key, v_new -> v_key));
      end if;
    end loop;
    if v_changes <> '{}'::jsonb then
      perform public.write_audit('lead.update', 'lead', new.id::text,
        jsonb_build_object('source', public.change_source(), 'changes', v_changes));
    end if;
    return new;
  end if;

  -- DELETE: undo of an import logs one row for the whole batch.
  if public.change_source() <> 'undo' then
    perform public.write_audit('lead.delete', 'lead', old.id::text,
      jsonb_build_object('name', old.full_name, 'stage', old.stage, 'batch_id', old.batch_id));
  end if;
  return old;
end $$;

create trigger leads_history after insert or update or delete on public.leads
  for each row execute function public.leads_history();

create function public.calls_audit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.write_audit('call.log', 'call', new.id::text, jsonb_build_object(
    'lead_id', new.lead_id, 'outcome', new.outcome, 'stage_before', new.stage_before, 'stage_after', new.stage_after));
  return new;
end $$;

create trigger calls_audit after insert on public.calls
  for each row execute function public.calls_audit();

create function public.profiles_audit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform public.write_audit('user.create', 'user', new.id::text,
      jsonb_build_object('email', new.email, 'role', new.role));
  elsif new.role is distinct from old.role or new.active is distinct from old.active
        or new.full_name is distinct from old.full_name then
    perform public.write_audit('user.update', 'user', new.id::text, jsonb_build_object(
      'email', new.email,
      'role', jsonb_build_array(old.role, new.role),
      'active', jsonb_build_array(old.active, new.active),
      'full_name', jsonb_build_array(old.full_name, new.full_name)));
  end if;
  return new;
end $$;

create trigger profiles_audit after insert or update on public.profiles
  for each row execute function public.profiles_audit();

create function public.vendors_audit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    perform public.write_audit('vendor.delete', 'vendor', old.id::text, jsonb_build_object('name', old.name));
    return old;
  end if;
  perform public.write_audit(case when tg_op = 'INSERT' then 'vendor.create' else 'vendor.update' end,
    'vendor', new.id::text, jsonb_build_object('name', new.name, 'cost_per_lead_usd', new.cost_per_lead_usd));
  return new;
end $$;

create trigger vendors_audit after insert or update or delete on public.vendors
  for each row execute function public.vendors_audit();

create function public.import_batches_audit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform public.write_audit('import.start', 'import_batch', new.id::text,
      jsonb_build_object('file', new.file_name, 'list', new.list_name, 'vendor_id', new.vendor_id));
  elsif new.status is distinct from old.status then
    perform public.write_audit('import.' || case new.status when 'completed' then 'complete' when 'undone' then 'undo' else new.status end,
      'import_batch', new.id::text, jsonb_build_object(
        'file', new.file_name, 'rows_total', new.rows_total, 'rows_added', new.rows_added,
        'rows_duplicate', new.rows_duplicate, 'rows_in_file_duplicate', new.rows_in_file_duplicate,
        'rows_missing_contact', new.rows_missing_contact, 'rows_removed', new.rows_removed));
  end if;
  return new;
end $$;

create trigger import_batches_audit after insert or update on public.import_batches
  for each row execute function public.import_batches_audit();
