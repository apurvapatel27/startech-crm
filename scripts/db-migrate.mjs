// Applies supabase/migrations/*.sql in order, once each, and records them in
// public.schema_migrations.
//
//   node --env-file=.env.local scripts/db-migrate.mjs            # uses DATABASE_URL (Postgres connection string)
//   node scripts/db-migrate.mjs --api <project-ref>             # uses the Supabase Management API
//                                                               # (SUPABASE_ACCESS_TOKEN), no database password needed
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import pg from "pg";

const dir = new URL("../supabase/migrations/", import.meta.url);
const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();

const apiIndex = process.argv.indexOf("--api");
const ref = apiIndex > -1 ? process.argv[apiIndex + 1] : null;

async function makeRunner() {
  if (ref) {
    const token = process.env.SUPABASE_ACCESS_TOKEN;
    if (!token) throw new Error("SUPABASE_ACCESS_TOKEN is not set");
    return {
      async query(sql) {
        const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
          body: JSON.stringify({ query: sql }),
        });
        const body = await res.text();
        if (!res.ok) throw new Error(`${res.status} ${body}`);
        return JSON.parse(body || "[]");
      },
      async end() {},
    };
  }
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set (or pass --api <project-ref>)");
  const client = new pg.Client({ connectionString: url, ssl: /localhost|127\.0\.0\.1/.test(url) ? false : { rejectUnauthorized: false } });
  await client.connect();
  return {
    async query(sql) {
      const res = await client.query(sql);
      return (Array.isArray(res) ? res.at(-1) : res).rows;
    },
    end: () => client.end(),
  };
}

const db = await makeRunner();
try {
  await db.query(`create table if not exists public.schema_migrations (
    name text primary key, applied_at timestamptz not null default now())`);
  await db.query(`alter table public.schema_migrations enable row level security`);
  const applied = new Set((await db.query(`select name from public.schema_migrations`)).map((r) => r.name));
  let ran = 0;
  for (const file of files) {
    if (applied.has(file)) continue;
    const sql = readFileSync(join(dir.pathname.replace(/^\/(\w:)/, "$1"), file), "utf8");
    process.stdout.write(`→ ${file} … `);
    await db.query(`begin;\n${sql}\ninsert into public.schema_migrations (name) values ('${file}');\ncommit;`);
    console.log("done");
    ran++;
  }
  console.log(ran ? `Applied ${ran} migration(s).` : "Database is up to date.");
} finally {
  await db.end();
}
