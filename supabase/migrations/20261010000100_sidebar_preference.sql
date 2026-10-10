-- Sidebar preference: whether the desktop sidebar is collapsed to its icon rail, saved per user
-- so it follows them to every browser. Like the theme, people change it on their own row
-- through the existing "users update their own" policy; profiles_guard_self_edit doesn't
-- restrict this column, and profiles_audit doesn't log it.

alter table public.profiles
  add column sidebar_collapsed boolean not null default false;
