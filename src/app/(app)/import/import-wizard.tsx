"use client"

import * as React from "react"
import Link from "next/link"
import {
  AlertTriangleIcon,
  CheckCircle2Icon,
  CopyIcon,
  DatabaseIcon,
  DownloadIcon,
  FileSpreadsheetIcon,
  Loader2Icon,
  PlusIcon,
  UploadCloudIcon,
  UserXIcon,
} from "lucide-react"
import { toast } from "sonner"

import { Field } from "@/components/patterns/field"
import { StatCard } from "@/components/patterns/stat-card"
import { Stepper } from "@/components/patterns/stepper"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Progress } from "@/components/ui/progress"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { formatPhone } from "@/lib/phone"
import { autoMap, hasContact, hasName, IMPORT_FIELDS, type AnalyzedRow, type ImportField, type Mapping } from "@/lib/import-fields"
import { stageLabel, type StageKey } from "@/lib/stages"
import { createClient } from "@/lib/supabase/client"
import { useHydrated } from "@/lib/use-hydrated"
import { cn } from "@/lib/utils"
import { createVendor } from "../settings/vendors/actions"
import type { WorkerIn, WorkerOut } from "./parse.worker"

// Upload → Map columns → Review → Import → Done. Parsing and duplicate checks in the file
// run in a Web Worker; the database check and inserts run in chunks with a progress bar.

const STEPS = [{ label: "Upload" }, { label: "Map columns" }, { label: "Review" }, { label: "Import" }]
const INSERT_CHUNK = 500
const LOOKUP_CHUNK = 1000
const MAX_BYTES = 15 * 1024 * 1024
const NEW_VENDOR = "__new__"

type Vendor = { id: string; name: string }
type Table = { sheet: string; headers: string[]; preview: string[][]; total: number }
type Summary = { total: number; fresh: number; existing: number; inFile: number; missing: number }
type Progress = { label: string; done: number; total: number }
type Done = { batchId: string; added: number; raced: number; summary: Summary }

type State =
  | { step: "upload"; busy: boolean; error?: string }
  | { step: "sheet"; file: File; sheets: { name: string; rows: number }[]; busy: boolean }
  | { step: "map"; file: File; sheets: { name: string; rows: number }[]; table: Table; busy: boolean; progress?: Progress }
  | { step: "review"; file: File; table: Table; rows: AnalyzedRow[]; summary: Summary }
  | { step: "import"; file: File; table: Table; rows: AnalyzedRow[]; summary: Summary; progress: Progress; error?: string; batchId?: string; sent: number; added: number; vendorId: string | null; listName: string }
  | { step: "done"; result: Done }

const stepIndex: Record<State["step"], number> = { upload: 0, sheet: 0, map: 1, review: 2, import: 3, done: 4 }

export function ImportWizard({ vendors: initialVendors }: { vendors: Vendor[] }) {
  const hydrated = useHydrated()
  const [state, setState] = React.useState<State>({ step: "upload", busy: false })
  const [mapping, setMapping] = React.useState<Mapping | null>(null)
  const [vendors, setVendors] = React.useState(initialVendors)
  const worker = React.useRef<Worker | null>(null)
  const onWorker = React.useRef<(msg: WorkerOut) => void>(() => {})

  React.useEffect(() => {
    // Bundled by webpack (package.json builds with --webpack): Turbopack in this Next version
    // copies the worker file as a raw static asset instead of compiling it.
    const w = new Worker(new URL("./parse.worker.ts", import.meta.url))
    w.onmessage = (e: MessageEvent<WorkerOut>) => onWorker.current(e.data)
    w.onerror = () => onWorker.current({ type: "error", message: "The file reader stopped. Reload the page and try again." })
    worker.current = w
    return () => w.terminate()
  }, [])

  const send = (msg: WorkerIn, transfer?: Transferable[]) => worker.current?.postMessage(msg, transfer ?? [])

  // Warn before leaving mid-import: the batch would stop half way.
  const importing = state.step === "import" && !state.error
  React.useEffect(() => {
    if (!importing) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [importing])

  onWorker.current = (msg) => {
    if (msg.type === "error") {
      setState({ step: "upload", busy: false, error: msg.message })
      return
    }
    if (msg.type === "sheets") {
      if (state.step !== "upload" && state.step !== "sheet") return
      const file = "file" in state ? state.file : pendingFile.current!
      if (msg.sheets.length === 1) {
        setState({ step: "sheet", file, sheets: msg.sheets, busy: true })
        send({ type: "sheet", name: msg.sheets[0]!.name })
      } else {
        setState({ step: "sheet", file, sheets: msg.sheets, busy: false })
      }
      return
    }
    if (msg.type === "table") {
      if (state.step !== "sheet" && state.step !== "map") return
      if (msg.headers.length === 0 || msg.total === 0) {
        setState({ step: "upload", busy: false, error: `Sheet "${msg.sheet}" has no data rows under a header row.` })
        return
      }
      setMapping(autoMap(msg.headers))
      setState({ step: "map", file: state.file, sheets: state.sheets, table: msg, busy: false })
      return
    }
    if (msg.type === "progress") {
      if (state.step !== "map") return
      setState({ ...state, progress: { label: "Checking rows in the file", done: msg.done, total: msg.total } })
      return
    }
    if (msg.type === "analyzed") {
      if (state.step !== "map") return
      void checkDatabase(state.file, state.table, msg.rows)
    }
  }

  const pendingFile = React.useRef<File | null>(null)

  async function openFile(file: File) {
    if (!/\.(csv|tsv|txt|xlsx|xlsm|xls|ods)$/i.test(file.name)) {
      setState({ step: "upload", busy: false, error: "Choose a CSV or Excel file (.csv, .xlsx or .xls)." })
      return
    }
    if (file.size > MAX_BYTES) {
      setState({ step: "upload", busy: false, error: "This file is over 15 MB. Split it into smaller files." })
      return
    }
    pendingFile.current = file
    setState({ step: "upload", busy: true })
    const buffer = await file.arrayBuffer()
    send({ type: "open", name: file.name, buffer }, [buffer])
  }

  async function checkDatabase(file: File, table: Table, rows: AnalyzedRow[]) {
    const supabase = createClient()
    const candidates = rows.filter((r) => r.status === "new")
    const phones = [...new Set(candidates.flatMap((r) => (r.row.phone_e164 ? [r.row.phone_e164] : [])))]
    const emails = [...new Set(candidates.flatMap((r) => (r.row.email ? [r.row.email] : [])))]
    const linkedins = [...new Set(candidates.flatMap((r) => (r.row.linkedin_url ? [r.row.linkedin_url.toLowerCase()] : [])))]
    const rounds = Math.max(1, Math.ceil(Math.max(phones.length, emails.length, linkedins.length) / LOOKUP_CHUNK))
    const found = { phone: new Set<string>(), email: new Set<string>(), linkedin: new Set<string>() }

    for (let i = 0; i < rounds; i++) {
      setState((s) => (s.step === "map" ? { ...s, progress: { label: "Checking the CRM for duplicates", done: i, total: rounds } } : s))
      const slice = (list: string[]) => list.slice(i * LOOKUP_CHUNK, (i + 1) * LOOKUP_CHUNK)
      const { data, error } = await supabase.rpc("find_existing_contacts", {
        p_phones: slice(phones),
        p_emails: slice(emails),
        p_linkedins: slice(linkedins),
      })
      if (error) {
        toast.error("Couldn't check for duplicates", { description: "Check your connection and try again." })
        setState((s) => (s.step === "map" ? { ...s, busy: false, progress: undefined } : s))
        return
      }
      for (const { kind, value } of data ?? []) found[kind as keyof typeof found]?.add(value)
    }

    const checked = rows.map((r): AnalyzedRow => {
      if (r.status !== "new") return r
      const match = r.row.phone_e164 && found.phone.has(r.row.phone_e164)
        ? "phone"
        : r.row.email && found.email.has(r.row.email)
          ? "email"
          : r.row.linkedin_url && found.linkedin.has(r.row.linkedin_url.toLowerCase())
            ? "linkedin"
            : null
      return match ? { ...r, status: "existing", match, reason: `A lead with this ${match === "linkedin" ? "LinkedIn" : match} is already in the CRM` } : r
    })
    setState({ step: "review", file, table, rows: checked, summary: summarize(checked) })
  }

  function analyze() {
    if (state.step !== "map" || !mapping) return
    setState({ ...state, busy: true, progress: { label: "Checking rows in the file", done: 0, total: state.table.total } })
    send({ type: "analyze", mapping })
  }

  async function runImport(vendorId: string | null, listName: string, resume?: Extract<State, { step: "import" }>) {
    if (state.step !== "review" && state.step !== "import") return
    const { file, table, rows, summary } = state
    const supabase = createClient()
    const fresh = rows.filter((r) => r.status === "new").map((r) => r.row)
    let batchId = resume?.batchId
    let sent = resume?.sent ?? 0
    let added = resume?.added ?? 0
    const total = fresh.length
    const update = (patch: Partial<Extract<State, { step: "import" }>>) =>
      setState((s) => (s.step === "import" ? { ...s, ...patch } : s))

    setState({ step: "import", file, table, rows, summary, sent, added, batchId, vendorId, listName, progress: { label: "Starting the import", done: sent, total } })

    if (!batchId) {
      const { data, error } = await supabase
        .from("import_batches")
        .insert({
          vendor_id: vendorId,
          file_name: file.name.slice(0, 200),
          sheet_name: table.sheet,
          list_name: listName,
          rows_total: summary.total,
          rows_duplicate: summary.existing,
          rows_in_file_duplicate: summary.inFile,
          rows_missing_contact: summary.missing,
        })
        .select("id")
        .single()
      if (error || !data) return update({ error: "Couldn't start the import. Check your connection and try again." })
      batchId = data.id
      update({ batchId })
    }

    while (sent < total) {
      update({ progress: { label: "Adding leads", done: sent, total } })
      const chunk = fresh.slice(sent, sent + INSERT_CHUNK)
      const { data, error } = await supabase.rpc("import_leads", { p_batch_id: batchId, p_rows: chunk })
      if (error) return update({ error: `Stopped after ${added} leads: ${error.message}`, sent, added })
      added += data ?? 0
      sent += chunk.length
      update({ sent, added })
    }

    await finish(batchId, summary, added, total)
  }

  async function finish(batchId: string, summary: Summary, added: number, attempted: number) {
    const supabase = createClient()
    // Rows that were new a minute ago but collided during insert (someone else added them).
    const raced = attempted - added
    const { error } = await supabase
      .from("import_batches")
      .update({ status: "completed", completed_at: new Date().toISOString(), rows_duplicate: summary.existing + raced })
      .eq("id", batchId)
    if (error) toast.warning("Leads were added, but the batch summary didn't save", { description: "Import history may show it as still importing." })
    setState({ step: "done", result: { batchId, added, raced, summary } })
  }

  function reset() {
    pendingFile.current = null
    setMapping(null)
    setState({ step: "upload", busy: false })
  }

  return (
    <div className="flex flex-col gap-6" data-testid="import-wizard" data-hydrated={hydrated || undefined}>
      <Card>
        <CardContent className="py-5">
          <Stepper steps={STEPS} current={stepIndex[state.step]} />
        </CardContent>
      </Card>

      {(state.step === "upload" || state.step === "sheet") && (
        <UploadStep
          busy={state.busy}
          error={state.step === "upload" ? state.error : undefined}
          sheets={state.step === "sheet" ? state.sheets : null}
          fileName={state.step === "sheet" ? state.file.name : null}
          onFile={openFile}
          onSheet={(name) => {
            if (state.step !== "sheet") return
            setState({ ...state, busy: true })
            send({ type: "sheet", name })
          }}
          onReset={reset}
        />
      )}

      {state.step === "map" && mapping && (
        <MapStep
          file={state.file}
          sheets={state.sheets}
          table={state.table}
          mapping={mapping}
          busy={state.busy}
          progress={state.progress}
          onChange={setMapping}
          onSheet={(name) => {
            setState({ ...state, busy: true })
            send({ type: "sheet", name })
          }}
          onBack={reset}
          onNext={analyze}
        />
      )}

      {state.step === "review" && (
        <ReviewStep
          file={state.file}
          rows={state.rows}
          summary={state.summary}
          vendors={vendors}
          onVendorCreated={(v) => setVendors((list) => [...list, v].sort((a, b) => a.name.localeCompare(b.name)))}
          onBack={() => setState({ step: "map", file: state.file, sheets: [{ name: state.table.sheet, rows: state.table.total }], table: state.table, busy: false })}
          onImport={(vendorId, listName) => runImport(vendorId, listName)}
        />
      )}

      {state.step === "import" && (
        <Card>
          <CardHeader>
            <CardTitle>Importing {state.file.name}</CardTitle>
            <CardDescription>Keep this tab open until it finishes.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <ProgressBlock progress={state.progress} />
            <p className="text-sm text-muted-foreground tabular">{state.added.toLocaleString()} leads added so far</p>
            {state.error && (
              <Alert tone="destructive">
                <AlertTriangleIcon />
                <AlertTitle>The import stopped</AlertTitle>
                <AlertDescription>
                  <p>{state.error}</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button size="sm" onClick={() => runImport(state.vendorId, state.listName, state)}>
                      Try again from here
                    </Button>
                    {state.batchId && (
                      <Button size="sm" variant="outline" onClick={() => finish(state.batchId!, state.summary, state.added, state.sent)}>
                        Finish with {state.added} leads
                      </Button>
                    )}
                  </div>
                </AlertDescription>
              </Alert>
            )}
          </CardContent>
        </Card>
      )}

      {state.step === "done" && <DoneStep result={state.result} onAnother={reset} />}
    </div>
  )
}

function summarize(rows: AnalyzedRow[]): Summary {
  const count = (s: AnalyzedRow["status"]) => rows.filter((r) => r.status === s).length
  return { total: rows.length, fresh: count("new"), existing: count("existing"), inFile: count("in_file"), missing: count("missing") }
}

function ProgressBlock({ progress }: { progress?: Progress }) {
  if (!progress) return null
  const pct = progress.total ? Math.round((progress.done / progress.total) * 100) : 0
  return (
    <div className="flex flex-col gap-2" role="status" aria-live="polite">
      <div className="flex items-center justify-between text-sm">
        <span className="inline-flex items-center gap-2 text-foreground">
          <Loader2Icon className="size-4 animate-spin text-primary-fg" aria-hidden="true" />
          {progress.label}
        </span>
        <span className="text-muted-foreground tabular">{pct}%</span>
      </div>
      <Progress value={pct} aria-label={progress.label} data-testid="import-progress" />
    </div>
  )
}

// ─── Step 1: upload and sheet ──────────────────────────────────────────────────

function UploadStep({
  busy,
  error,
  sheets,
  fileName,
  onFile,
  onSheet,
  onReset,
}: {
  busy: boolean
  error?: string
  sheets: { name: string; rows: number }[] | null
  fileName: string | null
  onFile: (file: File) => void
  onSheet: (name: string) => void
  onReset: () => void
}) {
  const input = React.useRef<HTMLInputElement>(null)
  const [over, setOver] = React.useState(false)

  if (sheets && sheets.length > 1 && fileName) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Pick a sheet</CardTitle>
          <CardDescription>
            {fileName} has {sheets.length} sheets. Choose the one with the leads.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          {sheets.map((s) => (
            <button
              key={s.name}
              type="button"
              disabled={busy}
              onClick={() => onSheet(s.name)}
              className="flex items-center justify-between rounded-lg border px-4 py-3 text-left transition-colors hover:border-brand hover:bg-primary-soft/40 disabled:opacity-60"
            >
              <span className="inline-flex items-center gap-3 font-medium text-foreground">
                <FileSpreadsheetIcon className="size-4.5 text-primary-fg" aria-hidden="true" />
                {s.name}
              </span>
              <span className="text-sm text-muted-foreground tabular">about {s.rows.toLocaleString()} rows</span>
            </button>
          ))}
          <div className="mt-2">
            <Button variant="ghost" tone="neutral" size="sm" onClick={onReset}>
              Choose a different file
            </Button>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Upload a vendor file</CardTitle>
        <CardDescription>CSV or Excel. Each lead needs a name and a phone number or email. Up to 20,000 rows per file.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {error && (
          <Alert tone="destructive">
            <AlertTriangleIcon />
            <AlertTitle>Couldn&apos;t use this file</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        <label
          onDragOver={(e) => {
            e.preventDefault()
            setOver(true)
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault()
            setOver(false)
            const file = e.dataTransfer.files[0]
            if (file && !busy) onFile(file)
          }}
          className={cn(
            "flex cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed px-6 py-12 text-center transition-colors",
            over ? "border-brand bg-primary-soft/50" : "border-border hover:border-brand hover:bg-muted/40",
            busy && "pointer-events-none opacity-70",
          )}
        >
          <span className="flex size-14 items-center justify-center rounded-full bg-primary-soft text-primary-fg">
            {busy ? <Loader2Icon className="size-6 animate-spin" /> : <UploadCloudIcon className="size-6" />}
          </span>
          <span className="text-base font-medium text-foreground">{busy ? "Reading the file…" : "Drop a file here or click to choose"}</span>
          <span className="text-sm text-muted-foreground">.csv, .xlsx or .xls, up to 15 MB</span>
          <input
            ref={input}
            type="file"
            accept=".csv,.tsv,.txt,.xlsx,.xlsm,.xls,.ods,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
            className="sr-only"
            data-testid="import-file"
            disabled={busy}
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ""
              if (file) onFile(file)
            }}
          />
        </label>
      </CardContent>
    </Card>
  )
}

// ─── Step 2: map columns ───────────────────────────────────────────────────────

function MapStep({
  file,
  sheets,
  table,
  mapping,
  busy,
  progress,
  onChange,
  onSheet,
  onBack,
  onNext,
}: {
  file: File
  sheets: { name: string; rows: number }[]
  table: Table
  mapping: Mapping
  busy: boolean
  progress?: Progress
  onChange: (m: Mapping) => void
  onSheet: (name: string) => void
  onBack: () => void
  onNext: () => void
}) {
  const nameOk = hasName(mapping)
  const contactOk = hasContact(mapping)
  const sample = (col: number) => table.preview.map((r) => r[col]).find((v) => v) ?? ""
  const usedBy = new Map<number, ImportField>()
  for (const f of IMPORT_FIELDS) if (mapping[f.key] !== null) usedBy.set(mapping[f.key]!, f.key)

  const set = (key: ImportField, col: number | null) => {
    const next = { ...mapping }
    // A column feeds one field; picking it here clears it elsewhere.
    if (col !== null) for (const f of IMPORT_FIELDS) if (next[f.key] === col) next[f.key] = null
    next[key] = col
    onChange(next)
  }

  return (
    <>
      <Card>
        <CardHeader className="flex-row flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle>Match the columns</CardTitle>
            <CardDescription>
              {file.name}
              {sheets.length > 1 ? `, sheet "${table.sheet}"` : ""}: {table.total.toLocaleString()} rows. We matched what we could; fix anything that&apos;s wrong.
            </CardDescription>
          </div>
          {sheets.length > 1 && (
            <Select value={table.sheet} onValueChange={onSheet} disabled={busy}>
              <SelectTrigger size="sm" className="w-48" aria-label="Sheet">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {sheets.map((s) => (
                  <SelectItem key={s.name} value={s.name}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {(!nameOk || !contactOk) && (
            <Alert tone="warning">
              <AlertTriangleIcon />
              <AlertTitle>{!nameOk ? "Pick the name column" : "Pick a phone or email column"}</AlertTitle>
              <AlertDescription>Every lead needs a name and at least one of phone or email.</AlertDescription>
            </Alert>
          )}
          <div className="grid gap-x-6 gap-y-4 md:grid-cols-2" data-testid="column-mapping">
            {IMPORT_FIELDS.map((f) => {
              const col = mapping[f.key]
              const required = f.key === "full_name" ? !nameOk : f.key === "phone" || f.key === "email" ? !contactOk : false
              return (
                <Field key={f.key} label={f.label} htmlFor={`map-${f.key}`} hint={col !== null && sample(col) ? `e.g. ${sample(col).slice(0, 60)}` : "hint" in f ? f.hint : undefined}>
                  <Select value={col === null ? "none" : String(col)} onValueChange={(v) => set(f.key, v === "none" ? null : Number(v))} disabled={busy}>
                    <SelectTrigger id={`map-${f.key}`} className={cn("w-full", required && "border-warning")} aria-describedby={`map-${f.key}-message`}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Don&apos;t import</SelectItem>
                      {table.headers.map((h, i) => (
                        <SelectItem key={i} value={String(i)}>
                          {h}
                          {usedBy.has(i) && usedBy.get(i) !== f.key ? <span className="text-muted-foreground"> (used)</span> : null}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              )
            })}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>First {Math.min(10, table.preview.length)} rows</CardTitle>
          <CardDescription>As they are in the file. Highlighted columns will be imported.</CardDescription>
        </CardHeader>
        <CardContent className="px-0">
          <div className="overflow-x-auto" data-testid="file-preview">
            <Table>
              <TableHeader>
                <TableRow>
                  {table.headers.map((h, i) => (
                    <TableHead key={i} className={cn("whitespace-nowrap", usedBy.has(i) && "text-primary-fg")}>
                      {h}
                      {usedBy.has(i) && (
                        <span className="block text-2xs font-normal text-muted-foreground">
                          → {IMPORT_FIELDS.find((f) => f.key === usedBy.get(i))?.label}
                        </span>
                      )}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {table.preview.map((r, ri) => (
                  <TableRow key={ri}>
                    {table.headers.map((_, ci) => (
                      <TableCell key={ci} className={cn("max-w-56 truncate whitespace-nowrap", !usedBy.has(ci) && "text-muted-foreground")}>
                        {r[ci]}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Button variant="ghost" tone="neutral" onClick={onBack} disabled={busy}>
          Choose a different file
        </Button>
        <div className="flex flex-1 flex-col gap-3 sm:max-w-md sm:items-end">
          {busy && <ProgressBlock progress={progress} />}
          <Button onClick={onNext} disabled={busy || !nameOk || !contactOk} data-testid="check-duplicates">
            {busy ? <Loader2Icon className="animate-spin" /> : null}
            Check for duplicates
          </Button>
        </div>
      </div>
    </>
  )
}

// ─── Step 3: review ────────────────────────────────────────────────────────────

const STATUS_META = {
  new: { label: "New", tone: "success" },
  existing: { label: "Already in CRM", tone: "info" },
  in_file: { label: "Repeated in file", tone: "warning" },
  missing: { label: "Missing contact", tone: "destructive" },
} as const

function ReviewStep({
  file,
  rows,
  summary,
  vendors,
  onVendorCreated,
  onBack,
  onImport,
}: {
  file: File
  rows: AnalyzedRow[]
  summary: Summary
  vendors: Vendor[]
  onVendorCreated: (v: Vendor) => void
  onBack: () => void
  onImport: (vendorId: string | null, listName: string) => void
}) {
  const [vendorId, setVendorId] = React.useState<string>("")
  const [newVendor, setNewVendor] = React.useState("")
  const [savingVendor, setSavingVendor] = React.useState(false)
  const [listName, setListName] = React.useState(() => file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim().slice(0, 120))
  const [show, setShow] = React.useState<"new" | "skipped">("new")
  const [tried, setTried] = React.useState(false)

  const fresh = rows.filter((r) => r.status === "new")
  const skipped = rows.filter((r) => r.status !== "new")
  const list = show === "new" ? fresh : skipped

  async function addVendor() {
    const name = newVendor.trim()
    if (!name) return
    setSavingVendor(true)
    const res = await createVendor({ name })
    setSavingVendor(false)
    if (!res.ok) return void toast.error("Couldn't add the vendor", { description: res.error })
    onVendorCreated({ id: res.data.id, name: res.data.name })
    setVendorId(res.data.id)
    setNewVendor("")
    toast.success(`Added vendor ${res.data.name}`)
  }

  function submit(e: React.FormEvent) {
    e.preventDefault()
    setTried(true)
    if (!vendorId || vendorId === NEW_VENDOR || !listName.trim() || summary.fresh === 0) return
    onImport(vendorId, listName.trim())
  }

  return (
    <>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4" data-testid="import-summary">
        <StatCard data-testid="count-new" title="New leads" value={summary.fresh.toLocaleString()} tone="success" icon={<CheckCircle2Icon />} />
        <StatCard data-testid="count-existing" title="Already in CRM" value={summary.existing.toLocaleString()} tone="info" icon={<DatabaseIcon />} />
        <StatCard data-testid="count-in-file" title="Repeated in file" value={summary.inFile.toLocaleString()} tone="warning" icon={<CopyIcon />} />
        <StatCard data-testid="count-missing" title="Missing contact" value={summary.missing.toLocaleString()} tone="destructive" icon={<UserXIcon />} />
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <Card>
          <CardHeader className="flex-row flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle>{show === "new" ? "Leads to import" : "Rows we'll skip"}</CardTitle>
              <CardDescription>
                {show === "new" ? "First 10, after cleanup." : `Showing ${Math.min(10, skipped.length)} of ${skipped.length.toLocaleString()}.`}
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant={show === "new" ? "soft" : "ghost"} tone={show === "new" ? "primary" : "neutral"} onClick={() => setShow("new")}>
                To import ({fresh.length.toLocaleString()})
              </Button>
              <Button size="sm" variant={show === "skipped" ? "soft" : "ghost"} tone={show === "skipped" ? "primary" : "neutral"} onClick={() => setShow("skipped")}>
                Skipped ({skipped.length.toLocaleString()})
              </Button>
              {skipped.length > 0 && (
                <Button size="sm" variant="outline" onClick={() => downloadSkipped(file.name, skipped)}>
                  <DownloadIcon />
                  Skipped rows
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent className="px-0">
            {list.length === 0 ? (
              <p className="px-6 py-8 text-center text-sm text-muted-foreground">
                {show === "new" ? "Nothing new to import. Every row is a duplicate or is missing contact details." : "Nothing skipped. Every row is new."}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-14">Row</TableHead>
                      <TableHead>Name</TableHead>
                      <TableHead>Phone</TableHead>
                      <TableHead>Email</TableHead>
                      <TableHead>{show === "new" ? "Stage" : "Why"}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {list.slice(0, 10).map((r) => (
                      <TableRow key={r.line}>
                        <TableCell className="text-muted-foreground tabular">{r.line}</TableCell>
                        <TableCell className="max-w-48 truncate font-medium">{r.row.full_name || "—"}</TableCell>
                        <TableCell className="whitespace-nowrap tabular">{r.row.phone_e164 ? formatPhone(r.row.phone_e164) : "—"}</TableCell>
                        <TableCell className="max-w-56 truncate">{r.row.email ?? "—"}</TableCell>
                        <TableCell>
                          {show === "new" ? (
                            <span className="inline-flex flex-wrap items-center gap-1.5">
                              {stageLabel(r.row.stage as StageKey)}
                              {r.row.dnc && (
                                <Badge tone="destructive">
                                  DNC
                                </Badge>
                              )}
                            </span>
                          ) : (
                            <span className="flex flex-col gap-1">
                              <Badge tone={STATUS_META[r.status].tone} className="w-fit">
                                {STATUS_META[r.status].label}
                              </Badge>
                              <span className="text-xs text-muted-foreground">{r.reason}</span>
                            </span>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle>Batch details</CardTitle>
            <CardDescription>New leads go to the Unassigned pool for a Sales manager to assign.</CardDescription>
          </CardHeader>
          <CardContent>
            <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
              <Field label="Vendor" htmlFor="vendor" error={tried && (!vendorId || vendorId === NEW_VENDOR) ? "Pick or add the vendor this list came from." : undefined}>
                {/* Radix fires onValueChange("") inside a form when the options change (a vendor was just added); ignore it. */}
                <Select value={vendorId} onValueChange={(v) => v && setVendorId(v)}>
                  <SelectTrigger id="vendor" className="w-full" aria-invalid={tried && !vendorId} aria-describedby="vendor-message">
                    <SelectValue placeholder="Pick a vendor" />
                  </SelectTrigger>
                  <SelectContent>
                    {vendors.map((v) => (
                      <SelectItem key={v.id} value={v.id}>
                        {v.name}
                      </SelectItem>
                    ))}
                    <SelectItem value={NEW_VENDOR}>
                      <PlusIcon />
                      New vendor…
                    </SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              {vendorId === NEW_VENDOR && (
                <Field label="New vendor name" htmlFor="new-vendor">
                  <div className="flex gap-2">
                    <Input
                      id="new-vendor"
                      value={newVendor}
                      maxLength={120}
                      autoFocus
                      onChange={(e) => setNewVendor(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault()
                          void addVendor()
                        }
                      }}
                    />
                    <Button type="button" variant="soft" onClick={addVendor} disabled={savingVendor || !newVendor.trim()}>
                      {savingVendor ? <Loader2Icon className="animate-spin" /> : null}
                      Add
                    </Button>
                  </div>
                </Field>
              )}
              <Field label="List name" htmlFor="list-name" hint="How this batch shows in Import history and filters." error={tried && !listName.trim() ? "Give the list a name." : undefined}>
                <Input id="list-name" value={listName} maxLength={120} onChange={(e) => setListName(e.target.value)} aria-describedby="list-name-message" aria-invalid={tried && !listName.trim()} />
              </Field>
              <Button type="submit" size="lg" disabled={summary.fresh === 0} data-testid="start-import">
                Import {summary.fresh.toLocaleString()} {summary.fresh === 1 ? "lead" : "leads"}
              </Button>
              <Button type="button" variant="ghost" tone="neutral" onClick={onBack}>
                Back to columns
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </>
  )
}

function downloadSkipped(fileName: string, rows: AnalyzedRow[]) {
  const cell = (v: unknown) => {
    let s = v === null || v === undefined ? "" : String(v)
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`
    return /[",\r\n]/.test(s) ? `"${s.split('"').join('""')}"` : s
  }
  const lines = [["Row", "Reason", "Name", "Phone", "Email", "LinkedIn"].join(",")]
  for (const r of rows) lines.push([r.line, r.reason, r.row.full_name, r.row.phone_e164, r.row.email, r.row.linkedin_url].map(cell).join(","))
  const blob = new Blob([`﻿${lines.join("\r\n")}\r\n`], { type: "text/csv;charset=utf-8" })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = `${fileName.replace(/\.[^.]+$/, "")}-skipped.csv`
  a.click()
  URL.revokeObjectURL(url)
}

// ─── Done ──────────────────────────────────────────────────────────────────────

function DoneStep({ result, onAnother }: { result: Done; onAnother: () => void }) {
  const { added, raced, summary, batchId } = result
  return (
    <Card data-testid="import-done">
      <CardContent className="flex flex-col items-center px-6 py-12 text-center">
        <span className="flex size-14 items-center justify-center rounded-full bg-success-soft text-success-fg">
          <CheckCircle2Icon className="size-6" />
        </span>
        <h2 className="mt-4 text-lg font-medium text-foreground">
          <span data-testid="added-count">{added.toLocaleString()}</span> {added === 1 ? "lead" : "leads"} imported
        </h2>
        <p className="mt-1 max-w-md text-sm text-muted-foreground">
          {summary.existing + raced > 0 && `${(summary.existing + raced).toLocaleString()} already in the CRM. `}
          {summary.inFile > 0 && `${summary.inFile.toLocaleString()} repeated in the file. `}
          {summary.missing > 0 && `${summary.missing.toLocaleString()} missing contact details. `}
          New leads are in the Unassigned pool. You can undo this import from Import history for 24 hours.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Button asChild>
            <Link href={`/leads?batch=${batchId}`}>View these leads</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/import/history">Import history</Link>
          </Button>
          <Button variant="ghost" tone="neutral" onClick={onAnother}>
            Import another file
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
