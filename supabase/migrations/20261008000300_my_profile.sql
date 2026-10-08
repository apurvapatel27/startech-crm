-- My profile: everyone can change their own display name, phone, photo and cover image.
-- Role, email and account status stay Admin-only. Pictures live in the public
-- "profile-images" Storage bucket, one folder per user, and only you can write to yours.

alter table public.profiles
  add column phone text constraint profiles_phone_e164 check (phone is null or phone ~ '^\+[1-9][0-9]{6,14}$'),
  -- Storage object paths ("<user id>/avatar-<time>.webp"), never someone else's folder.
  add column avatar_path text constraint profiles_avatar_path_own_folder check (avatar_path is null or avatar_path like id::text || '/%'),
  add column cover_path text constraint profiles_cover_path_own_folder check (cover_path is null or cover_path like id::text || '/%');

alter table public.profiles add constraint profiles_full_name_length check (length(trim(full_name)) between 1 and 120);

-- ─── Editing your own profile ───────────────────────────────────────────────────

create policy "profiles: users update their own"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()) and (select public.my_role()) is not null)
  with check (id = (select auth.uid()));

-- RLS works on rows, not columns: this trigger stops people changing anything but their name,
-- phone and pictures on their own row. Admins (and the server) are not limited.
create function public.profiles_guard_self_edit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.id = (select auth.uid()) and not public.has_role('admin') and (
       new.role is distinct from old.role
    or new.active is distinct from old.active
    or new.email is distinct from old.email
    or new.must_change_password is distinct from old.must_change_password
    or new.deleted_at is distinct from old.deleted_at
    or new.zoom_user_id is distinct from old.zoom_user_id
  ) then
    raise exception 'You can only change your name, phone and pictures.' using errcode = '42501';
  end if;
  return new;
end $$;

create trigger profiles_guard_self_edit before update on public.profiles
  for each row execute function public.profiles_guard_self_edit();

-- ─── Storage ────────────────────────────────────────────────────────────────────

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('profile-images', 'profile-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Public bucket: anyone with the link can view a picture (they show all over the app), but
-- only the owner, while active, can add, replace, list or delete files in their folder.
create policy "profile images: read your own folder"
  on storage.objects for select to authenticated
  using (bucket_id = 'profile-images' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "profile images: add to your own folder"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'profile-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select public.my_role()) is not null
  );

create policy "profile images: replace in your own folder"
  on storage.objects for update to authenticated
  using (bucket_id = 'profile-images' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'profile-images' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "profile images: delete from your own folder"
  on storage.objects for delete to authenticated
  using (bucket_id = 'profile-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
