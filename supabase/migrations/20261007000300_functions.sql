-- Business logic. Functions marked SECURITY INVOKER run as the signed-in user, so Row Level
-- Security still decides which leads they can touch. The few SECURITY DEFINER functions check
-- the caller's role themselves and never return contact details they couldn't already read.

-- The calling team works the US shift, so "today" and "this month" use US Eastern time.
create function public.business_tz() returns text
language sql immutable set search_path = '' as $$ select 'America/New_York' $$;

create function public.business_day_start(p_at timestamptz default now()) returns timestamptz
language sql stable set search_path = '' as $$
  select date_trunc('day', p_at at time zone public.business_tz()) at time zone public.business_tz();
$$;

create function public.stage_rank(p_stage public.lead_stage) returns integer
language sql immutable set search_path = '' as $$
  select case p_stage
    when 'new' then 1 when 'attempting' then 2 when 'callback' then 3 when 'interested' then 4
    when 'consultation_booked' then 5 when 'consultation_done' then 6 when 'proposal_sent' then 7
    when 'payment_pending' then 8 when 'enrolled' then 9
    else 0 end; -- exits (nurture, lost, invalid)
$$;

-- ─── Call logging ───────────────────────────────────────────────────────────────
-- Rules (DESIGN.md §18, PLAN.md "Call logging"):
--   no answer / voicemail / busy → Attempting (New leads only), retry tomorrow; after the
--     6th unanswered attempt the lead moves to Nurture with a follow-up in 30 days
--   call back                    → Call back, at the time the caller picks (default tomorrow)
--   interested                   → Interested, follow up tomorrow
--   consultation booked          → Consultation booked, follow-up at the consultation time
--   not interested               → Not interested, no follow-up
--   wrong number                 → Bad data, no follow-up
--   do not call                  → Not interested + DNC flag, removed from every queue
-- Positive outcomes never move a lead backwards (an Interested lead stays Interested on a call back).
create function public.log_call(
  p_lead_id uuid,
  p_outcome public.call_outcome,
  p_note text default null,
  p_follow_up_at timestamptz default null,
  p_duration_sec integer default null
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

  insert into public.calls (lead_id, user_id, outcome, note, duration_sec, stage_before, stage_after, follow_up_at)
  values (p_lead_id, auth.uid(), p_outcome, nullif(trim(p_note), ''), p_duration_sec, v_lead.stage, v_stage, v_follow)
  returning id into v_call_id;

  return jsonb_build_object(
    'call_id', v_call_id, 'stage_before', v_lead.stage, 'stage', v_stage,
    'attempts', v_attempts, 'next_follow_up_at', v_follow, 'dnc', v_dnc);
end $$;

-- ─── Stage changes (pipeline board, bulk actions, drawer) ──────────────────────

create function public.change_stage(p_lead_ids uuid[], p_stage public.lead_stage, p_source text default 'edit')
returns integer
language plpgsql security invoker set search_path = '' as $$
declare
  v_count integer;
begin
  if not public.has_role('admin', 'sales_manager', 'career_advisor') then
    raise exception 'Your role cannot change stages' using errcode = '42501';
  end if;
  perform set_config('app.change_source', coalesce(nullif(p_source, ''), 'edit'), true);
  update public.leads
     set stage = p_stage,
         next_follow_up_at = case when p_stage in ('enrolled', 'lost', 'invalid') then null else next_follow_up_at end
   where id = any (p_lead_ids) and stage is distinct from p_stage;
  get diagnostics v_count = row_count;
  return v_count;
end $$;

-- ─── Assignment ─────────────────────────────────────────────────────────────────

create function public.assign_leads(p_lead_ids uuid[], p_owner_id uuid) returns integer
language plpgsql security invoker set search_path = '' as $$
declare
  v_count integer;
begin
  if not public.has_role('admin', 'sales_manager') then
    raise exception 'Only an Admin or Sales manager can assign leads' using errcode = '42501';
  end if;
  if p_owner_id is not null and not exists (
    select 1 from public.profiles
     where id = p_owner_id and active and role in ('admin', 'sales_manager', 'career_advisor')
  ) then
    raise exception 'Leads can only be assigned to an active caller' using errcode = '22023';
  end if;
  perform set_config('app.change_source', 'assign', true);
  update public.leads set owner_id = p_owner_id
   where id = any (p_lead_ids) and owner_id is distinct from p_owner_id;
  get diagnostics v_count = row_count;
  return v_count;
end $$;

-- Splits leads evenly across active career advisors (round robin, starting with whoever
-- has the fewest open leads). With no ids, takes the whole Unassigned pool.
create function public.auto_assign(p_lead_ids uuid[] default null)
returns table (owner_id uuid, full_name text, assigned integer)
language plpgsql security invoker set search_path = '' as $$
#variable_conflict use_column
declare
  v_advisors uuid[];
  v_n integer;
begin
  if not public.has_role('admin', 'sales_manager') then
    raise exception 'Only an Admin or Sales manager can assign leads' using errcode = '42501';
  end if;

  select array_agg(p.id order by coalesce(o.open_leads, 0), p.full_name)
    into v_advisors
    from public.profiles p
    left join (
      select l.owner_id, count(*) as open_leads from public.leads l
       where l.stage not in ('enrolled', 'lost', 'invalid') group by l.owner_id
    ) o on o.owner_id = p.id
   where p.active and p.role = 'career_advisor';

  v_n := coalesce(array_length(v_advisors, 1), 0);
  if v_n = 0 then
    raise exception 'There are no active career advisors to assign leads to' using errcode = '22023';
  end if;

  perform set_config('app.change_source', 'assign', true);

  return query
  with picked as (
    select l.id, row_number() over (order by l.created_at, l.id) - 1 as rn
      from public.leads l
     where l.owner_id is null
       and l.stage not in ('enrolled', 'lost', 'invalid')
       and (p_lead_ids is null or l.id = any (p_lead_ids))
  ),
  updated as (
    update public.leads l
       set owner_id = v_advisors[(picked.rn % v_n) + 1]
      from picked
     where l.id = picked.id
    returning l.owner_id
  )
  select u.owner_id, p.full_name, count(*)::integer
    from updated u join public.profiles p on p.id = u.owner_id
   group by u.owner_id, p.full_name
   order by p.full_name;
end $$;

-- ─── Today's calls queue ────────────────────────────────────────────────────────
-- Ranked: warm leads and overdue call backs first, then new leads, then retries, then
-- anything else due later today. DNC leads and closed stages never appear.

create function public.call_queue(p_owner_id uuid default null)
returns table (
  id uuid, full_name text, phone_e164 text, email text, university text, visa_status text,
  target_role text, market public.lead_market, timezone text, stage public.lead_stage,
  owner_id uuid, owner_name text, attempts integer, last_called_at timestamptz,
  next_follow_up_at timestamptz, created_at timestamptz, bucket text, rank bigint
)
language sql stable security invoker set search_path = '' as $$
  with due as (
    select l.*,
      case
        when l.stage in ('callback', 'interested', 'consultation_booked', 'consultation_done', 'proposal_sent', 'payment_pending')
             and l.next_follow_up_at <= now() then 'warm'
        when l.attempts = 0 and (l.next_follow_up_at is null or l.next_follow_up_at <= now()) then 'new'
        when l.next_follow_up_at <= now() then 'retry'
        else 'later'
      end as bucket
    from public.leads l
    where not l.dnc
      and l.owner_id is not null
      and l.stage not in ('enrolled', 'lost', 'invalid')
      and (p_owner_id is null or l.owner_id = p_owner_id)
      and (
        (l.attempts = 0 and l.next_follow_up_at is null)
        or l.next_follow_up_at < public.business_day_start() + interval '1 day'
      )
  )
  select d.id, d.full_name, d.phone_e164, d.email, d.university, d.visa_status, d.target_role,
         d.market, d.timezone, d.stage, d.owner_id, p.full_name, d.attempts, d.last_called_at,
         d.next_follow_up_at, d.created_at, d.bucket,
         row_number() over (order by
           case d.bucket when 'warm' then 1 when 'new' then 2 when 'retry' then 3 else 4 end,
           case when d.bucket = 'new' then d.created_at else d.next_follow_up_at end,
           d.id)
    from due d
    left join public.profiles p on p.id = d.owner_id
   order by 18
   limit 300;
$$;

-- Headline numbers for Today's calls and the dashboard. Counts only what RLS lets the
-- caller see, so an advisor gets their own numbers and a manager the team's.
create function public.dashboard_kpis(p_owner_id uuid default null) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'calls_due_now', (
      select count(*) from public.leads l
       where not l.dnc and l.owner_id is not null and l.stage not in ('enrolled', 'lost', 'invalid')
         and (p_owner_id is null or l.owner_id = p_owner_id)
         and ((l.attempts = 0 and l.next_follow_up_at is null) or l.next_follow_up_at <= now())),
    'calls_logged_today', (
      select count(*) from public.calls c
       where c.started_at >= public.business_day_start()
         and (p_owner_id is null or c.user_id = p_owner_id)),
    'warm_leads', (
      select count(*) from public.leads l
       where l.stage in ('callback', 'interested', 'consultation_booked') and not l.dnc
         and (p_owner_id is null or l.owner_id = p_owner_id)),
    'enrolled_this_month', (
      select count(distinct h.lead_id) from public.stage_history h
        join public.leads l on l.id = h.lead_id
       where h.to_stage = 'enrolled'
         and h.changed_at >= date_trunc('month', now() at time zone public.business_tz()) at time zone public.business_tz()
         and (p_owner_id is null or l.owner_id = p_owner_id)),
    'overdue', (
      select count(*) from public.leads l
       where not l.dnc and l.next_follow_up_at < now() - interval '1 day'
         and l.stage not in ('enrolled', 'lost', 'invalid')
         and (p_owner_id is null or l.owner_id = p_owner_id)),
    'unassigned', (
      select count(*) from public.leads l
       where l.owner_id is null and l.stage not in ('enrolled', 'lost', 'invalid'))
  );
$$;

-- ─── Import ─────────────────────────────────────────────────────────────────────

-- Which of these phones, emails and LinkedIn URLs already exist in the CRM. Runs with
-- elevated rights because a lead gen specialist can only read their own imports, but
-- duplicate checks must cover every lead. Returns only values the caller sent in.
create function public.find_existing_contacts(p_phones text[], p_emails text[], p_linkedins text[])
returns table (kind text, value text)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if not public.has_role('admin', 'sales_manager', 'lead_gen') then
    raise exception 'Your role cannot import leads' using errcode = '42501';
  end if;
  return query
    select 'phone'::text, l.phone_e164 from public.leads l where l.phone_e164 = any (p_phones)
    union all
    select 'email'::text, lower(l.email) from public.leads l where lower(l.email) = any (p_emails)
    union all
    select 'linkedin'::text, lower(l.linkedin_url) from public.leads l where lower(l.linkedin_url) = any (p_linkedins);
end $$;

-- Inserts up to a few hundred normalised rows into a batch the caller started. Rows that
-- collide with an existing phone, email or LinkedIn URL are skipped. Returns rows added.
create function public.import_leads(p_batch_id uuid, p_rows jsonb) returns integer
language plpgsql security invoker set search_path = '' as $$
declare
  v_batch public.import_batches;
  v_count integer;
begin
  select * into v_batch from public.import_batches where id = p_batch_id;
  if not found or v_batch.imported_by is distinct from auth.uid() or v_batch.status <> 'importing' then
    raise exception 'Import batch not found or already finished' using errcode = 'P0002';
  end if;
  if jsonb_array_length(p_rows) > 1000 then
    raise exception 'Send at most 1000 rows per call' using errcode = '22023';
  end if;

  perform set_config('app.change_source', 'import', true);

  insert into public.leads (
    full_name, phone_e164, email, linkedin_url, university, grad_date, target_role, visa_status,
    market, timezone, stage, vendor_id, batch_id, imported_by, notes, dnc
  )
  select trim(r.full_name), r.phone_e164, lower(r.email), r.linkedin_url, r.university, r.grad_date,
         r.target_role, r.visa_status, r.market::public.lead_market, r.timezone,
         coalesce(r.stage, 'new')::public.lead_stage, v_batch.vendor_id, v_batch.id, auth.uid(), r.notes,
         coalesce(r.dnc, false)
    from jsonb_to_recordset(p_rows) as r(
      full_name text, phone_e164 text, email text, linkedin_url text, university text, grad_date text,
      target_role text, visa_status text, market text, timezone text, stage text, notes text, dnc boolean)
   where length(trim(coalesce(r.full_name, ''))) > 0
     and (r.phone_e164 is not null or r.email is not null)
     and (r.phone_e164 is null or r.phone_e164 ~ '^\+[1-9][0-9]{6,14}$')
  on conflict do nothing;

  get diagnostics v_count = row_count;
  update public.import_batches set rows_added = rows_added + v_count where id = p_batch_id;
  return v_count;
end $$;

-- Removes a batch's leads that have no calls logged. Admin and Sales manager can undo any
-- batch; a lead gen specialist can undo their own. Only within 24 hours of the import.
create function public.undo_import(p_batch_id uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_batch public.import_batches;
  v_count integer;
begin
  select * into v_batch from public.import_batches where id = p_batch_id for update;
  if not found then
    raise exception 'Import batch not found' using errcode = 'P0002';
  end if;
  if not (public.has_role('admin', 'sales_manager')
          or (public.has_role('lead_gen') and v_batch.imported_by = auth.uid())) then
    raise exception 'You cannot undo this import' using errcode = '42501';
  end if;
  if v_batch.status = 'undone' then
    raise exception 'This import was already undone' using errcode = '22023';
  end if;
  if v_batch.imported_at < now() - interval '24 hours' then
    raise exception 'Imports can only be undone within 24 hours' using errcode = '22023';
  end if;

  perform set_config('app.change_source', 'undo', true);
  delete from public.leads l
   where l.batch_id = p_batch_id
     and not exists (select 1 from public.calls c where c.lead_id = l.id);
  get diagnostics v_count = row_count;

  update public.import_batches
     set status = 'undone', rows_removed = v_count, undone_at = now(), undone_by = auth.uid()
   where id = p_batch_id;
  return v_count;
end $$;

-- Exports are allowed for Admin and Sales manager and always audited.
create function public.log_export(p_rows integer, p_filters jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role('admin', 'sales_manager') then
    raise exception 'Your role cannot export leads' using errcode = '42501';
  end if;
  perform public.write_audit('leads.export', 'lead', null, jsonb_build_object('rows', p_rows, 'filters', p_filters));
end $$;

-- ─── Reports ────────────────────────────────────────────────────────────────────

-- Calls per caller per day (business days, US Eastern).
create function public.report_calls_by_day(p_days integer default 14)
returns table (day date, user_id uuid, full_name text, calls bigint, connected bigint)
language sql stable security invoker set search_path = '' as $$
  select (c.started_at at time zone public.business_tz())::date, c.user_id, coalesce(p.full_name, 'Former user'),
         count(*), count(*) filter (where c.outcome not in ('no_answer', 'voicemail', 'busy', 'wrong_number'))
    from public.calls c
    left join public.profiles p on p.id = c.user_id
   where c.started_at >= public.business_day_start() - make_interval(days => greatest(p_days, 1) - 1)
   group by 1, 2, 3
   order by 1, 3;
$$;

-- How many visible leads ever reached each stage (from stage_history).
create function public.report_funnel()
returns table (stage public.lead_stage, leads bigint)
language sql stable security invoker set search_path = '' as $$
  with best as (
    select h.lead_id, max(public.stage_rank(h.to_stage)) as top
      from public.stage_history h group by h.lead_id
  )
  select s.stage, count(b.lead_id)
    from unnest(array['new', 'attempting', 'callback', 'interested', 'consultation_booked', 'consultation_done',
                      'proposal_sent', 'payment_pending', 'enrolled']::public.lead_stage[]) with ordinality as s(stage, ord)
    left join best b on b.top >= public.stage_rank(s.stage)
   group by s.stage, s.ord
   order by s.ord;
$$;

create function public.report_outcomes(p_days integer default 30)
returns table (outcome public.call_outcome, calls bigint)
language sql stable security invoker set search_path = '' as $$
  select c.outcome, count(*) from public.calls c
   where c.started_at >= now() - make_interval(days => greatest(p_days, 1))
   group by c.outcome order by 2 desc;
$$;

-- Vendor ROI and list quality. Aggregates only, no contact details, so it runs with elevated
-- rights for every role that may see vendor reports (Admin, Sales manager, Lead gen).
create function public.report_vendors()
returns table (
  vendor_id uuid, vendor_name text, cost_per_lead_usd numeric, leads bigint, called bigint,
  contacted bigint, interested bigint, enrolled bigint, bad_data bigint, duplicates_skipped bigint,
  missing_contact bigint, spend_usd numeric, cost_per_enrollment_usd numeric, avg_hours_to_first_call numeric
)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if not public.has_role('admin', 'sales_manager', 'lead_gen') then
    raise exception 'Your role cannot see vendor reports' using errcode = '42501';
  end if;
  return query
  with lead_stats as (
    select l.vendor_id,
           count(*) as leads,
           count(*) filter (where l.attempts > 0) as called,
           count(*) filter (where exists (
             select 1 from public.calls c where c.lead_id = l.id
                and c.outcome not in ('no_answer', 'voicemail', 'busy', 'wrong_number'))) as contacted,
           count(*) filter (where public.stage_rank(l.stage) >= public.stage_rank('interested')) as interested,
           count(*) filter (where l.stage = 'enrolled') as enrolled,
           count(*) filter (where l.stage = 'invalid') as bad_data,
           avg(extract(epoch from (fc.first_call - l.created_at)) / 3600) as hours_to_first
      from public.leads l
      left join lateral (select min(c.started_at) as first_call from public.calls c where c.lead_id = l.id) fc on true
     group by l.vendor_id
  ),
  batch_stats as (
    select b.vendor_id, sum(b.rows_duplicate + b.rows_in_file_duplicate) as dups, sum(b.rows_missing_contact) as missing
      from public.import_batches b where b.status <> 'undone' group by b.vendor_id
  )
  select v.id, v.name, v.cost_per_lead_usd,
         coalesce(s.leads, 0), coalesce(s.called, 0), coalesce(s.contacted, 0), coalesce(s.interested, 0),
         coalesce(s.enrolled, 0), coalesce(s.bad_data, 0), coalesce(bs.dups, 0)::bigint, coalesce(bs.missing, 0)::bigint,
         round(coalesce(s.leads, 0) * v.cost_per_lead_usd, 2),
         case when coalesce(s.enrolled, 0) > 0 then round(s.leads * v.cost_per_lead_usd / s.enrolled, 2) end,
         round(s.hours_to_first::numeric, 1)
    from public.vendors v
    left join lead_stats s on s.vendor_id = v.id
    left join batch_stats bs on bs.vendor_id = v.id
   order by coalesce(s.leads, 0) desc, v.name;
end $$;

-- ─── Grants ─────────────────────────────────────────────────────────────────────

revoke execute on all functions in schema public from public, anon;
grant execute on function
  public.log_call(uuid, public.call_outcome, text, timestamptz, integer),
  public.change_stage(uuid[], public.lead_stage, text),
  public.assign_leads(uuid[], uuid),
  public.auto_assign(uuid[]),
  public.call_queue(uuid),
  public.dashboard_kpis(uuid),
  public.find_existing_contacts(text[], text[], text[]),
  public.import_leads(uuid, jsonb),
  public.undo_import(uuid),
  public.log_export(integer, jsonb),
  public.report_calls_by_day(integer),
  public.report_funnel(),
  public.report_outcomes(integer),
  public.report_vendors()
to authenticated;

-- Helpers the functions above call while running as the signed-in user.
grant execute on function
  public.business_tz(), public.business_day_start(timestamptz), public.stage_rank(public.lead_stage),
  public.change_source()
to authenticated;
