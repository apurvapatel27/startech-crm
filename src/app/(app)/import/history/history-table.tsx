"use client"

import * as React from "react"
import Link from "next/link"
import { Loader2Icon, Undo2Icon } from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import type { AppRole } from "@/lib/database.types"
import { formatClock, formatDay } from "@/lib/format"
import { allowed } from "@/lib/roles"
import { undoImport } from "./actions"

export type BatchItem = {
  id: string
  file_name: string
  sheet_name: string | null
  list_name: string
  rows_total: number
  rows_added: number
  rows_duplicate: number
  rows_in_file_duplicate: number
  rows_missing_contact: number
  rows_removed: number
  status: "importing" | "completed" | "undone"
  imported_at: string
  imported_by: string | null
  undone_at: string | null
  vendor: { name: string } | null
  importer: { full_name: string } | null
  undoer: { full_name: string } | null
}

const DAY = 24 * 3600_000

type Props = { batches: BatchItem[]; now: number; userId: string; role: AppRole; page: number; pages: number; total: number }

export function HistoryTable({ batches, now, userId, role, page, pages, total }: Props) {
  const [target, setTarget] = React.useState<BatchItem | null>(null)
  const today = new Date(now)
  const canUndo = (b: BatchItem) =>
    b.status !== "undone" &&
    now - new Date(b.imported_at).getTime() < DAY &&
    (allowed(role, "undoAnyImport") || b.imported_by === userId)
  const when = (iso: string) => `${formatDay(iso, today)}, ${formatClock(iso)}`
  const hoursLeft = (b: BatchItem) => Math.max(1, Math.ceil((new Date(b.imported_at).getTime() + DAY - now) / 3600_000))

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>
            {total.toLocaleString()} {total === 1 ? "import" : "imports"}
          </CardTitle>
        </CardHeader>
        <CardContent className="px-0">
          {/* Desktop table */}
          <div className="hidden overflow-x-auto md:block">
            <Table data-testid="import-history">
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>File and list</TableHead>
                  <TableHead>Vendor</TableHead>
                  <TableHead>Imported by</TableHead>
                  <TableHead className="text-right">Rows</TableHead>
                  <TableHead className="text-right">Added</TableHead>
                  <TableHead className="text-right">In CRM</TableHead>
                  <TableHead className="text-right">In file</TableHead>
                  <TableHead className="text-right">No contact</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-28">
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {batches.map((b) => (
                  <TableRow key={b.id} data-batch={b.id}>
                    <TableCell className="whitespace-nowrap text-muted-foreground">{when(b.imported_at)}</TableCell>
                    <TableCell className="max-w-64">
                      <Link href={`/leads?batch=${b.id}`} className="block truncate font-medium text-foreground hover:text-primary-fg hover:underline">
                        {b.list_name}
                      </Link>
                      <span className="block truncate text-xs text-muted-foreground">
                        {b.file_name}
                        {b.sheet_name && !/\.(csv|tsv|txt)$/i.test(b.file_name) ? ` · ${b.sheet_name}` : ""}
                      </span>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">{b.vendor?.name ?? <span className="text-muted-foreground">—</span>}</TableCell>
                    <TableCell className="whitespace-nowrap">{b.importer?.full_name ?? <span className="text-muted-foreground">Removed user</span>}</TableCell>
                    <TableCell className="text-right tabular">{b.rows_total.toLocaleString()}</TableCell>
                    <TableCell className="text-right font-medium tabular text-success-fg">{b.rows_added.toLocaleString()}</TableCell>
                    <TableCell className="text-right tabular">{b.rows_duplicate.toLocaleString()}</TableCell>
                    <TableCell className="text-right tabular">{b.rows_in_file_duplicate.toLocaleString()}</TableCell>
                    <TableCell className="text-right tabular">{b.rows_missing_contact.toLocaleString()}</TableCell>
                    <TableCell>
                      <StatusBadge batch={b} when={when} />
                    </TableCell>
                    <TableCell className="text-right">
                      {canUndo(b) && (
                        <Button size="sm" variant="outline" tone="destructive" onClick={() => setTarget(b)} title={`${hoursLeft(b)} h left to undo`}>
                          <Undo2Icon />
                          Undo
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Mobile cards */}
          <ul className="flex flex-col divide-y md:hidden">
            {batches.map((b) => (
              <li key={b.id} className="flex flex-col gap-2 px-4 py-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Link href={`/leads?batch=${b.id}`} className="block truncate font-medium text-foreground hover:underline">
                      {b.list_name}
                    </Link>
                    <p className="truncate text-xs text-muted-foreground">
                      {when(b.imported_at)} · {b.vendor?.name ?? "No vendor"} · {b.importer?.full_name ?? "Removed user"}
                    </p>
                  </div>
                  <StatusBadge batch={b} when={when} />
                </div>
                <dl className="grid grid-cols-4 gap-2 text-center text-xs">
                  {[
                    ["Added", b.rows_added],
                    ["In CRM", b.rows_duplicate],
                    ["In file", b.rows_in_file_duplicate],
                    ["No contact", b.rows_missing_contact],
                  ].map(([label, value]) => (
                    <div key={label} className="rounded-lg bg-muted/60 px-1 py-1.5">
                      <dt className="text-muted-foreground">{label}</dt>
                      <dd className="font-medium tabular text-foreground">{Number(value).toLocaleString()}</dd>
                    </div>
                  ))}
                </dl>
                {canUndo(b) && (
                  <Button size="sm" variant="outline" tone="destructive" className="self-start" onClick={() => setTarget(b)}>
                    <Undo2Icon />
                    Undo import ({hoursLeft(b)} h left)
                  </Button>
                )}
              </li>
            ))}
          </ul>

          {pages > 1 && (
            <div className="flex items-center justify-between gap-3 border-t px-4 pt-4 text-sm">
              <span className="text-muted-foreground tabular">
                Page {page} of {pages}
              </span>
              <div className="flex gap-2">
                <Button asChild={page > 1} size="sm" variant="outline" disabled={page <= 1}>
                  {page > 1 ? <Link href={`/import/history?page=${page - 1}`}>Previous</Link> : "Previous"}
                </Button>
                <Button asChild={page < pages} size="sm" variant="outline" disabled={page >= pages}>
                  {page < pages ? <Link href={`/import/history?page=${page + 1}`}>Next</Link> : "Next"}
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <UndoDialog batch={target} onClose={() => setTarget(null)} />
    </>
  )
}

function StatusBadge({ batch, when }: { batch: BatchItem; when: (iso: string) => string }) {
  if (batch.status === "undone")
    return (
      <span className="flex flex-col gap-0.5">
        <Badge tone="neutral">Undone</Badge>
        <span className="text-2xs text-muted-foreground">
          {batch.rows_removed.toLocaleString()} removed{batch.undoer ? ` by ${batch.undoer.full_name}` : ""}
          {batch.undone_at ? `, ${when(batch.undone_at)}` : ""}
        </span>
      </span>
    )
  if (batch.status === "importing") return <Badge tone="warning">Didn&apos;t finish</Badge>
  return <Badge tone="success">Imported</Badge>
}

function UndoDialog({ batch, onClose }: { batch: BatchItem | null; onClose: () => void }) {
  const [pending, start] = React.useTransition()
  return (
    <Dialog open={batch !== null} onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent className="sm:max-w-110">
        <DialogHeader>
          <DialogTitle>Undo “{batch?.list_name}”?</DialogTitle>
          <DialogDescription>
            This removes the {batch?.rows_added.toLocaleString()} leads this import added, except leads that already have a call logged. Those stay in the CRM. The undo is recorded in the audit log.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="ghost" tone="neutral" disabled={pending}>
              Cancel
            </Button>
          </DialogClose>
          <Button
            tone="destructive"
            disabled={pending}
            data-testid="confirm-undo"
            onClick={() =>
              start(async () => {
                if (!batch) return
                const res = await undoImport(batch.id)
                if (!res.ok) return void toast.error("Couldn't undo the import", { description: res.error })
                const kept = batch.rows_added - res.data
                toast.success(`Removed ${res.data.toLocaleString()} ${res.data === 1 ? "lead" : "leads"}`, {
                  description: kept > 0 ? `${kept.toLocaleString()} with calls logged were kept.` : undefined,
                })
                onClose()
              })
            }
          >
            {pending && <Loader2Icon className="animate-spin" />}
            Undo import
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
