"use client"

import * as React from "react"
import { usePathname, useRouter } from "next/navigation"
import {
  ArrowDownIcon,
  ArrowUpIcon,
  BanIcon,
  DownloadIcon,
  InboxIcon,
  LoaderCircleIcon,
  SearchIcon,
  SearchXIcon,
  ShuffleIcon,
  Trash2Icon,
  UserPlusIcon,
  XIcon,
} from "lucide-react"
import { toast } from "sonner"

import { useOpenLead } from "@/components/leads/lead-drawer"
import { EmptyState } from "@/components/patterns/empty-state"
import { InitialsAvatar, Person } from "@/components/patterns/initials-avatar"
import { LinkedInIcon, LinkedInLink } from "@/components/patterns/linkedin"
import { StageBadge, StageDot } from "@/components/patterns/stage-badge"
import { useUser } from "@/components/shell/user-context"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardHeader } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { CallButton } from "@/components/zoom/call-button"
import { assignLeads, autoAssign, changeStage, deleteLeads } from "@/app/(app)/leads/actions"
import type { LeadRow } from "@/lib/database.types"
import { formatDay, followUpLabel } from "@/lib/format"
import { filtersToParams, PAGE_SIZE, type LeadFilters } from "@/lib/lead-filters"
import type { Caller } from "@/lib/lead-detail"
import { formatPhone } from "@/lib/phone"
import { allowed, ROLE_LABEL } from "@/lib/roles"
import { STAGE_META, STAGES, stageLabel, type StageKey } from "@/lib/stages"
import { cn } from "@/lib/utils"

export type LeadListRow = Pick<
  LeadRow,
  | "id"
  | "full_name"
  | "phone_e164"
  | "email"
  | "linkedin_url"
  | "university"
  | "visa_status"
  | "market"
  | "timezone"
  | "stage"
  | "owner_id"
  | "vendor_id"
  | "batch_id"
  | "attempts"
  | "next_follow_up_at"
  | "last_called_at"
  | "dnc"
  | "created_at"
> & { owner: { full_name: string; avatar_path: string | null } | null; vendor: { name: string } | null }

type LeadsTableProps = {
  rows: LeadListRow[]
  total: number
  filters: LeadFilters
  vendors: { id: string; name: string }[]
  callers: Caller[]
  unassignedCount: number
  batchLabel: string | null
}

export function LeadsTable({ rows, total, filters, vendors, callers, unassignedCount, batchLabel }: LeadsTableProps) {
  const user = useUser()
  const router = useRouter()
  const pathname = usePathname()
  const openLead = useOpenLead()
  const [navigating, startNav] = React.useTransition()
  const [selected, setSelected] = React.useState<Set<string>>(new Set())
  const [now] = React.useState(() => new Date())

  const canAssign = allowed(user.role, "assign")
  const canEdit = allowed(user.role, "editLeads")
  const canDelete = allowed(user.role, "deleteLeads")
  const canExport = allowed(user.role, "export")
  const selectable = canEdit || canAssign || canDelete

  // Selection belongs to the rows on screen.
  const [lastRows, setLastRows] = React.useState(rows)
  if (lastRows !== rows) {
    setLastRows(rows)
    setSelected((s) => new Set([...s].filter((id) => rows.some((r) => r.id === id))))
  }

  const go = (patch: Partial<LeadFilters>) => {
    const next = filtersToParams({ ...filters, page: 1, ...patch })
    startNav(() => router.push(`${pathname}${next.size ? `?${next}` : ""}`, { scroll: false }))
  }

  const [q, setQ] = React.useState(filters.q ?? "")
  const [lastQ, setLastQ] = React.useState(filters.q)
  if (lastQ !== filters.q) {
    setLastQ(filters.q)
    setQ(filters.q ?? "")
  }
  React.useEffect(() => {
    if ((filters.q ?? "") === q.trim()) return
    const t = window.setTimeout(() => go({ q: q.trim() || null }), 350)
    return () => window.clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q])

  const anyFilter = !!(filters.q || filters.stage || filters.owner || filters.vendor || filters.batch || filters.market || filters.dnc || filters.linkedin)
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const first = total === 0 ? 0 : (filters.page - 1) * PAGE_SIZE + 1
  const last = Math.min(total, filters.page * PAGE_SIZE)
  const allOnPage = rows.length > 0 && rows.every((r) => selected.has(r.id))
  const someOnPage = rows.some((r) => selected.has(r.id))
  const toggle = (id: string, on: boolean) =>
    setSelected((s) => {
      const next = new Set(s)
      if (on) next.add(id)
      else next.delete(id)
      return next
    })

  const exportHref = `/api/export?${filtersToParams({ ...filters, page: 1 })}`

  return (
    <div className="flex flex-col gap-4">
      {canAssign && unassignedCount > 0 && filters.owner !== "none" && (
        <Alert tone="warning" className="flex flex-wrap items-center gap-3">
          <InboxIcon className="size-5" />
          <AlertDescription className="flex-1">
            <strong className="font-medium">{unassignedCount}</strong> {unassignedCount === 1 ? "lead is" : "leads are"} waiting in the
            Unassigned pool.
          </AlertDescription>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" tone="warning" onClick={() => go({ owner: "none" })}>
              Show them
            </Button>
            <AutoAssignButton label={`Auto-assign all ${unassignedCount}`} count={unassignedCount} onDone={() => setSelected(new Set())} />
          </div>
        </Alert>
      )}

      <Card className="overflow-hidden" aria-busy={navigating || undefined}>
        <CardHeader divided className="flex-col items-stretch gap-3 lg:flex-row lg:items-center">
          <InputGroup className="h-9 w-full lg:w-72">
            <InputGroupAddon>{navigating ? <LoaderCircleIcon className="animate-spin" /> : <SearchIcon />}</InputGroupAddon>
            <InputGroupInput
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search name, phone, email, university"
              aria-label="Search leads"
            />
          </InputGroup>
          <div className="flex flex-1 flex-wrap items-center gap-2">
            <FilterSelect
              label="Stage"
              value={filters.stage}
              onChange={(v) => go({ stage: v as StageKey | null })}
              options={STAGES.map((s) => ({ value: s, label: <StageDot stage={s} /> }))}
              allLabel="All stages"
            />
            {canAssign && (
              <FilterSelect
                label="Advisor"
                value={filters.owner}
                onChange={(v) => go({ owner: v })}
                options={[{ value: "none", label: "Unassigned" }, ...callers.map((c) => ({ value: c.id, label: c.full_name }))]}
                allLabel="All advisors"
              />
            )}
            <FilterSelect
              label="Vendor"
              value={filters.vendor}
              onChange={(v) => go({ vendor: v })}
              options={vendors.map((v) => ({ value: v.id, label: v.name }))}
              allLabel="All vendors"
            />
            <FilterSelect
              label="Market"
              value={filters.market}
              onChange={(v) => go({ market: v as "USA" | "Canada" | null })}
              options={[
                { value: "USA", label: "USA" },
                { value: "Canada", label: "Canada" },
              ]}
              allLabel="All markets"
              className="w-32"
            />
            <FilterSelect
              label="LinkedIn"
              value={filters.linkedin}
              onChange={(v) => go({ linkedin: v as "yes" | "no" | null })}
              options={[
                {
                  value: "yes",
                  label: (
                    <span className="flex items-center gap-2">
                      <LinkedInIcon className="text-[#0a66c2] dark:text-[#70b5f9]" /> Has LinkedIn
                    </span>
                  ),
                },
                { value: "no", label: "No LinkedIn" },
              ]}
              allLabel="Any LinkedIn"
              className="w-40"
            />
            {anyFilter && (
              <Button variant="ghost" size="sm" onClick={() => go({ q: null, stage: null, owner: null, vendor: null, batch: null, market: null, dnc: false, linkedin: null })}>
                <XIcon /> Clear
              </Button>
            )}
          </div>
          {canExport && (
            <Button asChild variant="outline" tone="primary" size="sm">
              <a href={exportHref} download data-testid="export-csv">
                <DownloadIcon /> Export CSV
              </a>
            </Button>
          )}
        </CardHeader>

        {batchLabel && (
          <div className="flex items-center gap-2 border-b px-5 py-2 text-sm sm:px-7.5">
            <span className="text-muted-foreground">Import list:</span>
            <Badge shape="chip" tone="secondary">
              {batchLabel}
            </Badge>
            <Button variant="ghost" size="icon-xs" aria-label="Remove list filter" onClick={() => go({ batch: null })}>
              <XIcon />
            </Button>
          </div>
        )}

        {selectable && selected.size > 0 && (
          <BulkBar
            ids={[...selected]}
            callers={callers}
            canAssign={canAssign}
            canEdit={canEdit}
            canDelete={canDelete}
            onClear={() => setSelected(new Set())}
          />
        )}

        {rows.length === 0 ? (
          anyFilter ? (
            <EmptyState
              icon={<SearchXIcon />}
              title="No leads match these filters"
              description="Try another name or number, or clear the filters."
              action={
                <Button variant="soft" onClick={() => go({ q: null, stage: null, owner: null, vendor: null, batch: null, market: null, dnc: false, linkedin: null })}>
                  Clear filters
                </Button>
              }
            />
          ) : (
            <EmptyState
              icon={<InboxIcon />}
              title={user.role === "career_advisor" ? "No leads assigned to you yet" : "No leads yet"}
              description={
                user.role === "career_advisor"
                  ? "Your Sales manager assigns leads to you. They appear here and in Today's calls."
                  : "Import a vendor list to get started."
              }
              action={
                user.role !== "career_advisor" ? (
                  <Button asChild>
                    <a href="/import">Import leads</a>
                  </Button>
                ) : undefined
              }
            />
          )
        ) : (
          <>
            <div className="hidden md:block">
              <Table data-testid="leads-table">
                <TableHeader>
                  <TableRow>
                    {selectable && (
                      <TableHead className="w-12">
                        <Checkbox
                          aria-label="Select all on this page"
                          checked={allOnPage ? true : someOnPage ? "indeterminate" : false}
                          onCheckedChange={(v) => setSelected(v === true ? new Set(rows.map((r) => r.id)) : new Set())}
                        />
                      </TableHead>
                    )}
                    <SortHead label="Lead" sort="name" filters={filters} go={go} />
                    <TableHead>Phone</TableHead>
                    <TableHead className="w-16 text-center">LinkedIn</TableHead>
                    <TableHead>Stage</TableHead>
                    <TableHead>Advisor</TableHead>
                    <SortHead label="Next follow-up" sort="follow_up" filters={filters} go={go} />
                    <TableHead>Vendor</TableHead>
                    <SortHead label="Added" sort="created" filters={filters} go={go} />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((lead) => (
                    <TableRow
                      key={lead.id}
                      data-lead-id={lead.id}
                      data-state={selected.has(lead.id) ? "selected" : undefined}
                      className="cursor-pointer"
                      onClick={(e) => {
                        if ((e.target as HTMLElement).closest("button, a, [role=checkbox]")) return
                        openLead(lead.id)
                      }}
                    >
                      {selectable && (
                        <TableCell>
                          <Checkbox
                            aria-label={`Select ${lead.full_name}`}
                            checked={selected.has(lead.id)}
                            onCheckedChange={(v) => toggle(lead.id, v === true)}
                          />
                        </TableCell>
                      )}
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <InitialsAvatar name={lead.full_name} />
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => openLead(lead.id)}
                              className="block max-w-56 truncate rounded-sm text-left font-medium text-foreground outline-none hover:text-primary-fg hover:underline focus-visible:ring-2 focus-visible:ring-ring/40"
                            >
                              {lead.full_name}
                            </button>
                            <p className="max-w-56 truncate text-xs text-muted-foreground">{lead.university ?? lead.email ?? ""}</p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="whitespace-nowrap tabular">
                        <div className="flex items-center gap-2">
                          {formatPhone(lead.phone_e164) || "—"}
                          <CallButton lead={lead} className="size-7" />
                        </div>
                      </TableCell>
                      <TableCell className="text-center">
                        <LinkedInLink url={lead.linkedin_url} name={lead.full_name} />
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1.5">
                          <StageBadge stage={lead.stage} dot />
                          {lead.dnc && <BanIcon className="size-4 text-destructive-fg" aria-label="Do not call" />}
                        </div>
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        {lead.owner ? <Person name={lead.owner.full_name} avatarPath={lead.owner.avatar_path} /> : <span className="text-muted-foreground">Unassigned</span>}
                      </TableCell>
                      <TableCell>
                        <FollowUp lead={lead} now={now} />
                      </TableCell>
                      <TableCell className="max-w-40 truncate">{lead.vendor?.name ?? "—"}</TableCell>
                      <TableCell className="whitespace-nowrap text-muted-foreground">{formatDay(lead.created_at, now)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <ul className="divide-y md:hidden">
              {rows.map((lead) => (
                <li key={lead.id} className={cn("flex items-start gap-3 px-5 py-4", selected.has(lead.id) && "bg-accent")}>
                  {selectable && (
                    <Checkbox
                      className="mt-3"
                      aria-label={`Select ${lead.full_name}`}
                      checked={selected.has(lead.id)}
                      onCheckedChange={(v) => toggle(lead.id, v === true)}
                    />
                  )}
                  <InitialsAvatar name={lead.full_name} />
                  <button type="button" onClick={() => openLead(lead.id)} className="min-w-0 flex-1 text-left">
                    <p className="truncate font-medium text-foreground">{lead.full_name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {formatPhone(lead.phone_e164) || lead.email} · {lead.owner?.full_name ?? "Unassigned"}
                    </p>
                    <span className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                      <StageBadge stage={lead.stage} />
                      <FollowUp lead={lead} now={now} />
                    </span>
                  </button>
                  <LinkedInLink url={lead.linkedin_url} name={lead.full_name} className="mt-1.5 shrink-0" />
                  <CallButton lead={lead} className="mt-0.5 shrink-0" />
                </li>
              ))}
            </ul>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t px-5 py-3 text-sm text-muted-foreground sm:px-7.5">
              <span className="tabular" data-testid="leads-count">
                {first}–{last} of {total}
              </span>
              <div className="flex items-center gap-2">
                <Button variant="ghost" size="sm" disabled={filters.page <= 1 || navigating} onClick={() => go({ page: filters.page - 1 })}>
                  Previous
                </Button>
                <span className="tabular">
                  Page {filters.page} of {pages}
                </span>
                <Button variant="ghost" size="sm" disabled={filters.page >= pages || navigating} onClick={() => go({ page: filters.page + 1 })}>
                  Next
                </Button>
              </div>
            </div>
          </>
        )}
      </Card>
    </div>
  )
}

function FollowUp({ lead, now }: { lead: LeadListRow; now: Date }) {
  if (!lead.next_follow_up_at) return <span className="text-muted-foreground">—</span>
  const overdue = new Date(lead.next_follow_up_at) < now
  return (
    <span className={cn("whitespace-nowrap", overdue ? "text-destructive-fg" : "text-foreground")}>
      {followUpLabel(lead.next_follow_up_at, now, lead.timezone ?? undefined)}
    </span>
  )
}

function SortHead({
  label,
  sort,
  filters,
  go,
}: {
  label: string
  sort: LeadFilters["sort"]
  filters: LeadFilters
  go: (patch: Partial<LeadFilters>) => void
}) {
  const active = filters.sort === sort
  const nextDir = active && filters.dir === "desc" ? "asc" : "desc"
  return (
    <TableHead aria-sort={active ? (filters.dir === "asc" ? "ascending" : "descending") : undefined}>
      <button
        type="button"
        onClick={() => go({ sort, dir: sort === "name" && !active ? "asc" : nextDir })}
        className="inline-flex items-center gap-1 rounded-sm outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/40"
      >
        {label}
        {active && (filters.dir === "asc" ? <ArrowUpIcon className="size-3.5" /> : <ArrowDownIcon className="size-3.5" />)}
      </button>
    </TableHead>
  )
}

function FilterSelect({
  label,
  value,
  onChange,
  options,
  allLabel,
  className,
}: {
  label: string
  value: string | null
  onChange: (value: string | null) => void
  options: { value: string; label: React.ReactNode }[]
  allLabel: string
  className?: string
}) {
  return (
    <Select value={value ?? "all"} onValueChange={(v) => onChange(v === "all" ? null : v)}>
      <SelectTrigger size="sm" className={cn("w-40", className)} aria-label={`Filter by ${label.toLowerCase()}`}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">{allLabel}</SelectItem>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

function BulkBar({
  ids,
  callers,
  canAssign,
  canEdit,
  canDelete,
  onClear,
}: {
  ids: string[]
  callers: Caller[]
  canAssign: boolean
  canEdit: boolean
  canDelete: boolean
  onClear: () => void
}) {
  const [pending, startTransition] = React.useTransition()
  const [confirmDelete, setConfirmDelete] = React.useState(false)
  const n = ids.length
  const leads = (count: number) => `${count} ${count === 1 ? "lead" : "leads"}`

  const run = <T,>(fn: () => Promise<{ ok: true; data: T } | { ok: false; error: string }>, message: (data: T) => string) =>
    startTransition(async () => {
      const res = await fn()
      if (!res.ok) return void toast.error("Couldn't update the leads", { description: res.error })
      toast.success(message(res.data))
      onClear()
    })

  return (
    <div className="flex flex-wrap items-center gap-2 border-b bg-primary-soft px-5 py-2.5 sm:px-7.5" data-testid="bulk-bar">
      <span className="mr-1 text-sm font-medium text-primary-fg">{n} selected</span>
      {canAssign && (
        <Select
          value=""
          disabled={pending}
          onValueChange={(v) =>
            run(
              () => assignLeads({ leadIds: ids, ownerId: v === "none" ? null : v }),
              (count) => (v === "none" ? `${leads(count)} moved to Unassigned` : `${leads(count)} assigned to ${callers.find((c) => c.id === v)?.full_name}`),
            )
          }
        >
          <SelectTrigger size="sm" className="w-44 bg-card" aria-label="Assign selected leads">
            <span className="flex items-center gap-2">
              <UserPlusIcon className="size-4" /> Assign to…
            </span>
          </SelectTrigger>
          <SelectContent>
            {callers.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.full_name} <span className="text-muted-foreground">· {ROLE_LABEL[c.role]}</span>
              </SelectItem>
            ))}
            <SelectItem value="none">Unassigned</SelectItem>
          </SelectContent>
        </Select>
      )}
      {canAssign && <AutoAssignButton ids={ids} label="Auto-assign" count={n} onDone={onClear} />}
      {canEdit && (
        <Select
          value=""
          disabled={pending}
          onValueChange={(v) => run(() => changeStage({ leadIds: ids, stage: v as StageKey, source: "bulk" }), (count) => `${leads(count)} moved to ${stageLabel(v as StageKey)}`)}
        >
          <SelectTrigger size="sm" className="w-44 bg-card" aria-label="Change stage of selected leads">
            <span>Change stage…</span>
          </SelectTrigger>
          <SelectContent>
            {STAGES.map((s) => (
              <SelectItem key={s} value={s}>
                <span className="flex items-center gap-2">
                  <span className={cn("size-2 rounded-full", STAGE_META[s].dot)} /> {STAGE_META[s].label}
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
      {canDelete && (
        <>
          <Button size="sm" variant="soft" tone="destructive" disabled={pending} onClick={() => setConfirmDelete(true)}>
            <Trash2Icon /> Delete
          </Button>
          <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
            <DialogContent className="sm:max-w-110">
              <DialogHeader>
                <DialogTitle>Delete {leads(n)}?</DialogTitle>
                <DialogDescription>Their call history is deleted too. Each deletion is recorded in the audit log. This can&apos;t be undone.</DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <DialogClose asChild>
                  <Button variant="soft" tone="neutral">
                    Cancel
                  </Button>
                </DialogClose>
                <Button
                  tone="destructive"
                  disabled={pending}
                  onClick={() => {
                    setConfirmDelete(false)
                    run(() => deleteLeads({ leadIds: ids }), (count) => `${leads(count)} deleted`)
                  }}
                >
                  Delete {leads(n)}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </>
      )}
      {pending && <LoaderCircleIcon className="size-4 animate-spin text-primary-fg" aria-label="Saving" />}
      <Button size="icon-sm" variant="ghost" tone="primary" aria-label="Clear selection" className="ml-auto" onClick={onClear}>
        <XIcon />
      </Button>
    </div>
  )
}

/** Splits leads evenly across active career advisors after a confirmation. */
function AutoAssignButton({ ids, label, count, onDone }: { ids?: string[]; label: string; count: number; onDone: () => void }) {
  const [open, setOpen] = React.useState(false)
  const [pending, startTransition] = React.useTransition()
  const confirm = () =>
    startTransition(async () => {
      const res = await autoAssign({ leadIds: ids })
      if (!res.ok) return void toast.error("Couldn't auto-assign", { description: res.error })
      setOpen(false)
      onDone()
      if (res.data.length === 0) return void toast.warning("Nothing assigned", { description: "There are no active career advisors, or no open leads to assign." })
      toast.success(`Assigned ${res.data.reduce((s, r) => s + r.assigned, 0)} leads`, {
        description: res.data.map((r) => `${r.full_name}: ${r.assigned}`).join(" · "),
      })
    })
  return (
    <>
      <Button size="sm" variant={ids ? "outline" : "solid"} tone={ids ? "primary" : "warning"} className={cn(ids && "bg-card")} onClick={() => setOpen(true)}>
        <ShuffleIcon /> {label}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-110">
          <DialogHeader>
            <DialogTitle>Auto-assign {count} {count === 1 ? "lead" : "leads"}?</DialogTitle>
            <DialogDescription>
              Unassigned leads are split evenly across all active career advisors, starting with whoever has the fewest open leads. Leads that
              already have an advisor keep them, and closed leads (Enrolled, Not interested, Bad data) are skipped.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="soft" tone="neutral">
                Cancel
              </Button>
            </DialogClose>
            <Button onClick={confirm} disabled={pending}>
              {pending && <LoaderCircleIcon className="animate-spin" />} Auto-assign
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
