import { timingSafeEqual } from "node:crypto"

import { NextResponse, type NextRequest } from "next/server"

import { runAllSheetSyncs } from "@/lib/sheets/sync"

// Called every 10 minutes by Supabase (pg_cron + pg_net, set up by scripts/provision.mjs)
// with "Authorization: Bearer <SHEET_SYNC_SECRET>". Vercel Hobby cron jobs run only daily,
// hence the database schedule. The proxy lets this path through without a session; the
// secret is the only way in.

export const maxDuration = 60

function authorized(request: NextRequest) {
  const secret = process.env.SHEET_SYNC_SECRET
  if (!secret || secret.length < 24) return false
  const given = Buffer.from(request.headers.get("authorization") ?? "")
  const expected = Buffer.from(`Bearer ${secret}`)
  return given.length === expected.length && timingSafeEqual(given, expected)
}

export async function POST(request: NextRequest) {
  if (!authorized(request)) return NextResponse.json({ error: "Not allowed." }, { status: 401 })
  const results = await runAllSheetSyncs()
  return NextResponse.json({ ran: results.length, results })
}
