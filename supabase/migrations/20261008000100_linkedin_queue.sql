-- LinkedIn on Today's calls: the queue now returns each lead's profile URL, so the call
-- cards can show a "View LinkedIn" button. Adding a column to a set-returning function
-- means dropping and recreating it.

drop function public.call_queue(uuid);

create function public.call_queue(p_owner_id uuid default null)
returns table (
  id uuid, full_name text, phone_e164 text, email text, university text, visa_status text,
  target_role text, market public.lead_market, timezone text, stage public.lead_stage,
  owner_id uuid, owner_name text, attempts integer, last_called_at timestamptz,
  next_follow_up_at timestamptz, created_at timestamptz, bucket text, rank bigint, linkedin_url text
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
           d.id),
         d.linkedin_url
    from due d
    left join public.profiles p on p.id = d.owner_id
   order by 18
   limit 300;
$$;

revoke execute on function public.call_queue(uuid) from public, anon;
grant execute on function public.call_queue(uuid) to authenticated;
