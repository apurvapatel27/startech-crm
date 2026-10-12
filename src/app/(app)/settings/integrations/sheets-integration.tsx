"use client"

import * as React from "react"
import {
  ExternalLinkIcon,
  FileSpreadsheetIcon,
  HistoryIcon,
  KeyRoundIcon,
  Loader2Icon,
  MoreHorizontalIcon,
  PencilIcon,
  PlusIcon,
  RefreshCwIcon,
  Trash2Icon,
} from "lucide-react"
import { toast } from "sonner"

import { MappingFields, MappingPreview } from "@/components/import/column-mapping"
import { CopyButton } from "@/components/patterns/copy-button"
import { EmptyState } from "@/components/patterns/empty-state"
import { Field } from "@/components/patterns/field"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogBody, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import type { Json } from "@/lib/database.types"
import { formatClock, formatDay } from "@/lib/format"
import { hasContact, hasName, type Mapping } from "@/lib/import-fields"
import { nameColumnProblems } from "@/lib/import-row"
import { cn } from "@/lib/utils"
import { createVendor } from "../vendors/actions"
import {
  connectSheet,
  inspectSheet,
  previewTab,
  removeSheetSync,
  setSheetSyncEnabled,
  syncNow,
  updateSheetSync,
  type SheetInfo,
  type TabPreview,
} from "./actions"

export type SyncItem = {
  id: string
  spreadsheet_id: string
  spreadsheet_title: string
  sheet_id: number
  sheet_title: string
  mapping: Json
  vendor_id: string | null
  list_name: string
  enabled: boolean
  running_since: string | null
  last_synced_at: string | null
  last_status: "ok" | "partial" | "failed" | null
  last_error: string | null
  vendor: { name: string } | null
}

export type RunItem = {
  id: string
  sync_id: string
  trigger: "schedule" | "manual" | "setup"
  started_at: string
  finished_at: string | null
  status: "running" | "ok" | "partial" | "failed"
  rows_added: number
  rows_updated: number
  rows_matched: number
  rows_skipped: number
  rows_errors: number
  messages: Json
  error: string | null
  user: { full_name: string } | null
}

type Vendor = { id: string; name: string }
type Message = { line: number; kind: "skipped" | "error"; message: string }

const NEW_VENDOR = "__new__"

const STATUS: Record<RunItem["status"] | "never", { label: string; tone: "success" | "warning" | "destructive" | "info" | "neutral" }> = {
  ok: { label: "Synced", tone: "success" },
  partial: { label: "Synced with errors", tone: "warning" },
  failed: { label: "Failed", tone: "destructive" },
  running: { label: "Syncing…", tone: "info" },
  never: { label: "Not synced yet", tone: "neutral" },
}
const TRIGGER: Record<RunItem["trigger"], string> = { schedule: "Every 10 min", manual: "Sync now", setup: "First sync" }

const sheetUrl = (s: Pick<SyncItem, "spreadsheet_id" | "sheet_id">) => `https://docs.google.com/spreadsheets/d/${s.spreadsheet_id}/edit#gid=${s.sheet_id}`
const when = (iso: string, now: Date) => `${formatDay(iso, now)}, ${formatClock(iso)} ET`

/** Every field, with "" for those left as "Don't sync" (the server drops them). */
function toSaved(headers: string[], mapping: Mapping) {
  const saved: Record<string, string> = {}
  for (const [key, col] of Object.entries(mapping)) saved[key] = col !== null && headers[col] !== undefined ? headers[col] : ""
  return saved
}

/** A save that failed: the message, and the id of the control it's about when the server named one. */
type Problem = { error: string; field?: string }

function summary(r: { added: number; updated: number; matched: number; skipped: number; errors: number }) {
  const parts = [`${r.added} added`, `${r.updated} updated`]
  if (r.matched) parts.push(`${r.matched} matched`)
  parts.push(`${r.skipped} skipped`)
  if (r.errors) parts.push(`${r.errors} ${r.errors === 1 ? "error" : "errors"}`)
  return parts.join(", ")
}

export function SheetsIntegration({ email, syncs, runs, vendors, now: nowIso }: { email: string | null; syncs: SyncItem[]; runs: RunItem[]; vendors: Vendor[]; now: string }) {
  const now = new Date(nowIso)
  const [connecting, setConnecting] = React.useState(false)
  const [editing, setEditing] = React.useState<SyncItem | null>(null)
  const [removing, setRemoving] = React.useState<SyncItem | null>(null)
  const [log, setLog] = React.useState<RunItem | null>(null)
  const names = new Map(syncs.map((s) => [s.id, s.list_name]))

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader divided className="flex-row flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-success-soft text-success-fg">
              <FileSpreadsheetIcon className="size-5" />
            </span>
            <div className="min-w-0">
              <CardTitle>Google Sheets</CardTitle>
              <CardDescription className="mt-1 max-w-2xl">
                Keep a sheet and the CRM in step every 10 minutes. New rows become leads and contact edits in the sheet update the lead. The CRM writes Stage, Last
                outcome, Owner and Next follow-up back to the sheet.
              </CardDescription>
            </div>
          </div>
          <Button onClick={() => setConnecting(true)} disabled={!email} data-testid="connect-sheet">
            <PlusIcon /> Connect a sheet
          </Button>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          {email ? (
            <div className="flex flex-col gap-2 rounded-lg border bg-muted/40 p-4" data-testid="service-account">
              <p className="text-sm font-medium text-foreground">Share your sheet with this email as Editor</p>
              <div className="flex min-w-0 items-center gap-2">
                <code className="min-w-0 truncate rounded-md bg-card px-2 py-1 font-mono text-sm text-foreground" data-testid="service-account-email">
                  {email}
                </code>
                <CopyButton value={email} label="email" />
              </div>
              <p className="text-xs text-muted-foreground">In Google Sheets: Share → paste this email → Editor → Send. The CRM needs Editor to write its columns.</p>
            </div>
          ) : (
            <Alert tone="warning" data-testid="sheets-not-set-up">
              <KeyRoundIcon />
              <AlertTitle>Google Sheets isn&apos;t set up yet</AlertTitle>
              <AlertDescription>
                The CRM needs a Google Cloud service account key (free). Once it&apos;s added as GOOGLE_SERVICE_ACCOUNT_KEY, this page shows the email to share your sheets
                with.
              </AlertDescription>
            </Alert>
          )}

          {syncs.length === 0 ? (
            <EmptyState icon={<FileSpreadsheetIcon />} title="No sheets connected" description="Connect a sheet to bring its rows in as leads and keep their status in the sheet." />
          ) : (
            <ul className="flex flex-col gap-3" data-testid="sheet-syncs">
              {syncs.map((s) => (
                <SyncRow key={s.id} sync={s} now={now} canRun={!!email} onEdit={() => setEditing(s)} onRemove={() => setRemoving(s)} />
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Sync log</CardTitle>
            <CardDescription className="mt-1">The last 50 runs across all sheets. Open a run to see the rows it skipped.</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="px-0">
          {runs.length === 0 ? (
            <EmptyState icon={<HistoryIcon />} title="No runs yet" description="Runs show here after the first sync." />
          ) : (
            <RunsTable runs={runs} names={names} now={now} onOpen={setLog} />
          )}
        </CardContent>
      </Card>

      {connecting && email && <ConnectDialog email={email} vendors={vendors} onClose={() => setConnecting(false)} />}
      {editing && <EditDialog sync={editing} vendors={vendors} onClose={() => setEditing(null)} />}
      {removing && <RemoveDialog sync={removing} onClose={() => setRemoving(null)} />}
      {log && <RunDialog run={log} name={names.get(log.sync_id) ?? "Sheet"} now={now} onClose={() => setLog(null)} />}
    </div>
  )
}

function SyncRow({ sync, now, canRun, onEdit, onRemove }: { sync: SyncItem; now: Date; canRun: boolean; onEdit: () => void; onRemove: () => void }) {
  const [running, startRun] = React.useTransition()
  const [toggling, startToggle] = React.useTransition()
  const status = running || sync.running_since ? STATUS.running : STATUS[sync.last_status ?? "never"]

  const runNow = () =>
    startRun(async () => {
      const res = await syncNow({ id: sync.id })
      if (!res.ok) return void toast.error("Couldn't sync", { description: res.error })
      const r = res.data
      if (r.status === "busy") toast.info("A sync is already running for this sheet.")
      else if (r.status === "failed") toast.error("Sync failed", { description: r.error })
      else toast.success(`Synced ${sync.list_name}`, { description: summary(r) })
    })

  return (
    <li className="flex flex-col gap-3 rounded-lg border p-4 sm:flex-row sm:items-center sm:justify-between" data-testid="sheet-sync" data-sync-id={sync.id}>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="truncate font-medium text-foreground">{sync.list_name}</p>
          <Badge tone={status.tone} data-testid="sync-status">
            {status.label}
          </Badge>
          {!sync.enabled && <Badge tone="neutral">Paused</Badge>}
        </div>
        <p className="mt-0.5 truncate text-sm text-muted-foreground">
          {sync.spreadsheet_title || "Google Sheet"} › {sync.sheet_title}
          {sync.vendor ? ` · ${sync.vendor.name}` : ""}
        </p>
        <p className="mt-0.5 text-xs text-muted-foreground">{sync.last_synced_at ? `Last sync ${when(sync.last_synced_at, now)}` : "Waiting for the first sync"}</p>
        {sync.last_status === "failed" && sync.last_error && <p className="mt-1 text-sm text-destructive-fg">{sync.last_error}</p>}
      </div>
      <div className="flex items-center gap-3">
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          <Switch
            checked={sync.enabled}
            disabled={toggling}
            aria-label="Sync every 10 minutes"
            onCheckedChange={(enabled) =>
              startToggle(async () => {
                const res = await setSheetSyncEnabled({ id: sync.id, enabled })
                if (!res.ok) toast.error("Couldn't change it", { description: res.error })
              })
            }
          />
          <span className="max-sm:sr-only">Auto</span>
        </label>
        <Button variant="soft" size="sm" onClick={runNow} disabled={running || !canRun} data-testid="sync-now">
          {running ? <Loader2Icon className="animate-spin" /> : <RefreshCwIcon />} Sync now
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" tone="neutral" size="icon-sm" aria-label={`More for ${sync.list_name}`}>
              <MoreHorizontalIcon />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem asChild>
              <a href={sheetUrl(sync)} target="_blank" rel="noreferrer">
                <ExternalLinkIcon /> Open the sheet
              </a>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={onEdit} disabled={!canRun}>
              <PencilIcon /> Edit columns and list
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={onRemove}>
              <Trash2Icon /> Disconnect
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </li>
  )
}

function RunsTable({ runs, names, now, onOpen }: { runs: RunItem[]; names: Map<string, string>; now: Date; onOpen: (r: RunItem) => void }) {
  return (
    <>
      <div className="hidden md:block">
        <Table data-testid="sync-log">
          <TableHeader>
            <TableRow>
              <TableHead>Time</TableHead>
              <TableHead>Sheet</TableHead>
              <TableHead className="text-right">Added</TableHead>
              <TableHead className="text-right">Updated</TableHead>
              <TableHead className="text-right">Skipped</TableHead>
              <TableHead className="text-right">Errors</TableHead>
              <TableHead>Result</TableHead>
              <TableHead className="w-24">
                <span className="sr-only">Details</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {runs.map((r) => (
              <TableRow key={r.id} data-run-id={r.id} data-sync-id={r.sync_id}>
                <TableCell className="whitespace-nowrap tabular">
                  {when(r.started_at, now)}
                  <span className="block text-xs text-muted-foreground">{r.trigger === "manual" && r.user ? `Sync now by ${r.user.full_name}` : TRIGGER[r.trigger]}</span>
                </TableCell>
                <TableCell className="max-w-48 truncate">{names.get(r.sync_id) ?? "Removed sheet"}</TableCell>
                <TableCell className="text-right tabular" data-col="added">
                  {r.rows_added}
                </TableCell>
                <TableCell className="text-right tabular" data-col="updated">
                  {r.rows_updated}
                </TableCell>
                <TableCell className="text-right tabular" data-col="skipped">
                  {r.rows_skipped}
                </TableCell>
                <TableCell className={cn("text-right tabular", r.rows_errors > 0 && "font-medium text-destructive-fg")} data-col="errors">
                  {r.rows_errors}
                </TableCell>
                <TableCell>
                  <Badge tone={STATUS[r.status].tone}>{STATUS[r.status].label}</Badge>
                </TableCell>
                <TableCell>
                  <Button variant="ghost" size="sm" onClick={() => onOpen(r)} data-testid="run-open">
                    Details
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <ul className="flex flex-col divide-y md:hidden">
        {runs.map((r) => (
          <li key={r.id}>
            <button type="button" onClick={() => onOpen(r)} data-testid="run-open" className="flex w-full items-start justify-between gap-3 px-4 py-3 text-left">
              <span className="min-w-0">
                <span className="block truncate font-medium text-foreground">{names.get(r.sync_id) ?? "Removed sheet"}</span>
                <span className="block text-xs text-muted-foreground">
                  {when(r.started_at, now)} · {summary({ added: r.rows_added, updated: r.rows_updated, matched: r.rows_matched, skipped: r.rows_skipped, errors: r.rows_errors })}
                </span>
              </span>
              <Badge tone={STATUS[r.status].tone} className="shrink-0">
                {STATUS[r.status].label}
              </Badge>
            </button>
          </li>
        ))}
      </ul>
    </>
  )
}

function RunDialog({ run, name, now, onClose }: { run: RunItem; name: string; now: Date; onClose: () => void }) {
  const messages = (Array.isArray(run.messages) ? run.messages : []) as unknown as Message[]
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-140" data-testid="run-details">
        <DialogHeader>
          <DialogTitle>{name}</DialogTitle>
          <DialogDescription>
            {when(run.started_at, now)} · {TRIGGER[run.trigger]}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-4">
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ["Added", run.rows_added],
              ["Matched", run.rows_matched],
              ["Updated", run.rows_updated],
              ["Skipped", run.rows_skipped],
            ].map(([label, n]) => (
              <div key={label} className="rounded-lg border p-3">
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="text-xl font-semibold text-foreground tabular">{n}</dd>
              </div>
            ))}
          </dl>
          {run.rows_matched > 0 && <p className="text-xs text-muted-foreground">Matched rows were already leads in the CRM and are now linked to the sheet.</p>}
          {run.error && (
            <Alert tone="destructive">
              <AlertTitle>The sync stopped</AlertTitle>
              <AlertDescription>{run.error}</AlertDescription>
            </Alert>
          )}
          {messages.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <p className="text-sm font-medium text-foreground">Rows to look at</p>
              <ul className="flex max-h-72 flex-col divide-y overflow-y-auto rounded-lg border text-sm">
                {messages.map((m, i) => (
                  <li key={i} className="flex items-start gap-3 px-3 py-2">
                    <span className="w-14 shrink-0 text-muted-foreground tabular">Row {m.line}</span>
                    <Badge tone={m.kind === "error" ? "destructive" : "neutral"} className="shrink-0">
                      {m.kind === "error" ? "Error" : "Skipped"}
                    </Badge>
                    <span className="min-w-0">{m.message}</span>
                  </li>
                ))}
              </ul>
              {run.rows_skipped + run.rows_errors > messages.length && (
                <p className="text-xs text-muted-foreground">Showing the first {messages.length}. The sheet&apos;s CRM Stage column has the reason on every row.</p>
              )}
            </div>
          )}
        </DialogBody>
        <DialogFooter>
          <DialogClose asChild>
            <Button>Close</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ─── Connect and edit ──────────────────────────────────────────────────────────

function ConnectDialog({ email, vendors, onClose }: { email: string; vendors: Vendor[]; onClose: () => void }) {
  const [url, setUrl] = React.useState("")
  const [sheet, setSheet] = React.useState<SheetInfo | null>(null)
  const [sheetId, setSheetId] = React.useState<number | null>(null)
  const [table, setTable] = React.useState<TabPreview | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [busy, start] = React.useTransition()

  const open = (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    start(async () => {
      const res = await inspectSheet({ url })
      if (!res.ok) return setError(res.error)
      setSheet(res.data)
      const free = res.data.tabs.filter((t) => !res.data.connected.includes(t.sheetId))
      const pick = free.find((t) => t.sheetId === res.data.gid) ?? free[0]
      if (!pick) return setError("Every tab of this sheet is already connected.")
      setSheetId(pick.sheetId)
      await loadTab(res.data.spreadsheetId, pick.sheetId)
    })
  }

  const loadTab = async (spreadsheetId: string, id: number) => {
    setTable(null)
    const res = await previewTab({ spreadsheetId, sheetId: id })
    if (!res.ok) return setError(res.error)
    setError(null)
    setTable(res.data)
  }

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-4xl" data-testid="connect-dialog">
        <DialogHeader>
          <DialogTitle>Connect a Google Sheet</DialogTitle>
          <DialogDescription>First share the sheet with {email} as Editor, then paste its link.</DialogDescription>
        </DialogHeader>
        {!sheet || !table ? (
          <form onSubmit={open} className="flex min-h-0 flex-1 flex-col">
            <DialogBody className="flex flex-col gap-4">
              <Field label="Sheet link" htmlFor="sheet-url" error={error ?? undefined} hint="Copy it from the browser's address bar while the sheet is open.">
                <Input
                  id="sheet-url"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://docs.google.com/spreadsheets/d/…"
                  autoFocus
                  aria-invalid={!!error}
                  aria-describedby="sheet-url-message"
                />
              </Field>
              {sheet && sheetId !== null && !table && !error && (
                <p className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2Icon className="size-4 animate-spin" /> Reading the tab…
                </p>
              )}
            </DialogBody>
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="ghost" tone="neutral" disabled={busy}>
                  Cancel
                </Button>
              </DialogClose>
              <Button type="submit" disabled={busy || !url.trim()} data-testid="open-sheet">
                {busy && <Loader2Icon className="animate-spin" />}
                Open sheet
              </Button>
            </DialogFooter>
          </form>
        ) : (
          <MapForm
            title={sheet.title}
            tabs={sheet.tabs.map((t) => ({ ...t, disabled: sheet.connected.includes(t.sheetId) }))}
            sheetId={sheetId!}
            onTab={(id) => {
              setSheetId(id)
              start(() => loadTab(sheet.spreadsheetId, id))
            }}
            table={table}
            vendors={vendors}
            initial={{ vendorId: "", listName: sheet.title }}
            submitLabel="Connect and sync"
            busyLabel="Connecting and running the first sync…"
            onBack={() => {
              setSheet(null)
              setTable(null)
            }}
            onSubmit={async ({ mapping, vendorId, listName }) => {
              const res = await connectSheet({ spreadsheetId: sheet.spreadsheetId, sheetId: sheetId!, mapping, vendorId, listName })
              if (!res.ok) return { error: res.error, field: res.field }
              const r = res.data.run
              if (r.status === "failed") toast.error("Connected, but the first sync failed", { description: r.error })
              else toast.success(`Connected ${listName}`, { description: summary(r) })
              onClose()
              return null
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function EditDialog({ sync, vendors, onClose }: { sync: SyncItem; vendors: Vendor[]; onClose: () => void }) {
  const [table, setTable] = React.useState<TabPreview | null>(null)
  const [error, setError] = React.useState<string | null>(null)

  React.useEffect(() => {
    let live = true
    previewTab({ spreadsheetId: sync.spreadsheet_id, sheetId: sync.sheet_id, saved: sync.mapping as Record<string, string> }).then((res) => {
      if (!live) return
      if (res.ok) setTable(res.data)
      else setError(res.error)
    })
    return () => {
      live = false
    }
  }, [sync])

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-4xl" data-testid="edit-sync-dialog">
        <DialogHeader>
          <DialogTitle>Edit {sync.list_name}</DialogTitle>
          <DialogDescription>
            {sync.spreadsheet_title} › {sync.sheet_title}
          </DialogDescription>
        </DialogHeader>
        {!table ? (
          <DialogBody>
            {error ? (
              <Alert tone="destructive">
                <AlertTitle>Couldn&apos;t read the sheet</AlertTitle>
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            ) : (
              <p className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
                <Loader2Icon className="size-4 animate-spin" /> Reading the sheet…
              </p>
            )}
          </DialogBody>
        ) : (
          <MapForm
            title={sync.spreadsheet_title}
            table={table}
            vendors={vendors}
            initial={{ vendorId: sync.vendor_id ?? "", listName: sync.list_name }}
            submitLabel="Save"
            busyLabel="Saving…"
            onSubmit={async ({ mapping, vendorId, listName }) => {
              const res = await updateSheetSync({ id: sync.id, mapping, vendorId, listName })
              if (!res.ok) return { error: res.error, field: res.field }
              toast.success("Saved. The next sync uses the new columns.")
              onClose()
              return null
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function MapForm({
  title,
  tabs,
  sheetId,
  onTab,
  table,
  vendors: initialVendors,
  initial,
  submitLabel,
  busyLabel,
  onBack,
  onSubmit,
}: {
  title: string
  tabs?: { sheetId: number; title: string; disabled: boolean }[]
  sheetId?: number
  onTab?: (id: number) => void
  table: TabPreview
  vendors: Vendor[]
  initial: { vendorId: string; listName: string }
  submitLabel: string
  busyLabel: string
  onBack?: () => void
  onSubmit: (v: { mapping: Record<string, string>; vendorId: string | null; listName: string }) => Promise<Problem | null>
}) {
  const [mapping, setMappingState] = React.useState<Mapping>(table.mapping)
  const [vendors, setVendors] = React.useState(initialVendors)
  const [vendorId, setVendorIdState] = React.useState(initial.vendorId)
  const [newVendor, setNewVendor] = React.useState("")
  const [listName, setListNameState] = React.useState(initial.listName)
  const [tried, setTried] = React.useState(false)
  const [error, setError] = React.useState<Problem | null>(null)
  // Changing the form clears the last save's problem.
  const setMapping = (m: Mapping) => {
    setMappingState(m)
    setError(null)
  }
  const setVendorId = (v: string) => {
    setVendorIdState(v)
    setError(null)
  }
  const setListName = (v: string) => {
    setListNameState(v)
    setError(null)
  }
  const fieldError = (id: string) => (error?.field === id ? error.error : undefined)
  const [busy, start] = React.useTransition()
  const [savingVendor, startVendor] = React.useTransition()
  // A missing name or contact column, or a name column that isn't names, blocks saving (the fields show why).
  const mappingOk = hasName(mapping) && hasContact(mapping) && nameColumnProblems(mapping, table.names, table.total).length === 0
  const ready = mappingOk && !!vendorId && vendorId !== NEW_VENDOR && !!listName.trim()

  // A different tab brings its own headers.
  const [shown, setShown] = React.useState(table)
  if (shown !== table) {
    setShown(table)
    setMapping(table.mapping)
  }

  const addVendor = () =>
    startVendor(async () => {
      const res = await createVendor({ name: newVendor })
      if (!res.ok) return void toast.error("Couldn't add the vendor", { description: res.error })
      setVendors((v) => [...v, { id: res.data.id, name: res.data.name }].sort((a, b) => a.name.localeCompare(b.name)))
      setVendorId(res.data.id)
      setNewVendor("")
    })

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (!ready) return
    setError(null)
    start(async () => {
      const problem = await onSubmit({ mapping: toSaved(table.headers, mapping), vendorId, listName: listName.trim() })
      if (!problem) return
      setError(problem)
      // Bring the field to fix into view.
      const el = problem.field ? document.getElementById(problem.field) : null
      el?.scrollIntoView({ block: "center" })
      el?.focus({ preventScroll: true })
    })
  }

  return (
    <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col" noValidate>
      <DialogBody className="flex flex-col gap-6">
        <div className="grid gap-4 sm:grid-cols-3">
          {tabs && sheetId !== undefined && onTab && (
            <Field label="Tab" htmlFor="sheet-tab" hint={`In "${title}"`} error={fieldError("sheet-tab")}>
              <Select value={String(sheetId)} onValueChange={(v) => onTab(Number(v))} disabled={busy}>
                <SelectTrigger id="sheet-tab" className="w-full" aria-invalid={fieldError("sheet-tab") ? true : undefined}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {tabs.map((t) => (
                    <SelectItem key={t.sheetId} value={String(t.sheetId)} disabled={t.disabled}>
                      {t.title}
                      {t.disabled ? " (connected)" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          )}
          <Field
            label="Vendor"
            htmlFor="sync-vendor"
            error={tried && (!vendorId || vendorId === NEW_VENDOR) ? "Pick or add the vendor this sheet comes from." : fieldError("sync-vendor")}
          >
            <Select value={vendorId} onValueChange={(v) => v && setVendorId(v)} disabled={busy}>
              <SelectTrigger
                id="sync-vendor"
                className="w-full"
                aria-describedby="sync-vendor-message"
                aria-invalid={(tried && (!vendorId || vendorId === NEW_VENDOR)) || fieldError("sync-vendor") ? true : undefined}
              >
                <SelectValue placeholder="Pick a vendor" />
              </SelectTrigger>
              <SelectContent>
                {vendors.map((v) => (
                  <SelectItem key={v.id} value={v.id}>
                    {v.name}
                  </SelectItem>
                ))}
                <SelectItem value={NEW_VENDOR}>
                  <PlusIcon /> New vendor…
                </SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field
            label="List name"
            htmlFor="sync-list"
            error={tried && !listName.trim() ? "Give the list a name." : fieldError("sync-list")}
            hint="Shows in Import history and filters."
          >
            <Input
              id="sync-list"
              value={listName}
              maxLength={120}
              onChange={(e) => setListName(e.target.value)}
              disabled={busy}
              aria-describedby="sync-list-message"
              aria-invalid={(tried && !listName.trim()) || fieldError("sync-list") ? true : undefined}
            />
          </Field>
          {vendorId === NEW_VENDOR && (
            <Field label="New vendor name" htmlFor="sync-new-vendor" className="sm:col-span-3">
              <div className="flex gap-2">
                <Input
                  id="sync-new-vendor"
                  value={newVendor}
                  maxLength={120}
                  autoFocus
                  onChange={(e) => setNewVendor(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault()
                      addVendor()
                    }
                  }}
                />
                <Button type="button" variant="soft" onClick={addVendor} disabled={savingVendor || !newVendor.trim()}>
                  {savingVendor && <Loader2Icon className="animate-spin" />} Add
                </Button>
              </div>
            </Field>
          )}
        </div>

        <section className="flex flex-col gap-3">
          <div>
            <h3 className="font-semibold text-foreground">Match the columns</h3>
            <p className="text-sm text-muted-foreground">
              {table.total.toLocaleString()} rows. Name, phone, email, LinkedIn and university stay in step with the sheet; the other fields are read once, when a row is
              added.
            </p>
          </div>
          <MappingFields
            headers={table.headers}
            preview={table.preview}
            mapping={mapping}
            onChange={setMapping}
            disabled={busy}
            skipLabel="Don't sync"
            names={table.names}
            rows={table.total}
            errors={error?.field?.startsWith("map-") ? { [error.field.slice(4)]: error.error } : undefined}
          />
        </section>

        <section className="flex flex-col gap-2">
          <h3 className="font-semibold text-foreground">First rows</h3>
          <div className="rounded-lg border">
            <MappingPreview headers={table.headers} preview={table.preview} mapping={mapping} testId="sheet-preview" />
          </div>
        </section>

        {error && (
          <Alert tone="destructive" data-testid="sync-form-error">
            <AlertDescription>{error.error}</AlertDescription>
          </Alert>
        )}
      </DialogBody>
      <DialogFooter>
        {busy && <span className="mr-auto text-sm text-muted-foreground">{busyLabel}</span>}
        {onBack ? (
          <Button type="button" variant="ghost" tone="neutral" onClick={onBack} disabled={busy}>
            Back
          </Button>
        ) : (
          <DialogClose asChild>
            <Button type="button" variant="ghost" tone="neutral" disabled={busy}>
              Cancel
            </Button>
          </DialogClose>
        )}
        <Button type="submit" disabled={busy || !mappingOk || (tried && !ready)} data-testid="save-sync">
          {busy && <Loader2Icon className="animate-spin" />}
          {submitLabel}
        </Button>
      </DialogFooter>
    </form>
  )
}

function RemoveDialog({ sync, onClose }: { sync: SyncItem; onClose: () => void }) {
  const [busy, start] = React.useTransition()
  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-110">
        <DialogHeader>
          <DialogTitle>Disconnect {sync.list_name}?</DialogTitle>
          <DialogDescription>The CRM stops reading and writing this sheet.</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <p className="text-sm text-muted-foreground">Leads it added stay in the CRM. The sheet keeps its CRM columns as they are now.</p>
        </DialogBody>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="ghost" tone="neutral" disabled={busy}>
              Cancel
            </Button>
          </DialogClose>
          <Button
            tone="destructive"
            disabled={busy}
            data-testid="confirm-disconnect"
            onClick={() =>
              start(async () => {
                const res = await removeSheetSync({ id: sync.id })
                if (!res.ok) return void toast.error("Couldn't disconnect", { description: res.error })
                toast.success(`Disconnected ${sync.list_name}`)
                onClose()
              })
            }
          >
            {busy && <Loader2Icon className="animate-spin" />}
            Disconnect
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
