// All leads filters, read from the URL. Shared by the All leads page and the CSV export so an
// export always contains exactly what the table shows.

import { STAGES, type StageKey } from "@/lib/stages"

export type LeadFilters = {
  q: string | null
  stage: StageKey | null
  /** uuid, "none" (Unassigned) or null (anyone). */
  owner: string | null
  vendor: string | null
  batch: string | null
  market: "USA" | "Canada" | null
  dnc: boolean
  /** "yes" (has a LinkedIn profile), "no" or null (either). */
  linkedin: "yes" | "no" | null
  sort: "created" | "follow_up" | "name" | "updated"
  dir: "asc" | "desc"
  page: number
}

export const PAGE_SIZE = 50

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

type Params = Record<string, string | string[] | undefined> | URLSearchParams

function get(params: Params, key: string) {
  const v = params instanceof URLSearchParams ? params.get(key) : params[key]
  return (Array.isArray(v) ? v[0] : v) ?? null
}

export function parseFilters(params: Params): LeadFilters {
  const stage = get(params, "stage")
  const owner = get(params, "owner")
  const vendor = get(params, "vendor")
  const batch = get(params, "batch")
  const market = get(params, "market")
  const sort = get(params, "sort")
  const linkedin = get(params, "linkedin")
  const q = get(params, "q")?.trim().slice(0, 100) || null
  return {
    q,
    stage: stage && (STAGES as readonly string[]).includes(stage) ? (stage as StageKey) : null,
    owner: owner === "none" || (owner && UUID.test(owner)) ? owner : null,
    vendor: vendor && UUID.test(vendor) ? vendor : null,
    batch: batch && UUID.test(batch) ? batch : null,
    market: market === "USA" || market === "Canada" ? market : null,
    dnc: get(params, "dnc") === "1",
    linkedin: linkedin === "yes" || linkedin === "no" ? linkedin : null,
    sort: sort === "follow_up" || sort === "name" || sort === "updated" ? sort : "created",
    dir: get(params, "dir") === "asc" ? "asc" : "desc",
    page: Math.max(1, Math.min(10_000, Number(get(params, "page")) || 1)),
  }
}

/** Filters as URL params (without defaults), for links and the export URL. */
export function filtersToParams(f: Partial<LeadFilters>) {
  const p = new URLSearchParams()
  if (f.q) p.set("q", f.q)
  if (f.stage) p.set("stage", f.stage)
  if (f.owner) p.set("owner", f.owner)
  if (f.vendor) p.set("vendor", f.vendor)
  if (f.batch) p.set("batch", f.batch)
  if (f.market) p.set("market", f.market)
  if (f.dnc) p.set("dnc", "1")
  if (f.linkedin) p.set("linkedin", f.linkedin)
  if (f.sort && f.sort !== "created") p.set("sort", f.sort)
  if (f.dir && f.dir !== "desc") p.set("dir", f.dir)
  if (f.page && f.page > 1) p.set("page", String(f.page))
  return p
}

/** Minimal shape of a Supabase filter builder, so this works for any select on leads. */
type Filterable<T> = {
  eq(column: string, value: unknown): T
  is(column: string, value: null | boolean): T
  not(column: string, operator: string, value: unknown): T
  or(filters: string): T
  order(column: string, options: { ascending: boolean; nullsFirst?: boolean }): T
}

export function applyFilters<T extends Filterable<T>>(query: T, f: LeadFilters): T {
  let q = query
  if (f.stage) q = q.eq("stage", f.stage)
  if (f.owner === "none") q = q.is("owner_id", null)
  else if (f.owner) q = q.eq("owner_id", f.owner)
  if (f.vendor) q = q.eq("vendor_id", f.vendor)
  if (f.batch) q = q.eq("batch_id", f.batch)
  if (f.market) q = q.eq("market", f.market)
  if (f.dnc) q = q.eq("dnc", true)
  if (f.linkedin === "yes") q = q.not("linkedin_url", "is", null)
  else if (f.linkedin === "no") q = q.is("linkedin_url", null)
  if (f.q) {
    // PostgREST filter syntax uses , ( ) and quotes; drop them from the search text.
    const text = f.q.replace(/[,()"'\\%*]/g, " ").trim()
    const digits = f.q.replace(/\D/g, "")
    const parts = text ? [`full_name.ilike.*${text}*`, `email.ilike.*${text}*`, `university.ilike.*${text}*`] : []
    if (digits.length >= 3) parts.push(`phone_e164.like.*${digits}*`)
    if (parts.length) q = q.or(parts.join(","))
  }
  const ascending = f.dir === "asc"
  const column = { created: "created_at", follow_up: "next_follow_up_at", name: "full_name", updated: "updated_at" }[f.sort]
  q = q.order(column, { ascending, nullsFirst: false })
  return q.order("id", { ascending: true })
}
