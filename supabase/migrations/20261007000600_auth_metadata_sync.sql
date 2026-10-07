-- Supabase Auth inserts a new user first and writes app_metadata in a later update, so
-- handle_new_user only ever sees the defaults. Copy role and the first-login flag across
-- whenever the server (secret key) changes them. Users can't edit app_metadata themselves.

create function public.handle_user_metadata() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_role text := new.raw_app_meta_data ->> 'role';
  v_must text := new.raw_app_meta_data ->> 'must_change_password';
begin
  if v_role is distinct from (old.raw_app_meta_data ->> 'role') and v_role in ('admin', 'sales_manager', 'career_advisor', 'lead_gen') then
    update public.profiles set role = v_role::public.app_role where id = new.id;
  end if;
  if v_must is distinct from (old.raw_app_meta_data ->> 'must_change_password') and v_must in ('true', 'false') then
    update public.profiles set must_change_password = v_must::boolean where id = new.id;
  end if;
  if (new.raw_user_meta_data ->> 'full_name') is distinct from (old.raw_user_meta_data ->> 'full_name')
     and length(trim(coalesce(new.raw_user_meta_data ->> 'full_name', ''))) > 0 then
    update public.profiles set full_name = trim(new.raw_user_meta_data ->> 'full_name')
     where id = new.id and full_name = split_part(new.email, '@', 1);
  end if;
  return new;
end $$;

create trigger on_auth_user_metadata after update of raw_app_meta_data, raw_user_meta_data on auth.users
  for each row execute function public.handle_user_metadata();
