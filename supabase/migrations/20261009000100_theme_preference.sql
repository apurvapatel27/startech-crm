-- Theme preference: Light, Dark or System (follow the device), saved per user so it follows
-- them to every browser. People change it on their own row through the existing
-- "users update their own" policy; profiles_guard_self_edit doesn't restrict this column,
-- and profiles_audit doesn't log it.

alter table public.profiles
  add column theme text not null default 'system' constraint profiles_theme_valid check (theme in ('light', 'dark', 'system'));
