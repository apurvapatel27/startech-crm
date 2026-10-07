-- Read functions behind the pipeline board and the dashboard sparklines. Both run as the
-- caller, so RLS scopes them: an advisor gets their own leads, a manager the team's.

-- Pipeline board: the most recently touched leads in each stage, plus each stage's total.
create function public.pipeline_board(p_owner_id uuid default null, p_per_stage integer default 50)
returns table (
  id uuid, full_name text, university text, target_role text, visa_status text, timezone text,
  stage public.lead_stage, owner_id uuid, owner_name text, vendor_name text, attempts integer,
  next_follow_up_at timestamptz, updated_at timestamptz, stage_total bigint
)
language sql stable security invoker set search_path = '' as $$
  with ranked as (
    select l.*,
           row_number() over (partition by l.stage order by l.updated_at desc, l.id) as pos,
           count(*) over (partition by l.stage) as stage_total
      from public.leads l
     where (p_owner_id is null or l.owner_id = p_owner_id)
  )
  select r.id, r.full_name, r.university, r.target_role, r.visa_status, r.timezone, r.stage,
         r.owner_id, p.full_name, v.name, r.attempts, r.next_follow_up_at, r.updated_at, r.stage_total
    from ranked r
    left join public.profiles p on p.id = r.owner_id
    left join public.vendors v on v.id = r.vendor_id
   where r.pos <= least(greatest(p_per_stage, 1), 200)
   order by r.stage, r.pos;
$$;

-- Daily series for the last p_days business days (oldest first): calls logged, calls that
-- reached the person, leads added, leads enrolled, and follow-ups that came due.
create function public.dashboard_trends(p_days integer default 10, p_owner_id uuid default null)
returns table (day date, calls bigint, connected bigint, leads_added bigint, enrolled bigint, warm bigint)
language sql stable security invoker set search_path = '' as $$
  with days as (
    select (public.business_day_start() at time zone public.business_tz())::date - g as day
      from generate_series(0, least(greatest(p_days, 1), 90) - 1) g
  )
  select d.day,
    (select count(*) from public.calls c
      where (c.started_at at time zone public.business_tz())::date = d.day
        and (p_owner_id is null or c.user_id = p_owner_id)),
    (select count(*) from public.calls c
      where (c.started_at at time zone public.business_tz())::date = d.day
        and c.outcome not in ('no_answer', 'voicemail', 'busy', 'wrong_number')
        and (p_owner_id is null or c.user_id = p_owner_id)),
    (select count(*) from public.leads l
      where (l.created_at at time zone public.business_tz())::date = d.day
        and (p_owner_id is null or l.owner_id = p_owner_id)),
    (select count(*) from public.stage_history h join public.leads l on l.id = h.lead_id
      where h.to_stage = 'enrolled' and (h.changed_at at time zone public.business_tz())::date = d.day
        and (p_owner_id is null or l.owner_id = p_owner_id)),
    (select count(*) from public.stage_history h join public.leads l on l.id = h.lead_id
      where h.to_stage in ('callback', 'interested', 'consultation_booked')
        and (h.changed_at at time zone public.business_tz())::date = d.day
        and (p_owner_id is null or l.owner_id = p_owner_id))
  from days d
  order by d.day;
$$;

-- Import stats for the dashboard: totals per batch the caller can see (own batches for lead gen).
create function public.import_stats(p_days integer default 30)
returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'batches', count(*),
    'rows_total', coalesce(sum(b.rows_total), 0),
    'rows_added', coalesce(sum(b.rows_added - b.rows_removed), 0),
    'rows_duplicate', coalesce(sum(b.rows_duplicate + b.rows_in_file_duplicate), 0),
    'rows_missing_contact', coalesce(sum(b.rows_missing_contact), 0)
  )
  from public.import_batches b
  where b.status <> 'undone'
    and b.imported_at >= now() - make_interval(days => least(greatest(p_days, 1), 365));
$$;

revoke execute on function public.pipeline_board(uuid, integer) from public, anon;
revoke execute on function public.dashboard_trends(integer, uuid) from public, anon;
revoke execute on function public.import_stats(integer) from public, anon;
grant execute on function public.pipeline_board(uuid, integer) to authenticated;
grant execute on function public.dashboard_trends(integer, uuid) to authenticated;
grant execute on function public.import_stats(integer) to authenticated;
