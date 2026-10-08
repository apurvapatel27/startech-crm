-- Zoom Phone calling inside the CRM.
--   * A call placed from the CRM (Zoom Phone Smart Embed) is saved when it ends, with its
--     start time, length and Zoom call ID, before the caller picks the outcome. Until then its
--     outcome is empty ("not logged yet").
--   * Calls made outside the CRM arrive by Zoom Phone webhook and are matched to a lead by
--     phone number and to a CRM user by email (or a cached Zoom user ID).
--   * Recording links are saved when Zoom sends them.

alter table public.calls alter column outcome drop not null;
alter table public.calls add column source text not null default 'crm'
  constraint calls_source_check check (source in ('crm', 'zoom', 'zoom_webhook'));
alter table public.calls add constraint calls_recording_url_https check (recording_url is null or recording_url ~ '^https://');
-- Zoom's webhooks name a call differently from the Smart Embed; the webhook's ID is kept here
-- once the two are matched, so later events (the recording) find the same row.
alter table public.calls add column zoom_alt_id text;
create unique index calls_zoom_alt_id_key on public.calls (zoom_alt_id) where zoom_alt_id is not null;

-- profiles.zoom_user_id (from the first schema) caches Zoom's ID for a CRM user, learned the
-- first time a webhook names them.
create unique index profiles_zoom_user_id_key on public.profiles (zoom_user_id) where zoom_user_id is not null;

create index calls_pending_idx on public.calls (lead_id) where outcome is null;

-- A caller fills in the outcome of a Zoom call on a lead they can work: their own call, or one
-- Zoom logged without a matching CRM user.
create policy "calls: callers complete their Zoom calls"
  on public.calls for update to authenticated
  using (
    outcome is null
    and (user_id is null or user_id = (select auth.uid()))
    and (
      (select public.has_role('admin', 'sales_manager'))
      or ((select public.has_role('career_advisor'))
          and exists (select 1 from public.leads l where l.id = calls.lead_id and l.owner_id = (select auth.uid())))
    )
  )
  with check (user_id = (select auth.uid()));

-- Completing a call sets the outcome and what follows from it; the facts Zoom recorded stay.
create function public.calls_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if auth.uid() is not null and public.my_role() is distinct from 'admin' then
    if new.lead_id is distinct from old.lead_id or new.started_at is distinct from old.started_at
       or new.direction is distinct from old.direction or new.zoom_call_id is distinct from old.zoom_call_id
       or new.zoom_alt_id is distinct from old.zoom_alt_id or new.source is distinct from old.source
       or (new.recording_url is distinct from old.recording_url and current_setting('app.call_recording', true) is distinct from 'on')
       or (old.duration_sec is not null and new.duration_sec is distinct from old.duration_sec) then
      raise exception 'Only the outcome of a call can be changed' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

create trigger calls_guard before update on public.calls
  for each row execute function public.calls_guard();

-- The audit log gets "call.zoom" when a Zoom call is saved and "call.log" when its outcome is.
create or replace function public.calls_audit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform public.write_audit(case when new.outcome is null then 'call.zoom' else 'call.log' end, 'call', new.id::text,
      jsonb_build_object('lead_id', new.lead_id, 'outcome', new.outcome, 'stage_before', new.stage_before,
        'stage_after', new.stage_after, 'source', new.source, 'duration_sec', new.duration_sec));
  elsif old.outcome is null and new.outcome is not null then
    perform public.write_audit('call.log', 'call', new.id::text, jsonb_build_object(
      'lead_id', new.lead_id, 'outcome', new.outcome, 'stage_before', new.stage_before, 'stage_after', new.stage_after,
      'source', new.source));
  end if;
  return new;
end $$;

drop trigger calls_audit on public.calls;
create trigger calls_audit after insert or update on public.calls
  for each row execute function public.calls_audit();

-- ─── Call logging, now able to complete a saved Zoom call ───────────────────────

drop function public.log_call(uuid, public.call_outcome, text, timestamptz, integer);
create function public.log_call(
  p_lead_id uuid,
  p_outcome public.call_outcome,
  p_note text default null,
  p_follow_up_at timestamptz default null,
  p_duration_sec integer default null,
  p_call_id uuid default null
) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  v_lead public.leads;
  v_stage public.lead_stage;
  v_follow timestamptz;
  v_attempts integer;
  v_dnc boolean;
  v_call_id uuid;
  v_no_contact boolean := p_outcome in ('no_answer', 'voicemail', 'busy');
begin
  if not public.has_role('admin', 'sales_manager', 'career_advisor') then
    raise exception 'Your role cannot log calls' using errcode = '42501';
  end if;

  select * into v_lead from public.leads where id = p_lead_id for update;
  if not found then
    raise exception 'Lead not found, or it is not assigned to you' using errcode = 'P0002';
  end if;

  if p_call_id is not null and not exists (
    select 1 from public.calls where id = p_call_id and lead_id = p_lead_id and outcome is null
  ) then
    raise exception 'That call already has an outcome' using errcode = 'P0002';
  end if;

  v_attempts := v_lead.attempts + 1;
  v_stage := v_lead.stage;
  v_dnc := v_lead.dnc;

  if v_no_contact then
    if v_lead.stage = 'new' then v_stage := 'attempting'; end if;
    if v_attempts >= 6 and v_stage in ('new', 'attempting') then
      v_stage := 'nurture';
      v_follow := coalesce(p_follow_up_at, now() + interval '30 days');
    else
      v_follow := coalesce(p_follow_up_at, now() + interval '1 day');
    end if;
  elsif p_outcome = 'call_back' then
    if public.stage_rank(v_lead.stage) < public.stage_rank('callback') then v_stage := 'callback'; end if;
    v_follow := coalesce(p_follow_up_at, now() + interval '1 day');
  elsif p_outcome = 'interested' then
    if public.stage_rank(v_lead.stage) < public.stage_rank('interested') then v_stage := 'interested'; end if;
    v_follow := coalesce(p_follow_up_at, now() + interval '1 day');
  elsif p_outcome = 'consultation_booked' then
    if public.stage_rank(v_lead.stage) < public.stage_rank('consultation_booked') then v_stage := 'consultation_booked'; end if;
    v_follow := coalesce(p_follow_up_at, now() + interval '1 day');
  elsif p_outcome = 'not_interested' then
    v_stage := 'lost';
    v_follow := null;
  elsif p_outcome = 'wrong_number' then
    v_stage := 'invalid';
    v_follow := null;
  elsif p_outcome = 'do_not_call' then
    v_stage := 'lost';
    v_follow := null;
    v_dnc := true;
  end if;

  perform set_config('app.change_source', 'call', true);

  update public.leads
     set stage = v_stage,
         attempts = v_attempts,
         last_called_at = now(),
         next_follow_up_at = v_follow,
         dnc = v_dnc
   where id = p_lead_id;

  if p_call_id is null then
    insert into public.calls (lead_id, user_id, outcome, note, duration_sec, stage_before, stage_after, follow_up_at)
    values (p_lead_id, auth.uid(), p_outcome, nullif(trim(p_note), ''), p_duration_sec, v_lead.stage, v_stage, v_follow)
    returning id into v_call_id;
  else
    update public.calls
       set outcome = p_outcome, note = nullif(trim(p_note), ''), user_id = auth.uid(),
           duration_sec = coalesce(duration_sec, p_duration_sec),
           stage_before = v_lead.stage, stage_after = v_stage, follow_up_at = v_follow
     where id = p_call_id and lead_id = p_lead_id and outcome is null
    returning id into v_call_id;
    if v_call_id is null then
      raise exception 'That call already has an outcome' using errcode = 'P0002';
    end if;
  end if;

  return jsonb_build_object(
    'call_id', v_call_id, 'stage_before', v_lead.stage, 'stage', v_stage,
    'attempts', v_attempts, 'next_follow_up_at', v_follow, 'dnc', v_dnc);
end $$;

-- ─── Calls placed from the CRM ──────────────────────────────────────────────────

-- Saves a call the moment it ends (or returns the row Zoom's webhook already made).
create function public.record_zoom_call(
  p_lead_id uuid,
  p_zoom_call_id text,
  p_started_at timestamptz,
  p_duration_sec integer,
  p_direction text default 'outbound'
) returns table (call_id uuid, outcome public.call_outcome)
language plpgsql security invoker set search_path = '' as $$
#variable_conflict use_column
declare
  v_existing public.calls;
begin
  if not public.has_role('admin', 'sales_manager', 'career_advisor') then
    raise exception 'Your role cannot log calls' using errcode = '42501';
  end if;
  if coalesce(trim(p_zoom_call_id), '') = '' or length(p_zoom_call_id) > 200 then
    raise exception 'Missing Zoom call ID' using errcode = '22023';
  end if;

  select * into v_existing from public.calls c where c.zoom_call_id = p_zoom_call_id;
  if found then
    if v_existing.lead_id <> p_lead_id then
      raise exception 'That Zoom call belongs to another lead' using errcode = '22023';
    end if;
    -- A webhook may have saved it first, without a CRM user or with a rounder length.
    if v_existing.outcome is null and (v_existing.user_id is null or v_existing.user_id = auth.uid()) then
      update public.calls c
         set user_id = auth.uid(), duration_sec = coalesce(c.duration_sec, p_duration_sec)
       where c.id = v_existing.id;
    end if;
    return query select v_existing.id, v_existing.outcome;
    return;
  end if;

  insert into public.calls as c (lead_id, user_id, direction, started_at, duration_sec, zoom_call_id, source)
  values (p_lead_id, auth.uid(), case when p_direction = 'inbound' then 'inbound' else 'outbound' end,
          coalesce(p_started_at, now()), greatest(coalesce(p_duration_sec, 0), 0), p_zoom_call_id, 'zoom')
  returning c.* into v_existing;
  return query select v_existing.id, v_existing.outcome;
end $$;

-- Saves the recording link Zoom gives the person who made the call.
create function public.set_call_recording(p_zoom_call_id text, p_url text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_count integer;
begin
  if p_url !~ '^https://([a-z0-9-]+\.)*zoom\.(us|com)/' then
    raise exception 'Not a Zoom recording link' using errcode = '22023';
  end if;
  perform set_config('app.call_recording', 'on', true);
  update public.calls set recording_url = p_url
   where zoom_call_id = p_zoom_call_id and (user_id = auth.uid() or public.has_role('admin'));
  get diagnostics v_count = row_count;
  return v_count > 0;
end $$;

-- ─── Calls Zoom tells us about (webhooks, service role only) ────────────────────

-- p: { zoom_call_id, phone (E.164 of the other party), user_id (CRM user or null), direction,
--      started_at, duration_sec, recording_url }. Returns the call ID, or null when no lead has
-- that number.
create function public.zoom_webhook_call(p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_lead uuid;
  v_id uuid;
  v_zid text := p->>'zoom_call_id';
  v_started timestamptz := (p->>'started_at')::timestamptz;
begin
  select id into v_lead from public.leads where phone_e164 = p->>'phone';
  if v_lead is null then return null; end if;

  select id into v_id from public.calls where zoom_call_id = v_zid or zoom_alt_id = v_zid limit 1;
  -- The CRM may have saved this call from the Smart Embed under another ID: match the nearest
  -- start time on the lead among calls no other webhook call has claimed.
  if v_id is null and v_started is not null then
    select id into v_id from public.calls
     where lead_id = v_lead and source = 'zoom' and zoom_alt_id is null and abs(extract(epoch from started_at - v_started)) < 180
     order by abs(extract(epoch from started_at - v_started)) limit 1;
  end if;

  if v_id is not null then
    -- Zoom's length beats the browser's timing.
    update public.calls
       set duration_sec = coalesce((p->>'duration_sec')::integer, duration_sec),
           recording_url = coalesce(nullif(p->>'recording_url', ''), recording_url),
           user_id = coalesce(user_id, nullif(p->>'user_id', '')::uuid),
           zoom_alt_id = case when zoom_call_id = v_zid then zoom_alt_id else coalesce(zoom_alt_id, v_zid) end
     where id = v_id;
    return v_id;
  end if;

  insert into public.calls as c (lead_id, user_id, direction, started_at, duration_sec, zoom_call_id, recording_url, source)
  values (v_lead, nullif(p->>'user_id', '')::uuid,
          case when p->>'direction' = 'inbound' then 'inbound' else 'outbound' end,
          coalesce((p->>'started_at')::timestamptz, now()), (p->>'duration_sec')::integer,
          p->>'zoom_call_id', nullif(p->>'recording_url', ''), 'zoom_webhook')
  on conflict (zoom_call_id) do update
     set user_id = coalesce(c.user_id, excluded.user_id),
         duration_sec = coalesce(c.duration_sec, excluded.duration_sec),
         recording_url = coalesce(excluded.recording_url, c.recording_url)
  returning c.id into v_id;

  update public.leads set last_called_at = greatest(last_called_at, (p->>'started_at')::timestamptz)
   where id = v_lead and (p->>'started_at') is not null;
  return v_id;
end $$;

-- ─── Reports and the sheet ignore calls whose outcome isn't logged yet ──────────

create or replace function public.report_outcomes(p_days integer default 30)
returns table (outcome public.call_outcome, calls bigint)
language sql stable security invoker set search_path = '' as $$
  select c.outcome, count(*) from public.calls c
   where c.started_at >= now() - make_interval(days => greatest(p_days, 1)) and c.outcome is not null
   group by c.outcome order by 2 desc;
$$;

create or replace function public.sheet_sync_status(p_lead_ids uuid[])
returns table (lead_id uuid, stage text, owner_name text, next_follow_up_at timestamptz, last_outcome text)
language sql stable security definer set search_path = '' as $$
  select l.id, l.stage::text, p.display_name, l.next_follow_up_at, c.outcome::text
    from public.leads l
    left join public.profiles p on p.id = l.owner_id
    left join lateral (
      select outcome from public.calls where calls.lead_id = l.id and calls.outcome is not null order by started_at desc limit 1
    ) c on true
   where l.id = any (p_lead_ids);
$$;

-- ─── Grants ─────────────────────────────────────────────────────────────────────

revoke execute on function public.log_call(uuid, public.call_outcome, text, timestamptz, integer, uuid) from public, anon;
revoke execute on function public.record_zoom_call(uuid, text, timestamptz, integer, text) from public, anon;
revoke execute on function public.set_call_recording(text, text) from public, anon;
revoke execute on function public.zoom_webhook_call(jsonb) from public, anon, authenticated;
revoke execute on function public.calls_guard() from public, anon, authenticated;
grant execute on function
  public.log_call(uuid, public.call_outcome, text, timestamptz, integer, uuid),
  public.record_zoom_call(uuid, text, timestamptz, integer, text),
  public.set_call_recording(text, text)
to authenticated;
grant execute on function public.zoom_webhook_call(jsonb) to service_role;
