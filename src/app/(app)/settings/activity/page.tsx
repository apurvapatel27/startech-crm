import type { Metadata } from "next"
import Link from "next/link"
import { HistoryIcon } from "lucide-react"

import { EmptyState } from "@/components/patterns/empty-state"
import { ErrorCard } from "@/components/patterns/error-card"
import { InitialsAvatar } from "@/components/patterns/initials-avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import type { AuditLogRow, Json } from "@/lib/database.types"
import { formatClock, formatDay } from "@/lib/format"
import { profileImageUrl } from "@/lib/profile-images"
import { ROLE_LABEL, isRole } from "@/lib/roles"
import { requireArea } from "@/lib/session"
import { createClient } from "@/lib/supabase/server"
import { cn } from "@/lib/utils"

export const metadata: Metadata = { title: "Activity" }

const PAGE = 50

const KINDS = [
  { key: "all", label: "All" },
  { key: "user", label: "Users" },
  { key: "lead", label: "Leads" },
  { key: "call", label: "Calls" },
  { key: "import", label: "Imports" },
  { key: "vendor", label: "Vendors" },
  { key: "sheet", label: "Sheets" },
  { key: "leads.export", label: "Exports" },
] as const
type Kind = (typeof KINDS)[number]["key"]

type Entry = Pick<AuditLogRow, "id" | "action" | "entity" | "entity_id" | "details" | "created_at"> & {
  user: { full_name: string; avatar_path: string | null } | null
}

const CATEGORY: Record<string, { label: string; tone: "primary" | "secondary" | "success" | "warning" | "info" | "neutral" }> = {
  user: { label: "User", tone: "primary" },
  lead: { label: "Lead", tone: "secondary" },
  call: { label: "Call", tone: "success" },
  import: { label: "Import", tone: "info" },
  vendor: { label: "Vendor", tone: "warning" },
  sheet: { label: "Sheet", tone: "info" },
  leads: { label: "Export", tone: "neutral" },
}
const category = (action: string) => CATEGORY[action.split(".")[0]!] ?? { label: "Other", tone: "neutral" as const }

function text(details: Json, key: string) {
  const v = details && typeof details === "object" && !Array.isArray(details) ? details[key] : undefined
  return typeof v === "string" || typeof v === "number" ? String(v) : null
}

/** [before, after] for a changed field. */
function pair(details: Json, key: string): [string | null, string | null] {
  const v = details && typeof details === "object" && !Array.isArray(details) ? details[key] : undefined
  if (!Array.isArray(v)) return [null, null]
  return [typeof v[0] === "string" ? v[0] : null, typeof v[1] === "string" ? v[1] : null]
}

/** One readable line per audit entry. */
function describe(e: Entry) {
  const d = e.details
  const who = text(d, "name") ?? text(d, "email") ?? ""
  switch (e.action) {
    case "user.create":
      // The role arrives a moment later (Supabase writes it in a second step), as a user.update.
      return `Added ${text(d, "email")}`
    case "user.update": {
      const email = text(d, "email") ?? "a user"
      const [fromRole, toRole] = pair(d, "role")
      const [fromName, toName] = pair(d, "full_name")
      const [fromEmail, toEmail] = pair(d, "emails")
      const parts: string[] = []
      if (toRole && fromRole !== toRole) parts.push(`role to ${isRole(toRole) ? ROLE_LABEL[toRole] : toRole}`)
      if (toName && fromName !== toName) parts.push(`name to ${toName}`)
      if (toEmail && fromEmail !== toEmail) return `Changed ${fromEmail}'s email to ${toEmail}${parts.length ? ` and ${parts.join(" and ")}` : ""}`
      return parts.length ? `Set ${email}'s ${parts.join(" and ")}` : `Changed ${email}`
    }
    case "user.deactivate":
      return `Deactivated ${who}`
    case "user.reactivate":
      return `Reactivated ${who}`
    case "user.delete": {
      const moved = Number(text(d, "leads_moved") ?? 0)
      return `Deleted ${who}${moved ? `, ${moved} ${moved === 1 ? "lead" : "leads"} to ${text(d, "leads_to")}` : ""}`
    }
    case "user.password_reset":
      return "Reset a password"
    case "lead.create":
      return `Created lead ${who}`
    case "lead.update":
      return `Updated a lead${text(d, "source") && text(d, "source") !== "edit" ? ` (${text(d, "source")})` : ""}`
    case "lead.delete":
      return `Deleted lead ${who}`
    case "call.log":
      return `Logged a call: ${(text(d, "outcome") ?? "").replace(/_/g, " ")}`
    case "call.zoom":
      return text(d, "source") === "zoom_webhook" ? "Zoom logged a call made outside the CRM" : "Made a call with Zoom Phone"
    case "import.start":
      return `Started importing ${text(d, "file")}`
    case "import.complete":
      return `Imported ${text(d, "rows_added") ?? 0} leads from ${text(d, "file")}`
    case "import.undo":
      return `Undid the import of ${text(d, "file")}`
    case "vendor.create":
      return `Added vendor ${who}`
    case "vendor.update":
      return `Updated vendor ${who}`
    case "vendor.delete":
      return `Deleted vendor ${who}`
    case "sheet.connect":
      return `Connected the sheet ${text(d, "sheet")} › ${text(d, "tab")} as ${who}`
    case "sheet.update": {
      const enabled = d && typeof d === "object" && !Array.isArray(d) ? d.enabled : null
      const [was, now] = Array.isArray(enabled) ? enabled : [null, null]
      if (typeof now === "boolean" && was !== now) return `${now ? "Turned on" : "Paused"} auto-sync for ${who}`
      return `Changed the sheet sync ${who}`
    }
    case "sheet.disconnect":
      return `Disconnected the sheet ${text(d, "sheet")} › ${text(d, "tab")} (${who})`
    case "leads.export":
      return `Exported ${text(d, "rows") ?? ""} leads`
    default:
      return e.action
  }
}

async function load(kind: Kind, page: number) {
  const supabase = await createClient()
  let q = supabase
    .from("audit_log")
    .select("id, action, entity, entity_id, details, created_at, user:profiles!audit_log_user_id_fkey(full_name:display_name, avatar_path)", { count: "exact" })
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range((page - 1) * PAGE, page * PAGE - 1)
  if (kind === "leads.export") q = q.eq("action", kind)
  else if (kind !== "all") q = q.like("action", `${kind}.%`)
  const { data, error, count } = await q
  return { entries: (data ?? []) as unknown as Entry[], error, total: count ?? 0, now: new Date() }
}

export default async function ActivityPage({ searchParams }: PageProps<"/settings/activity">) {
  await requireArea("activity")
  const params = await searchParams
  const kind = (KINDS.find((k) => k.key === params.type)?.key ?? "all") as Kind
  const page = Math.max(1, Math.min(1000, Number(params.page) || 1))
  const { entries, error, total, now } = await load(kind, page)
  if (error) return <ErrorCard what="the activity log" />

  const pages = Math.max(1, Math.ceil(total / PAGE))
  const href = (patch: { type?: Kind; page?: number }) => {
    const p = new URLSearchParams()
    const t = patch.type ?? kind
    const n = patch.page ?? 1
    if (t !== "all") p.set("type", t)
    if (n > 1) p.set("page", String(n))
    return `/settings/activity${p.size ? `?${p}` : ""}`
  }
  const who = (e: Entry) => e.user?.full_name ?? "System"

  return (
    <Card>
      <CardHeader divided className="flex-col items-stretch gap-3">
        <div>
          <CardTitle>Activity</CardTitle>
          <CardDescription className="mt-1">Everything people did in the CRM, newest first. Removed users show as &ldquo;(removed)&rdquo;.</CardDescription>
        </div>
        <nav aria-label="Filter activity" className="flex flex-wrap gap-1.5">
          {KINDS.map((k) => (
            <Button key={k.key} asChild size="sm" variant={k.key === kind ? "soft" : "ghost"} tone={k.key === kind ? "primary" : "neutral"}>
              <Link href={href({ type: k.key })} aria-current={k.key === kind ? "page" : undefined}>
                {k.label}
              </Link>
            </Button>
          ))}
        </nav>
      </CardHeader>
      <CardContent className="px-0">
        {entries.length === 0 ? (
          <EmptyState icon={<HistoryIcon />} title="Nothing here yet" description="Actions show up here as people use the CRM." />
        ) : (
          <>
            <div className="hidden md:block">
              <Table data-testid="activity-table">
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-44">When</TableHead>
                    <TableHead className="w-56">Who</TableHead>
                    <TableHead>What</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {entries.map((e) => (
                    <TableRow key={e.id} data-action={e.action} data-entity-id={e.entity_id ?? undefined}>
                      <TableCell className="whitespace-nowrap text-muted-foreground tabular">
                        {formatDay(e.created_at, now)}, {formatClock(e.created_at)} ET
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <InitialsAvatar name={who(e)} src={profileImageUrl(e.user?.avatar_path)} size="sm" />
                          <span className="truncate">{who(e)}</span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Badge tone={category(e.action).tone} className="w-16 shrink-0 justify-center">
                            {category(e.action).label}
                          </Badge>
                          <span className="truncate">{describe(e)}</span>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <ul className="flex flex-col divide-y md:hidden">
              {entries.map((e) => (
                <li key={e.id} className="flex items-start gap-3 px-4 py-3" data-action={e.action}>
                  <InitialsAvatar name={who(e)} src={profileImageUrl(e.user?.avatar_path)} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-foreground">{describe(e)}</p>
                    <p className="text-xs text-muted-foreground">
                      {who(e)} · {formatDay(e.created_at, now)}, {formatClock(e.created_at)} ET
                    </p>
                  </div>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t px-5 py-3 text-sm text-muted-foreground sm:px-7.5">
              <span className="tabular">{total} entries</span>
              <div className="flex items-center gap-2">
                <Button asChild variant="ghost" size="sm" className={cn(page <= 1 && "pointer-events-none opacity-50")}>
                  <Link href={href({ page: page - 1 })} aria-disabled={page <= 1}>
                    Previous
                  </Link>
                </Button>
                <span className="tabular">
                  Page {page} of {pages}
                </span>
                <Button asChild variant="ghost" size="sm" className={cn(page >= pages && "pointer-events-none opacity-50")}>
                  <Link href={href({ page: page + 1 })} aria-disabled={page >= pages}>
                    Next
                  </Link>
                </Button>
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  )
}
