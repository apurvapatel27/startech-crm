-- Dashboard pipeline snapshot: how many visible leads sit in each stage right now.
-- Runs as the caller, so RLS scopes it (advisor: own leads, manager: team, lead gen: own imports).

create function public.stage_counts(p_owner_id uuid default null)
returns table (stage public.lead_stage, leads bigint)
language sql stable security invoker set search_path = '' as $$
  select s.stage, count(l.id)
    from unnest(enum_range(null::public.lead_stage)) with ordinality as s(stage, ord)
    left join public.leads l on l.stage = s.stage and (p_owner_id is null or l.owner_id = p_owner_id)
   group by s.stage, s.ord
   order by s.ord;
$$;

revoke execute on function public.stage_counts(uuid) from public, anon;
grant execute on function public.stage_counts(uuid) to authenticated;
