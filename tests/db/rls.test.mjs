// Database-level permission tests. Runs every rule of the permission matrix against a real
// Postgres with the migrations applied, acting as each role exactly the way Supabase does
// (role "authenticated" + JWT "sub" claim).
//
//   DATABASE_URL=postgres://postgres@localhost:5499/crm_test node --test tests/db/
//
// Works against a fresh local database (tests/db/supabase-stub.sql + migrations). It creates its
// own users and data and removes them at the end.
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import pg from "pg";

const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
const uid = () => crypto.randomUUID();
const tag = Math.random().toString(36).slice(2, 8);
const U = {};

/** Runs SQL as a signed-in user (or anon when id is null), in its own transaction. */
async function as(id, sql, params = []) {
  await db.query("begin");
  try {
    if (id === "anon") {
      await db.query("set local role anon");
    } else {
      await db.query("set local role authenticated");
      await db.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: id, role: "authenticated" })]);
    }
    const res = await db.query(sql, params);
    await db.query("commit");
    return res.rows;
  } catch (e) {
    await db.query("rollback");
    throw e;
  }
}
const sys = (sql, params) => db.query(sql, params).then((r) => r.rows);

/** Runs SQL as the server with the secret key (Supabase's service_role). */
async function asService(sql, params = []) {
  await db.query("begin");
  try {
    await db.query("set local role service_role");
    const res = await db.query(sql, params);
    await db.query("commit");
    return res.rows;
  } catch (e) {
    await db.query("rollback");
    throw e;
  }
}

async function createUser(key, role, active = true) {
  const id = uid();
  // Like Supabase Auth: the row is inserted with provider metadata only, and app_metadata
  // (role, first-login flag) is written by a later update.
  await sys(
    `insert into auth.users (id, email, raw_user_meta_data, raw_app_meta_data) values ($1, $2, $3, $4)`,
    [id, `${key}-${tag}@test.startech`, { full_name: `${key} ${tag}` }, { provider: "email", providers: ["email"] }],
  );
  await sys(`update auth.users set raw_app_meta_data = raw_app_meta_data || $2::jsonb where id = $1`, [
    id,
    { role, must_change_password: false },
  ]);
  if (!active) await sys(`update public.profiles set active = false where id = $1`, [id]);
  U[key] = id;
}

const phone = (n) => `+1617555${String(n).padStart(4, "0")}`;
let vendorId, batchId, leadA, leadB;

before(async () => {
  await db.connect();
  await createUser("admin", "admin");
  await createUser("manager", "sales_manager");
  await createUser("advA", "career_advisor");
  await createUser("advB", "career_advisor");
  await createUser("leadgen", "lead_gen");
  await createUser("gone", "career_advisor", false);
  // Other advisors from earlier runs would change auto-assign maths.
  await sys(`update public.profiles set active = false where role = 'career_advisor' and id <> all($1::uuid[])`, [[U.advA, U.advB]]);
});

after(async () => {
  await sys(`delete from public.sheet_syncs where created_by = any($1::uuid[])`, [Object.values(U)]);
  await sys(`delete from public.leads where imported_by = any($1::uuid[])`, [Object.values(U)]);
  await sys(`delete from public.import_batches where imported_by = any($1::uuid[])`, [Object.values(U)]);
  await sys(`delete from public.vendors where name like $1`, [`%${tag}%`]);
  // Profiles first: deleting an auth user now leaves its profile behind as a tombstone.
  await sys(`delete from public.profiles where id = any($1::uuid[])`, [Object.values(U)]);
  await sys(`delete from auth.users where id = any($1::uuid[])`, [Object.values(U)]);
  await db.end();
});

describe("profiles and anonymous access", () => {
  test("new auth users get a profile with the role from app_metadata", async () => {
    const [p] = await sys(`select role, must_change_password from public.profiles where id = $1`, [U.leadgen]);
    assert.equal(p.role, "lead_gen");
    assert.equal(p.must_change_password, false);
  });

  test("signed-out visitors cannot read anything", async () => {
    await assert.rejects(as("anon", `select * from public.leads`), /permission denied/);
    await assert.rejects(as("anon", `select * from public.profiles`), /permission denied/);
    await assert.rejects(as("anon", `select public.call_queue()`), /permission denied/);
  });

  test("only Admin can change roles", async () => {
    await assert.rejects(as(U.manager, `update public.profiles set role = 'admin' where id = $1`, [U.manager]), /only change your name/);
    assert.equal((await as(U.manager, `update public.profiles set role = 'admin' where id = $1 returning id`, [U.advA])).length, 0);
    const ok = await as(U.admin, `update public.profiles set full_name = full_name where id = $1 returning id`, [U.advA]);
    assert.equal(ok.length, 1);
  });
});

describe("import (lead gen specialist)", () => {
  test("lead gen can add a vendor and start a batch", async () => {
    [{ id: vendorId }] = await as(U.leadgen, `insert into public.vendors (name, cost_per_lead_usd) values ($1, 2.5) returning id`, [`Vendor ${tag}`]);
    [{ id: batchId }] = await as(
      U.leadgen,
      `insert into public.import_batches (vendor_id, file_name, list_name, imported_by, rows_total) values ($1, 'list.csv', 'Fall list', $2, 4) returning id`,
      [vendorId, U.leadgen],
    );
    assert.ok(batchId);
  });

  test("advisors cannot import or start batches", async () => {
    await assert.rejects(
      as(U.advA, `insert into public.import_batches (file_name, list_name, imported_by) values ('x.csv', 'x', $1)`, [U.advA]),
      /row-level security/,
    );
    await assert.rejects(as(U.advA, `select * from public.find_existing_contacts('{}', '{}', '{}')`), /cannot import/);
  });

  test("import_leads skips rows that collide with each other or bad rows", async () => {
    const rows = [
      { full_name: "Aarav Patel", phone_e164: phone(1), email: `aarav.${tag}@example.com`, market: "USA", timezone: "America/New_York" },
      { full_name: "Ananya Reddy", phone_e164: phone(2), email: `ananya.${tag}@example.com`, stage: "callback" },
      { full_name: "Aarav again", phone_e164: phone(1) }, // same phone as row 1
      { full_name: "", email: `blank.${tag}@example.com` }, // no name
      { full_name: "Rohan Mehta", email: `rohan.${tag}@example.com`, linkedin_url: `https://www.linkedin.com/in/rohan-${tag}` },
    ];
    const [{ import_leads: added }] = await as(U.leadgen, `select public.import_leads($1, $2)`, [batchId, JSON.stringify(rows)]);
    assert.equal(added, 3);
  });

  test("duplicate lookup sees every lead but returns only the values asked about", async () => {
    const found = await as(U.leadgen, `select * from public.find_existing_contacts($1, $2, $3)`, [
      [phone(1), phone(999)],
      [`rohan.${tag}@example.com`],
      [`https://www.linkedin.com/in/rohan-${tag}`],
    ]);
    assert.deepEqual(found.map((f) => f.kind).sort(), ["email", "linkedin", "phone"]);
  });

  test("lead gen sees only their imports, read-only, and no call history", async () => {
    const mine = await as(U.leadgen, `select id, stage from public.leads where batch_id = $1`, [batchId]);
    assert.equal(mine.length, 3);
    assert.ok(mine.some((l) => l.stage === "callback"), "call status mapped to stage");
    const upd = await as(U.leadgen, `update public.leads set notes = 'x' where batch_id = $1 returning id`, [batchId]);
    assert.equal(upd.length, 0);
    await assert.rejects(as(U.leadgen, `select public.log_call($1, 'interested')`, [mine[0].id]), /cannot log calls/);
    await assert.rejects(as(U.leadgen, `select public.change_stage($1, 'interested')`, [[mine[0].id]]), /cannot change stages/);
    await assert.rejects(as(U.leadgen, `select public.log_export(1, '{}')`), /cannot export/);
    const vendors = await as(U.leadgen, `select * from public.report_vendors()`);
    assert.ok(vendors.find((v) => v.vendor_id === vendorId));
  });

  test("lead gen cannot see other people's batches", async () => {
    await as(U.manager, `insert into public.import_batches (file_name, list_name, imported_by) values ('m.csv', 'manager list', $1)`, [U.manager]);
    const seen = await as(U.leadgen, `select imported_by from public.import_batches`);
    assert.ok(seen.every((b) => b.imported_by === U.leadgen));
  });
});

describe("assignment", () => {
  test("advisors see nothing before assignment; managers see the unassigned pool", async () => {
    assert.equal((await as(U.advA, `select id from public.leads where batch_id = $1`, [batchId])).length, 0);
    assert.equal((await as(U.manager, `select id from public.leads where batch_id = $1 and owner_id is null`, [batchId])).length, 3);
  });

  test("only Admin and Sales manager can assign", async () => {
    const ids = (await sys(`select id from public.leads where batch_id = $1`, [batchId])).map((r) => r.id);
    await assert.rejects(as(U.advA, `select public.assign_leads($1, $2)`, [ids, U.advA]), /Only an Admin or Sales manager/);
    await assert.rejects(as(U.leadgen, `select * from public.auto_assign($1)`, [ids]), /Only an Admin or Sales manager/);
  });

  test("auto-assign splits leads evenly across active career advisors", async () => {
    const ids = (await sys(`select id from public.leads where batch_id = $1 order by created_at`, [batchId])).map((r) => r.id);
    const res = await as(U.manager, `select * from public.auto_assign($1)`, [ids]);
    const counts = res.map((r) => r.assigned).sort();
    assert.deepEqual(counts, [1, 2]);
    assert.ok(res.every((r) => [U.advA, U.advB].includes(r.owner_id)), "never assigns to deactivated users");
    const owned = await sys(`select id, owner_id from public.leads where batch_id = $1`, [batchId]);
    leadA = owned.find((l) => l.owner_id === U.advA)?.id;
    leadB = owned.find((l) => l.owner_id === U.advB)?.id;
    assert.ok(leadA && leadB);
  });
});

describe("career advisor isolation", () => {
  test("an advisor cannot read another advisor's lead by id", async () => {
    assert.equal((await as(U.advA, `select id from public.leads where id = $1`, [leadB])).length, 0);
    assert.equal((await as(U.advA, `select id from public.leads where id = $1`, [leadA])).length, 1);
  });

  test("an advisor cannot edit, log calls on, or read history of another advisor's lead", async () => {
    assert.equal((await as(U.advA, `update public.leads set notes = 'x' where id = $1 returning id`, [leadB])).length, 0);
    await assert.rejects(as(U.advA, `select public.log_call($1, 'interested')`, [leadB]), /not assigned to you/);
    await assert.rejects(
      as(U.advA, `insert into public.calls (lead_id, user_id, outcome) values ($1, $2, 'interested')`, [leadB, U.advA]),
      /row-level security/,
    );
    assert.equal((await as(U.advA, `select * from public.stage_history where lead_id = $1`, [leadB])).length, 0);
  });

  test("an advisor cannot hand a lead to someone else or delete it", async () => {
    await assert.rejects(as(U.advA, `update public.leads set owner_id = $2 where id = $1`, [leadA, U.advB]), /Only an Admin or Sales manager can assign/);
    assert.equal((await as(U.advA, `delete from public.leads where id = $1 returning id`, [leadA])).length, 0);
    await assert.rejects(as(U.advA, `select public.log_export(1, '{}')`), /cannot export/);
    await assert.rejects(as(U.advA, `select * from public.report_vendors()`), /cannot see vendor reports/);
  });

  test("a deactivated user can read nothing, even with a valid token", async () => {
    await sys(`update public.leads set owner_id = $2 where id = $1`, [leadA, U.gone]);
    assert.equal((await as(U.gone, `select id from public.leads`)).length, 0);
    assert.equal((await as(U.gone, `select id from public.profiles where id <> $1`, [U.gone])).length, 0);
    await sys(`update public.leads set owner_id = $2 where id = $1`, [leadA, U.advA]);
  });
});

describe("call logging, queue and history", () => {
  test("logging a call sets stage, attempts and follow-up, and writes history and audit", async () => {
    await sys(`update public.leads set stage = 'new' where id = $1`, [leadA]);
    const [{ log_call: r }] = await as(U.advA, `select public.log_call($1, 'call_back', 'Call after 7 pm', now() + interval '2 hours', 120)`, [leadA]);
    assert.equal(r.stage, "callback");
    assert.equal(r.attempts, 1);
    const [lead] = await as(U.advA, `select stage, attempts, next_follow_up_at, last_called_at from public.leads where id = $1`, [leadA]);
    assert.equal(lead.stage, "callback");
    assert.ok(lead.last_called_at);
    const calls = await as(U.advA, `select outcome, note, user_id from public.calls where lead_id = $1`, [leadA]);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].user_id, U.advA);
    const hist = await sys(`select from_stage, to_stage, source, changed_by from public.stage_history where lead_id = $1 order by id`, [leadA]);
    assert.equal(hist.at(-1).source, "call");
    assert.equal(hist.at(-1).changed_by, U.advA);
    const audit = await sys(`select action from public.audit_log where entity_id = $1 or details->>'lead_id' = $1`, [leadA]);
    assert.ok(audit.some((a) => a.action === "call.log"));
    assert.ok(audit.some((a) => a.action === "lead.update"));
  });

  test("positive outcomes never move a lead backwards", async () => {
    await as(U.manager, `select public.change_stage($1, 'proposal_sent', 'board')`, [[leadA]]);
    const [{ log_call: r }] = await as(U.advA, `select public.log_call($1, 'interested')`, [leadA]);
    assert.equal(r.stage, "proposal_sent");
  });

  test("queue order: overdue warm leads, then new leads, then retries", async () => {
    // Leads owned by advisor B: new, retry due, warm overdue, and one not due yet.
    const mk = (name, n, extra) => sys(
      `insert into public.leads (full_name, phone_e164, owner_id, stage, attempts, next_follow_up_at, imported_by)
       values ($1, $2, $3, $4, $5, $6, $7) returning id`,
      [name, phone(n), U.advB, ...extra, U.leadgen]);
    await mk("Q New", 60, ["new", 0, null]);
    await mk("Q Retry", 61, ["attempting", 2, new Date(Date.now() - 3600e3)]);
    await mk("Q Warm", 62, ["callback", 1, new Date(Date.now() - 600e3)]);
    await mk("Q Tomorrow", 63, ["attempting", 1, new Date(Date.now() + 3 * 86400e3)]);
    const queue = await as(U.advB, `select full_name, bucket from public.call_queue() where full_name like 'Q %' order by rank`);
    assert.deepEqual(queue.map((q) => q.full_name), ["Q Warm", "Q New", "Q Retry"]);
    const other = await as(U.advA, `select full_name from public.call_queue() where full_name like 'Q %'`);
    assert.equal(other.length, 0, "advisors only get their own queue");
  });

  test("the 6th unanswered attempt moves a lead to Nurture; DNC leaves every queue", async () => {
    const [{ id }] = await sys(
      `insert into public.leads (full_name, phone_e164, owner_id, stage, attempts, imported_by) values ('Six Tries', $1, $2, 'attempting', 5, $3) returning id`,
      [phone(70), U.advB, U.leadgen]);
    const [{ log_call: r }] = await as(U.advB, `select public.log_call($1, 'no_answer')`, [id]);
    assert.equal(r.stage, "nurture");
    const [{ log_call: d }] = await as(U.advB, `select public.log_call($1, 'do_not_call')`, [id]);
    assert.equal(d.dnc, true);
    const q = await as(U.advB, `select id from public.call_queue() where id = $1`, [id]);
    assert.equal(q.length, 0);
  });

  test("KPIs are scoped by role", async () => {
    const [{ dashboard_kpis: a }] = await as(U.advA, `select public.dashboard_kpis()`);
    const [{ dashboard_kpis: m }] = await as(U.manager, `select public.dashboard_kpis()`);
    assert.ok(m.calls_logged_today >= a.calls_logged_today);
    assert.ok(a.calls_logged_today >= 2);
  });

  test("stage counts are scoped by role", async () => {
    const total = async (id) => (await as(id, `select sum(leads)::int as n from public.stage_counts()`))[0].n;
    const [{ n: own }] = await as(U.advA, `select count(*)::int as n from public.leads`);
    assert.equal(await total(U.advA), own);
    assert.ok((await total(U.manager)) > own);
  });
});

describe("undo and delete", () => {
  test("only Admin deletes leads", async () => {
    const [{ id }] = await sys(`insert into public.leads (full_name, phone_e164, imported_by) values ('Delete Me', $1, $2) returning id`, [phone(80), U.leadgen]);
    assert.equal((await as(U.manager, `delete from public.leads where id = $1 returning id`, [id])).length, 0);
    assert.equal((await as(U.admin, `delete from public.leads where id = $1 returning id`, [id])).length, 1);
    const audit = await sys(`select action from public.audit_log where entity_id = $1`, [id]);
    assert.ok(audit.some((a) => a.action === "lead.delete"));
  });

  test("undo removes only leads without calls, within 24 hours", async () => {
    await assert.rejects(as(U.advA, `select public.undo_import($1)`, [batchId]), /cannot undo/);
    const [{ undo_import: removed }] = await as(U.leadgen, `select public.undo_import($1)`, [batchId]);
    assert.equal(removed, 2, "of 3 leads, only leadA has calls");
    const left = await sys(`select id from public.leads where batch_id = $1`, [batchId]);
    assert.ok(left.some((l) => l.id === leadA), "the lead with calls stays");
    await assert.rejects(as(U.leadgen, `select public.undo_import($1)`, [batchId]), /already undone/);
  });

  test("imports older than 24 hours cannot be undone", async () => {
    const [{ id }] = await sys(
      `insert into public.import_batches (file_name, list_name, imported_by, imported_at, status) values ('old.csv', 'old', $1, now() - interval '25 hours', 'completed') returning id`,
      [U.manager]);
    await assert.rejects(as(U.manager, `select public.undo_import($1)`, [id]), /within 24 hours/);
  });

  test("history and audit cannot be written through the API", async () => {
    await assert.rejects(as(U.admin, `insert into public.audit_log (action, entity) values ('x', 'y')`), /permission denied/);
    await assert.rejects(as(U.admin, `delete from public.stage_history`), /permission denied/);
    assert.equal((await as(U.manager, `select id from public.audit_log`)).length, 0, "audit log is Admin-only");
  });
});

describe("removing users", () => {
  let leaving, owned, callId;

  before(async () => {
    await createUser("leaving", "career_advisor");
    leaving = U.leaving;
    owned = [];
    for (const n of [90, 91]) {
      const [{ id }] = await sys(`insert into public.leads (full_name, phone_e164, owner_id, imported_by) values ('Owned', $1, $2, $3) returning id`, [phone(n), leaving, U.manager]);
      owned.push(id);
    }
    [{ id: callId }] = await sys(`insert into public.calls (lead_id, user_id, outcome) values ($1, $2, 'no_answer') returning id`, [owned[0], leaving]);
  });

  test("only an Admin can remove, never themselves", async () => {
    await assert.rejects(as(U.manager, `select public.remove_user($1, null)`, [leaving]), /Only an Admin/);
    await assert.rejects(as(U.admin, `select public.remove_user($1, null)`, [U.admin]), /your own account/);
  });

  test("the new owner must be an active caller", async () => {
    await assert.rejects(as(U.admin, `select public.remove_user($1, $2)`, [leaving, U.leadgen]), /Pick an active/);
    await assert.rejects(as(U.admin, `select public.remove_user($1, $2)`, [leaving, U.gone]), /Pick an active/);
    await assert.rejects(as(U.admin, `select public.remove_user($1, $2)`, [leaving, leaving]), /Pick an active/);
  });

  test("leads move, the profile becomes a '(removed)' tombstone, history keeps the name", async () => {
    const [{ remove_user: moved }] = await as(U.admin, `select public.remove_user($1, $2)`, [leaving, U.advB]);
    assert.equal(moved, 2);
    const leads = await sys(`select owner_id from public.leads where id = any($1::uuid[])`, [owned]);
    assert.ok(leads.every((l) => l.owner_id === U.advB));

    // The auth account goes next; the profile and the call stay.
    await sys(`delete from auth.users where id = $1`, [leaving]);
    const [p] = await sys(`select active, deleted_at, display_name, full_name from public.profiles where id = $1`, [leaving]);
    assert.equal(p.active, false);
    assert.ok(p.deleted_at);
    assert.equal(p.display_name, `${p.full_name} (removed)`);
    const [call] = await as(U.admin, `select c.user_id, p.display_name from public.calls c join public.profiles p on p.id = c.user_id where c.id = $1`, [callId]);
    assert.equal(call.user_id, leaving);
    assert.match(call.display_name, /\(removed\)$/);

    const audit = await sys(`select action, user_id, details from public.audit_log where entity_id = $1 and action = 'user.delete'`, [leaving]);
    assert.equal(audit.length, 1);
    assert.equal(audit[0].user_id, U.admin);
    assert.equal(audit[0].details.leads_moved, 2);

    // Removing again is a no-op, and the tombstone can't be brought back.
    const [{ remove_user: again }] = await as(U.admin, `select public.remove_user($1, null)`, [leaving]);
    assert.equal(again, 0);
    await assert.rejects(as(U.admin, `update public.profiles set active = true where id = $1`, [leaving]), /was removed/);
  });

  test("the email can be used for a new account", async () => {
    const [{ email }] = await sys(`select email from public.profiles where id = $1`, [leaving]);
    const id = uid();
    await sys(`insert into auth.users (id, email) values ($1, $2)`, [id, email]);
    const [p] = await sys(`select deleted_at from public.profiles where id = $1`, [id]);
    assert.equal(p.deleted_at, null);
    U.reused = id;
  });

  test("deactivate and reactivate are logged as such", async () => {
    await as(U.admin, `update public.profiles set active = false where id = $1`, [U.advB]);
    await as(U.admin, `update public.profiles set active = true where id = $1`, [U.advB]);
    const audit = await sys(`select action from public.audit_log where entity_id = $1 order by id`, [U.advB]);
    const actions = audit.map((a) => a.action);
    assert.ok(actions.includes("user.deactivate") && actions.includes("user.reactivate"), actions.join());
  });

  test("the last active Admin can't be removed, deactivated or demoted", async () => {
    // Every other Admin from earlier runs steps aside for this test.
    await sys(`update public.profiles set active = false where role = 'admin' and id <> $1 and deleted_at is null`, [U.admin]);
    await createUser("admin2", "admin");
    // With two Admins, one can remove the other.
    const [{ remove_user: n }] = await as(U.admin2, `select public.remove_user($1, null)`, [U.admin]);
    assert.equal(n, 0);
    // admin2 is now the last one: no demoting, deactivating or removing them by any route.
    await assert.rejects(as(U.admin2, `select public.remove_user($1, null)`, [U.admin2]), /your own account/);
    await assert.rejects(as(U.admin2, `update public.profiles set role = 'sales_manager' where id = $1`, [U.admin2]), /at least one active Admin/);
    await assert.rejects(sys(`update public.profiles set active = false where id = $1`, [U.admin2]), /at least one active Admin/);
  });
});

describe("my profile", () => {
  test("anyone can change their own name, phone and pictures", async () => {
    const rows = await as(
      U.advA,
      `update public.profiles set full_name = 'Advisor A Renamed', phone = '+14165550100', avatar_path = id::text || '/avatar-1.webp' where id = $1 returning id`,
      [U.advA],
    );
    assert.equal(rows.length, 1);
  });

  test("but not someone else's, and not their role, email or status", async () => {
    assert.equal((await as(U.advA, `update public.profiles set full_name = 'x' where id = $1 returning id`, [U.advB])).length, 0);
    await assert.rejects(as(U.advA, `update public.profiles set role = 'admin' where id = $1`, [U.advA]), /only change your name/);
    await assert.rejects(as(U.advA, `update public.profiles set email = 'new@x.com' where id = $1`, [U.advA]), /only change your name/);
    await assert.rejects(as(U.advA, `update public.profiles set must_change_password = true where id = $1`, [U.advA]), /only change your name/);
    // Pictures must be in their own folder; phone numbers must be E.164.
    await assert.rejects(as(U.advA, `update public.profiles set avatar_path = $2 || '/a.webp' where id = $1`, [U.advA, U.advB]), /avatar_path_own_folder/);
    await assert.rejects(as(U.advA, `update public.profiles set phone = '555-0100' where id = $1`, [U.advA]), /phone_e164/);
  });

  test("everyone saves their own theme, and only light, dark or system", async () => {
    const audited = async () => (await sys(`select count(*)::int as n from public.audit_log where entity_id = $1`, [U.advA]))[0].n;
    const before = await audited();
    const rows = await as(U.advA, `update public.profiles set theme = 'dark' where id = $1 returning theme`, [U.advA]);
    assert.deepEqual(rows, [{ theme: "dark" }]);
    assert.equal((await as(U.advA, `update public.profiles set theme = 'dark' where id = $1 returning id`, [U.advB])).length, 0);
    await assert.rejects(as(U.advA, `update public.profiles set theme = 'blue' where id = $1`, [U.advA]), /profiles_theme_valid/);
    assert.equal(await audited(), before, "theme changes aren't audited");
  });

  test("everyone saves their own sidebar state, unaudited", async () => {
    const audited = async () => (await sys(`select count(*)::int as n from public.audit_log where entity_id = $1`, [U.advA]))[0].n;
    const before = await audited();
    assert.deepEqual(await as(U.advA, `update public.profiles set sidebar_collapsed = true where id = $1 returning sidebar_collapsed`, [U.advA]), [
      { sidebar_collapsed: true },
    ]);
    assert.equal((await as(U.advA, `update public.profiles set sidebar_collapsed = true where id = $1 returning id`, [U.advB])).length, 0);
    assert.equal(await audited(), before, "sidebar changes aren't audited");
  });

  test("deactivated users can't edit their profile", async () => {
    assert.equal((await as(U.gone, `update public.profiles set full_name = 'x' where id = $1 returning id`, [U.gone])).length, 0);
  });

  test("storage: only your own folder in profile-images", async () => {
    await as(U.advA, `insert into storage.objects (bucket_id, name, owner) values ('profile-images', $1 || '/avatar-1.webp', $1::uuid)`, [U.advA]);
    await assert.rejects(
      as(U.advA, `insert into storage.objects (bucket_id, name, owner) values ('profile-images', $1 || '/avatar-1.webp', $2::uuid)`, [U.advB, U.advA]),
      /row-level security/,
    );
    await assert.rejects(
      as(U.gone, `insert into storage.objects (bucket_id, name, owner) values ('profile-images', $1 || '/a.webp', $1::uuid)`, [U.gone]),
      /row-level security/,
    );
    assert.equal((await as(U.advB, `delete from storage.objects where name like $1 || '/%' returning id`, [U.advA])).length, 0);
    assert.equal((await as(U.advA, `delete from storage.objects where name like $1 || '/%' returning id`, [U.advA])).length, 1);
    const [bucket] = await sys(`select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'profile-images'`);
    assert.equal(bucket.file_size_limit, "5242880");
    assert.deepEqual(bucket.allowed_mime_types, ["image/jpeg", "image/png", "image/webp"]);
  });
});

describe("google sheet sync", () => {
  let syncId;
  // Earlier suites change U.sheetAdmin; this one gets its own.
  before(() => createUser("sheetAdmin", "admin"));
  const sheetRow = (n, extra = {}) => ({ full_name: `Sheet Lead ${n} ${tag}`, phone_e164: phone(8000 + n), market: "USA", timezone: "America/New_York", ...extra });

  test("only Admins can see and set up sheet syncs", async () => {
    const insert = `insert into public.sheet_syncs (spreadsheet_id, spreadsheet_title, sheet_id, sheet_title, mapping, list_name)
      values ($1, 'Team leads', 0, 'Sheet1', '{"full_name": "Name", "phone": "Phone"}', $2) returning id`;
    await assert.rejects(as(U.manager, insert, [`sheet${tag}manager0000000000`, `List ${tag}`]), /row-level security/);
    [{ id: syncId }] = await as(U.sheetAdmin, insert, [`sheet${tag}admin000000000000`, `List ${tag}`]);
    assert.equal((await as(U.manager, `select id from public.sheet_syncs where id = $1`, [syncId])).length, 0);
    assert.equal((await as(U.sheetAdmin, `select id from public.sheet_syncs where id = $1`, [syncId])).length, 1);
    const [log] = await sys(`select action, user_id from public.audit_log where entity_id = $1`, [syncId]);
    assert.deepEqual(log, { action: "sheet.connect", user_id: U.sheetAdmin });
  });

  test("the sync functions are for the server only", async () => {
    await assert.rejects(as(U.sheetAdmin, `select * from public.sheet_sync_insert($1, '[]')`, [syncId]), /permission denied/);
    await assert.rejects(as(U.sheetAdmin, `select * from public.sheet_sync_update('[]')`), /permission denied/);
    await assert.rejects(as(U.sheetAdmin, `select * from public.sheet_sync_status('{}')`), /permission denied/);
    await assert.rejects(as(U.sheetAdmin, `insert into public.sheet_sync_runs (sync_id, trigger) values ($1, 'manual')`, [syncId]), /permission denied/);
  });

  test("new rows become leads in the sync's batch; collisions come back as problems", async () => {
    const rows = [sheetRow(1), sheetRow(2, { email: `Sheet2-${tag}@Example.com` }), sheetRow(3, { phone_e164: phone(8001) })];
    const out = await asService(`select * from public.sheet_sync_insert($1, $2)`, [syncId, JSON.stringify(rows)]);
    assert.deepEqual(out.map((r) => [r.row_idx, !!r.new_lead_id, r.problem]), [[0, true, null], [1, true, null], [2, false, "Already in the CRM"]]);
    const [sync] = await sys(`select batch_id from public.sheet_syncs where id = $1`, [syncId]);
    const leads = await sys(`select email, batch_id, imported_by from public.leads where id = any($1::uuid[])`, [out.filter((r) => r.new_lead_id).map((r) => r.new_lead_id)]);
    assert.ok(leads.every((l) => l.batch_id === sync.batch_id && l.imported_by === U.sheetAdmin));
    assert.ok(leads.some((l) => l.email === `sheet2-${tag}@example.com`));
    const [batch] = await sys(`select rows_added, list_name from public.import_batches where id = $1`, [sync.batch_id]);
    assert.deepEqual(batch, { rows_added: 2, list_name: `List ${tag}` });
    const [{ n }] = await sys(`select count(*)::int as n from public.sheet_sync_links where sync_id = $1`, [syncId]);
    assert.equal(n, 2);
  });

  test("contact edits update the lead; a value another lead has is refused", async () => {
    const [a] = await sys(`select id from public.leads where phone_e164 = $1`, [phone(8001)]);
    const [b] = await sys(`select id from public.leads where phone_e164 = $1`, [phone(8002)]);
    const out = await asService(`select * from public.sheet_sync_update($1)`, [
      JSON.stringify([
        { lead_id: a.id, full_name: `Renamed ${tag}`, university: "MIT" },
        { lead_id: b.id, phone_e164: phone(8001) },
      ]),
    ]);
    assert.deepEqual(out.map((r) => r.problem), [null, "That phone, email or LinkedIn already belongs to another lead"]);
    const [lead] = await sys(`select full_name, university, stage from public.leads where id = $1`, [a.id]);
    assert.deepEqual(lead, { full_name: `Renamed ${tag}`, university: "MIT", stage: "new" });
    const [audit] = await sys(`select details->>'source' as source from public.audit_log where entity_id = $1 and action = 'lead.update'`, [a.id]);
    assert.equal(audit.source, "sheet");
  });

  test("status for the write-back has stage, owner and the latest call", async () => {
    const [a] = await sys(`select id from public.leads where phone_e164 = $1`, [phone(8001)]);
    await sys(`update public.leads set owner_id = $2 where id = $1`, [a.id, U.advA]);
    await sys(`insert into public.calls (lead_id, user_id, outcome, started_at) values ($1, $2, 'no_answer', now() - interval '1 hour'), ($1, $2, 'interested', now())`, [a.id, U.advA]);
    const [row] = await asService(`select * from public.sheet_sync_status($1)`, [[a.id]]);
    assert.equal(row.last_outcome, "interested");
    const [owner] = await sys(`select display_name from public.profiles where id = $1`, [U.advA]);
    assert.equal(row.owner_name, owner.display_name);
  });

  test("removing a sync keeps its leads", async () => {
    const [sync] = await sys(`select batch_id from public.sheet_syncs where id = $1`, [syncId]);
    await as(U.sheetAdmin, `delete from public.sheet_syncs where id = $1`, [syncId]);
    const [{ n }] = await sys(`select count(*)::int as n from public.leads where batch_id = $1`, [sync.batch_id]);
    assert.equal(n, 2);
  });
});

describe("zoom phone calls", () => {
  let lead, other;
  before(async () => {
    [{ id: lead }] = await sys(`insert into public.leads (full_name, phone_e164, owner_id, imported_by) values ('Zoom Lead', $1, $2, $3) returning id`, [phone(901), U.advA, U.leadgen]);
    [{ id: other }] = await sys(`insert into public.leads (full_name, phone_e164, owner_id, imported_by) values ('Zoom Other', $1, $2, $3) returning id`, [phone(902), U.advB, U.leadgen]);
  });

  test("an advisor saves a Zoom call on their lead, then logs its outcome on the same row", async () => {
    const zid = `zc-${tag}-1`;
    const [saved] = await as(U.advA, `select * from public.record_zoom_call($1, $2, now() - interval '3 minutes', 125)`, [lead, zid]);
    assert.equal(saved.outcome, null);
    // Saving again (the log-completed event) returns the same row.
    const [again] = await as(U.advA, `select * from public.record_zoom_call($1, $2, now(), 130)`, [lead, zid]);
    assert.equal(again.call_id, saved.call_id);

    const [{ log_call: r }] = await as(U.advA, `select public.log_call($1, 'interested', 'Zoom call', null, null, $2)`, [lead, saved.call_id]);
    assert.equal(r.call_id, saved.call_id);
    const rows = await sys(`select outcome, duration_sec, source, user_id, stage_after from public.calls where zoom_call_id = $1`, [zid]);
    assert.deepEqual(rows, [{ outcome: "interested", duration_sec: 125, source: "zoom", user_id: U.advA, stage_after: "interested" }]);
    const audit = await sys(`select action from public.audit_log where entity_id = $1 order by id`, [saved.call_id]);
    assert.deepEqual(audit.map((a) => a.action), ["call.zoom", "call.log"]);

    // A logged call can't be logged again or rewritten.
    await assert.rejects(as(U.advA, `select public.log_call($1, 'no_answer', null, null, null, $2)`, [lead, saved.call_id]), /already has an outcome/);
    assert.equal((await as(U.advA, `update public.calls set outcome = 'busy' where id = $1 returning id`, [saved.call_id])).length, 0);
  });

  test("an advisor can't save calls on someone else's lead or change what Zoom recorded", async () => {
    await assert.rejects(as(U.advA, `select * from public.record_zoom_call($1, $2, now(), 10)`, [other, `zc-${tag}-x`]), /row-level security/);
    await assert.rejects(as(U.leadgen, `select * from public.record_zoom_call($1, $2, now(), 10)`, [lead, `zc-${tag}-y`]), /cannot log calls/);
    const [saved] = await as(U.advA, `select * from public.record_zoom_call($1, $2, now(), 40)`, [lead, `zc-${tag}-2`]);
    await assert.rejects(as(U.advA, `update public.calls set started_at = now() - interval '1 day' where id = $1`, [saved.call_id]), /Only the outcome/);
  });

  test("webhook calls match the lead by phone, and the owner logs the outcome", async () => {
    const [{ zoom_webhook_call: id }] = await asService(`select public.zoom_webhook_call($1)`, [
      { zoom_call_id: `zc-${tag}-3`, phone: phone(901), user_id: null, direction: "outbound", started_at: new Date(Date.now() - 3600_000).toISOString(), duration_sec: 61 },
    ]);
    assert.ok(id);
    const [unknown] = await asService(`select public.zoom_webhook_call($1)`, [{ zoom_call_id: `zc-${tag}-4`, phone: "+16175559999" }]);
    assert.equal(unknown.zoom_webhook_call, null);
    // The recording arrives later on the same call.
    await asService(`select public.zoom_webhook_call($1)`, [{ zoom_call_id: `zc-${tag}-3`, phone: phone(901), recording_url: "https://zoom.us/v2/phone/recording/download/abc" }]);
    const [row] = await sys(`select user_id, duration_sec, recording_url, source from public.calls where id = $1`, [id]);
    assert.deepEqual(row, { user_id: null, duration_sec: 61, recording_url: "https://zoom.us/v2/phone/recording/download/abc", source: "zoom_webhook" });

    // Visible to the lead's owner, who completes it; not to the other advisor.
    assert.equal((await as(U.advB, `select id from public.calls where id = $1`, [id])).length, 0);
    await as(U.advA, `select public.log_call($1, 'voicemail', null, null, null, $2)`, [lead, id]);
    const [done] = await sys(`select outcome, user_id from public.calls where id = $1`, [id]);
    assert.deepEqual(done, { outcome: "voicemail", user_id: U.advA });

    await assert.rejects(as(U.admin, `select public.zoom_webhook_call($1)`, [{ zoom_call_id: "x", phone: phone(901) }]), /permission denied/);
  });

  test("a webhook for a call the CRM already saved updates that row instead of adding one", async () => {
    const [{ id: third }] = await sys(`insert into public.leads (full_name, phone_e164, owner_id, imported_by) values ('Zoom Third', $1, $2, $3) returning id`, [phone(903), U.advA, U.leadgen]);
    const started = new Date(Date.now() - 5 * 60_000);
    const [saved] = await as(U.advA, `select * from public.record_zoom_call($1, $2, $3, null)`, [third, `zc-${tag}-emb`, started.toISOString()]);
    // Zoom's webhook uses its own call ID and a start time a few seconds off.
    const hook = { zoom_call_id: `zc-${tag}-hook`, phone: phone(903), direction: "outbound", started_at: new Date(started.getTime() + 20_000).toISOString(), duration_sec: 95 };
    const [{ zoom_webhook_call: id }] = await asService(`select public.zoom_webhook_call($1)`, [hook]);
    assert.equal(id, saved.call_id);
    const [{ zoom_webhook_call: again }] = await asService(`select public.zoom_webhook_call($1)`, [{ ...hook, duration_sec: null, recording_url: "https://zoom.us/v2/phone/recording/download/def" }]);
    assert.equal(again, saved.call_id);
    const rows = await sys(`select duration_sec, recording_url, source from public.calls where lead_id = $1`, [third]);
    assert.deepEqual(rows, [{ duration_sec: 95, recording_url: "https://zoom.us/v2/phone/recording/download/def", source: "zoom" }]);

    // A call ten minutes later is a different call.
    const later = { ...hook, zoom_call_id: `zc-${tag}-hook2`, started_at: new Date(started.getTime() + 10 * 60_000).toISOString() };
    const [{ zoom_webhook_call: other }] = await asService(`select public.zoom_webhook_call($1)`, [later]);
    assert.notEqual(other, saved.call_id);
    assert.equal((await sys(`select count(*)::int as n from public.calls where lead_id = $1`, [third]))[0].n, 2);

    // A quick redial: two CRM calls a minute apart each get their own webhook call.
    const t0 = Date.now() - 30 * 60_000;
    const [a] = await as(U.advA, `select * from public.record_zoom_call($1, $2, $3, 0)`, [third, `zc-${tag}-ra`, new Date(t0).toISOString()]);
    const [b] = await as(U.advA, `select * from public.record_zoom_call($1, $2, $3, 0)`, [third, `zc-${tag}-rb`, new Date(t0 + 60_000).toISOString()]);
    const send = (zid, at) => asService(`select public.zoom_webhook_call($1)`, [{ zoom_call_id: zid, phone: phone(903), started_at: new Date(at).toISOString(), duration_sec: 12 }]);
    const [[{ zoom_webhook_call: ha }], [{ zoom_webhook_call: hb }]] = [await send(`zc-${tag}-wa`, t0 + 3_000), await send(`zc-${tag}-wb`, t0 + 62_000)];
    assert.deepEqual([ha, hb], [a.call_id, b.call_id]);
    // The advisor can't move the webhook's ID to another call.
    await assert.rejects(as(U.advA, `update public.calls set zoom_alt_id = null where id = $1`, [a.call_id]), /Only the outcome/);
  });

  test("recording links: Zoom only, and only on your own call", async () => {
    const zid = `zc-${tag}-5`;
    await as(U.advA, `select * from public.record_zoom_call($1, $2, now(), 30)`, [lead, zid]);
    await assert.rejects(as(U.advA, `select public.set_call_recording($1, 'https://evil.example/x')`, [zid]), /Not a Zoom recording link/);
    const [{ set_call_recording: mine }] = await as(U.advA, `select public.set_call_recording($1, 'https://applications.zoom.us/rec/1')`, [zid]);
    assert.equal(mine, true);
    const [{ set_call_recording: theirs }] = await as(U.advB, `select public.set_call_recording($1, 'https://zoom.us/rec/2')`, [zid]);
    assert.equal(theirs, false);
  });

  test("reports skip calls whose outcome isn't logged", async () => {
    await as(U.advA, `select * from public.record_zoom_call($1, $2, now(), 5)`, [lead, `zc-${tag}-6`]);
    const rows = await as(U.admin, `select * from public.report_outcomes(1)`);
    assert.ok(rows.every((r) => r.outcome !== null));
  });
});
