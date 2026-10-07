-- Row Level Security. Every rule in the permission matrix is enforced here, so the
-- browser (or anyone holding a user's token) can never read or change more than the UI shows.
--
-- | Area                  | Admin | Sales manager | Career advisor   | Lead gen specialist        |
-- |-----------------------|-------|---------------|------------------|----------------------------|
-- | View leads            | All   | All           | Assigned to them | Imported by them, read-only|
-- | Edit lead / log calls | Yes   | Yes           | Assigned to them | No                         |
-- | Call history          | All   | All           | Their leads      | No                         |
-- | Assign leads          | Yes   | Yes           | No               | No                         |
-- | Import / batches      | All   | All           | No               | Own batches                |
-- | Delete leads          | Yes   | No            | No               | No                         |
-- | Vendors               | Yes   | Yes           | Read             | Yes                        |
-- | Users                 | Yes   | Read names    | Read names       | Read names                 |
-- | Audit log             | Yes   | No            | No               | No                         |
--
-- A deactivated user has no role (my_role() returns null), so every policy denies them
-- immediately, even while their access token is still valid.

-- ─── Role helpers ───────────────────────────────────────────────────────────────

create function public.my_role() returns public.app_role
language sql stable security definer set search_path = '' as $$
  select role from public.profiles where id = auth.uid() and active;
$$;

create function public.has_role(variadic p_roles public.app_role[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select role = any (p_roles) from public.profiles where id = auth.uid() and active), false);
$$;

-- ─── Enable RLS ─────────────────────────────────────────────────────────────────

alter table public.profiles enable row level security;
alter table public.vendors enable row level security;
alter table public.import_batches enable row level security;
alter table public.leads enable row level security;
alter table public.calls enable row level security;
alter table public.stage_history enable row level security;
alter table public.audit_log enable row level security;

-- Signed-out visitors get nothing.
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke execute on functions from public, anon;

-- ─── profiles ───────────────────────────────────────────────────────────────────

create policy "profiles: active users read the team"
  on public.profiles for select to authenticated
  using ((select public.my_role()) is not null or id = (select auth.uid()));

create policy "profiles: admin updates"
  on public.profiles for update to authenticated
  using ((select public.has_role('admin'))) with check ((select public.has_role('admin')));

-- ─── vendors ────────────────────────────────────────────────────────────────────

create policy "vendors: active users read"
  on public.vendors for select to authenticated
  using ((select public.my_role()) is not null);

create policy "vendors: admin, manager and lead gen add"
  on public.vendors for insert to authenticated
  with check ((select public.has_role('admin', 'sales_manager', 'lead_gen')));

create policy "vendors: admin, manager and lead gen edit"
  on public.vendors for update to authenticated
  using ((select public.has_role('admin', 'sales_manager', 'lead_gen')))
  with check ((select public.has_role('admin', 'sales_manager', 'lead_gen')));

create policy "vendors: admin deletes"
  on public.vendors for delete to authenticated
  using ((select public.has_role('admin')));

-- ─── import_batches ─────────────────────────────────────────────────────────────

create policy "batches: admin and manager read all, lead gen reads own"
  on public.import_batches for select to authenticated
  using ((select public.has_role('admin', 'sales_manager')) or ((select public.has_role('lead_gen')) and imported_by = (select auth.uid())));

create policy "batches: importers create their own"
  on public.import_batches for insert to authenticated
  with check ((select public.has_role('admin', 'sales_manager', 'lead_gen')) and imported_by = (select auth.uid()));

create policy "batches: importers finish their own"
  on public.import_batches for update to authenticated
  using ((select public.has_role('admin', 'sales_manager', 'lead_gen')) and imported_by = (select auth.uid()) and status = 'importing')
  with check (imported_by = (select auth.uid()) and status in ('importing', 'completed'));

-- ─── leads ──────────────────────────────────────────────────────────────────────

create policy "leads: read by role"
  on public.leads for select to authenticated
  using (
    (select public.has_role('admin', 'sales_manager'))
    or ((select public.has_role('career_advisor')) and owner_id = (select auth.uid()))
    or ((select public.has_role('lead_gen')) and imported_by = (select auth.uid()))
  );

create policy "leads: admin, manager and lead gen add"
  on public.leads for insert to authenticated
  with check ((select public.has_role('admin', 'sales_manager', 'lead_gen')) and imported_by = (select auth.uid()));

create policy "leads: admin and manager edit all"
  on public.leads for update to authenticated
  using ((select public.has_role('admin', 'sales_manager')))
  with check ((select public.has_role('admin', 'sales_manager')));

create policy "leads: advisors edit their own"
  on public.leads for update to authenticated
  using ((select public.has_role('career_advisor')) and owner_id = (select auth.uid()))
  with check ((select public.has_role('career_advisor')) and owner_id = (select auth.uid()));

create policy "leads: admin deletes"
  on public.leads for delete to authenticated
  using ((select public.has_role('admin')));

-- Advisors may work their leads but not hand them over or rewrite where they came from.
create function public.leads_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if auth.uid() is not null and public.my_role() = 'career_advisor' then
    if new.owner_id is distinct from old.owner_id then
      raise exception 'Only an Admin or Sales manager can assign leads' using errcode = '42501';
    end if;
    if new.vendor_id is distinct from old.vendor_id or new.batch_id is distinct from old.batch_id
       or new.imported_by is distinct from old.imported_by then
      raise exception 'Lead source fields are read-only' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

create trigger leads_guard before update on public.leads
  for each row execute function public.leads_guard();

-- ─── calls ──────────────────────────────────────────────────────────────────────

create policy "calls: read by role"
  on public.calls for select to authenticated
  using (
    (select public.has_role('admin', 'sales_manager'))
    or ((select public.has_role('career_advisor')) and (
      user_id = (select auth.uid())
      or exists (select 1 from public.leads l where l.id = calls.lead_id and l.owner_id = (select auth.uid()))
    ))
  );

create policy "calls: callers log on leads they can edit"
  on public.calls for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (
      (select public.has_role('admin', 'sales_manager'))
      or ((select public.has_role('career_advisor'))
          and exists (select 1 from public.leads l where l.id = calls.lead_id and l.owner_id = (select auth.uid())))
    )
  );

create policy "calls: admin corrects"
  on public.calls for update to authenticated
  using ((select public.has_role('admin'))) with check ((select public.has_role('admin')));

create policy "calls: admin deletes"
  on public.calls for delete to authenticated
  using ((select public.has_role('admin')));

-- ─── stage_history and audit_log (written only by triggers) ────────────────────

create policy "stage history: read with the lead, never for lead gen"
  on public.stage_history for select to authenticated
  using (
    (select public.has_role('admin', 'sales_manager'))
    or ((select public.has_role('career_advisor'))
        and exists (select 1 from public.leads l where l.id = stage_history.lead_id and l.owner_id = (select auth.uid())))
  );

create policy "audit log: admin reads"
  on public.audit_log for select to authenticated
  using ((select public.has_role('admin')));

-- History and audit rows cannot be written, changed or removed through the API.
revoke insert, update, delete on public.stage_history, public.audit_log from authenticated;

-- ─── Functions: nothing callable by signed-out visitors ─────────────────────────

revoke execute on all functions in schema public from public, anon;
grant execute on function public.my_role() to authenticated;
grant execute on function public.has_role(public.app_role[]) to authenticated;
-- Trigger helpers are not API endpoints.
revoke execute on function public.write_audit(text, text, text, jsonb) from authenticated;
revoke execute on function public.handle_new_user() from authenticated;
