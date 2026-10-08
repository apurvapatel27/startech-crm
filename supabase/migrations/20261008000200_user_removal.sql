-- Removing users. Deleting someone's account keeps their profile row as a tombstone
-- (deleted_at set), so the calls, stage changes, imports and audit entries they made keep
-- pointing at a name. display_name shows that name with " (removed)" after it.

-- ─── Tombstones instead of cascading deletes ────────────────────────────────────

alter table public.profiles add column deleted_at timestamptz;
alter table public.profiles add column display_name text
  generated always as (case when deleted_at is null then full_name else full_name || ' (removed)' end) stored;

-- The profile outlives the auth account now.
alter table public.profiles drop constraint profiles_id_fkey;

-- A removed person's email can be given to a new account.
drop index public.profiles_email_key;
create unique index profiles_email_key on public.profiles (lower(email)) where deleted_at is null;

-- However the auth account goes (the Settings page, or the Supabase dashboard), the profile
-- stays, marked removed and inactive so no policy lets it do anything.
create function public.handle_user_deleted() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set deleted_at = coalesce(deleted_at, now()), active = false where id = old.id;
  return old;
end $$;

create trigger on_auth_user_deleted after delete on auth.users
  for each row execute function public.handle_user_deleted();

-- ─── Audit: say what happened to the user ───────────────────────────────────────

create or replace function public.profiles_audit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform public.write_audit('user.create', 'user', new.id::text,
      jsonb_build_object('email', new.email, 'role', new.role));
  elsif new.deleted_at is not null then
    -- remove_user writes its own 'user.delete' entry with the lead hand-over.
    null;
  elsif new.active is distinct from old.active and new.role is not distinct from old.role
        and new.full_name is not distinct from old.full_name then
    perform public.write_audit(case when new.active then 'user.reactivate' else 'user.deactivate' end, 'user', new.id::text,
      jsonb_build_object('name', new.full_name, 'email', new.email, 'role', new.role));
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

-- ─── Guards ─────────────────────────────────────────────────────────────────────

-- Nobody can deactivate or demote the last active Admin, through any path.
create function public.keep_an_admin() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.role = 'admin' and old.active and old.deleted_at is null
     and (new.role <> 'admin' or not new.active or new.deleted_at is not null)
     and not exists (
       select 1 from public.profiles
        where role = 'admin' and active and deleted_at is null and id <> old.id
     ) then
    raise exception 'The CRM needs at least one active Admin.' using errcode = 'P0001';
  end if;
  return new;
end $$;

create trigger profiles_keep_an_admin before update on public.profiles
  for each row execute function public.keep_an_admin();

-- Removed people can't be changed back through the API.
create or replace function public.lock_removed_profiles() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.deleted_at is not null and (new.deleted_at is null or new.active) then
    raise exception 'This user was removed.' using errcode = 'P0001';
  end if;
  return new;
end $$;

create trigger profiles_lock_removed before update on public.profiles
  for each row execute function public.lock_removed_profiles();

-- ─── remove_user ────────────────────────────────────────────────────────────────

-- Hands every lead the user owns to p_new_owner_id (null = the Unassigned pool), marks the
-- profile removed and logs it. The server then deletes the auth account. Admin only; not
-- yourself, not the last Admin. Calling it again for a removed user does nothing.
create function public.remove_user(p_user_id uuid, p_new_owner_id uuid default null) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_target public.profiles;
  v_owner_name text;
  v_moved integer := 0;
begin
  if not public.has_role('admin') then
    raise exception 'Only an Admin can remove users.' using errcode = '42501';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'You can''t delete your own account.' using errcode = 'P0001';
  end if;
  select * into v_target from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'That user doesn''t exist.' using errcode = 'P0002';
  end if;
  if v_target.deleted_at is not null then
    return 0;
  end if;
  if v_target.role = 'admin' and not exists (
    select 1 from public.profiles where role = 'admin' and active and deleted_at is null and id <> p_user_id
  ) then
    raise exception 'You can''t delete the last Admin.' using errcode = 'P0001';
  end if;
  if p_new_owner_id is not null then
    select full_name into v_owner_name from public.profiles
     where id = p_new_owner_id and id <> p_user_id and active and deleted_at is null
       and role in ('admin', 'sales_manager', 'career_advisor');
    if not found then
      raise exception 'Pick an active Admin, Sales manager or Career advisor to take their leads.' using errcode = 'P0001';
    end if;
  end if;

  perform set_config('app.change_source', 'assign', true);
  update public.leads set owner_id = p_new_owner_id where owner_id = p_user_id;
  get diagnostics v_moved = row_count;

  update public.profiles set active = false, deleted_at = now() where id = p_user_id;
  perform public.write_audit('user.delete', 'user', p_user_id::text, jsonb_build_object(
    'name', v_target.full_name, 'email', v_target.email, 'role', v_target.role,
    'leads_moved', v_moved, 'leads_to', coalesce(v_owner_name, 'Unassigned')));
  return v_moved;
end $$;

revoke execute on function public.remove_user(uuid, uuid) from public, anon;
grant execute on function public.remove_user(uuid, uuid) to authenticated;

-- Reports name removed people as such.
create or replace function public.report_calls_by_day(p_days integer default 14)
returns table (day date, user_id uuid, full_name text, calls bigint, connected bigint)
language sql stable security invoker set search_path = '' as $$
  select (c.started_at at time zone public.business_tz())::date, c.user_id, coalesce(p.display_name, 'Former user'),
         count(*), count(*) filter (where c.outcome not in ('no_answer', 'voicemail', 'busy', 'wrong_number'))
    from public.calls c
    left join public.profiles p on p.id = c.user_id
   where c.started_at >= public.business_day_start() - make_interval(days => greatest(p_days, 1) - 1)
   group by 1, 2, 3
   order by 1, 3;
$$;
