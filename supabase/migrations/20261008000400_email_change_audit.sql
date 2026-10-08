-- Admins can now change a user's sign-in email: log it with the other profile changes.
-- Profile photo, cover and phone edits stay out of the audit log.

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
        and new.full_name is not distinct from old.full_name and new.email is not distinct from old.email then
    perform public.write_audit(case when new.active then 'user.reactivate' else 'user.deactivate' end, 'user', new.id::text,
      jsonb_build_object('name', new.full_name, 'email', new.email, 'role', new.role));
  elsif new.role is distinct from old.role or new.active is distinct from old.active
        or new.full_name is distinct from old.full_name or new.email is distinct from old.email then
    perform public.write_audit('user.update', 'user', new.id::text, jsonb_build_object(
      'email', new.email,
      'emails', jsonb_build_array(old.email, new.email),
      'role', jsonb_build_array(old.role, new.role),
      'active', jsonb_build_array(old.active, new.active),
      'full_name', jsonb_build_array(old.full_name, new.full_name)));
  end if;
  return new;
end $$;
