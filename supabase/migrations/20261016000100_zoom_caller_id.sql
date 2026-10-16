-- Zoom caller ID per user: the number Zoom shows when this user calls from the CRM. Empty means
-- Zoom picks the user's own default number. A single company-wide caller ID made Zoom refuse
-- calls from users who aren't allowed to use that number. People set it on My profile through
-- the existing "users update their own" policy; profiles_guard_self_edit doesn't restrict this
-- column, and profiles_audit doesn't log it (like phone).

alter table public.profiles
  add column zoom_caller_id text constraint profiles_zoom_caller_id_e164 check (zoom_caller_id is null or zoom_caller_id ~ '^\+[1-9][0-9]{6,14}$');
