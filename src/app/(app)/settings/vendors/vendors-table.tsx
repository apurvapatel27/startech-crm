"use client"

import * as React from "react"
import Link from "next/link"
import { Loader2Icon, PencilIcon, PlusIcon, StoreIcon, Trash2Icon } from "lucide-react"
import { toast } from "sonner"

import { EmptyState } from "@/components/patterns/empty-state"
import { Field } from "@/components/patterns/field"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import type { VendorRow } from "@/lib/database.types"
import { formatUsd } from "@/lib/format"
import { createVendor, deleteVendor, updateVendor } from "./actions"

type VendorItem = VendorRow & { leads: number }
type Dialogs = { kind: "edit"; vendor: VendorItem | null } | { kind: "delete"; vendor: VendorItem } | null

export function VendorsTable({ vendors, canDelete }: { vendors: VendorItem[]; canDelete: boolean }) {
  const [dialog, setDialog] = React.useState<Dialogs>(null)
  const close = () => setDialog(null)

  const actions = (v: VendorItem) => (
    <div className="flex justify-end gap-1">
      <Button variant="ghost" tone="neutral" size="icon-sm" aria-label={`Edit ${v.name}`} onClick={() => setDialog({ kind: "edit", vendor: v })}>
        <PencilIcon />
      </Button>
      {canDelete && (
        <Button variant="ghost" tone="destructive" size="icon-sm" aria-label={`Delete ${v.name}`} onClick={() => setDialog({ kind: "delete", vendor: v })}>
          <Trash2Icon />
        </Button>
      )}
    </div>
  )

  return (
    <>
      <Card>
        <CardHeader divided className="flex-row flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle>Vendors</CardTitle>
            <CardDescription className="mt-1">Where your lead lists come from. Cost per lead drives spend in Reports.</CardDescription>
          </div>
          <Button onClick={() => setDialog({ kind: "edit", vendor: null })} data-testid="add-vendor">
            <PlusIcon />
            Add vendor
          </Button>
        </CardHeader>
        <CardContent className="px-0">
          {vendors.length === 0 ? (
            <EmptyState icon={<StoreIcon />} title="No vendors yet" description="Add one here, or while importing a file." />
          ) : (
            <>
              <div className="hidden md:block">
                <Table data-testid="vendors-table">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Vendor</TableHead>
                      <TableHead className="text-right">Cost per lead</TableHead>
                      <TableHead className="text-right">Leads</TableHead>
                      <TableHead>Contact</TableHead>
                      <TableHead>Notes</TableHead>
                      <TableHead className="w-24">
                        <span className="sr-only">Actions</span>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {vendors.map((v) => (
                      <TableRow key={v.id}>
                        <TableCell className="font-medium">{v.name}</TableCell>
                        <TableCell className="text-right tabular">{formatUsd(Number(v.cost_per_lead_usd))}</TableCell>
                        <TableCell className="text-right tabular">
                          <Link href={`/leads?vendor=${v.id}`} className="hover:text-primary-fg hover:underline">
                            {v.leads.toLocaleString()}
                          </Link>
                        </TableCell>
                        <TableCell className="max-w-48 truncate text-muted-foreground">{v.contact ?? "—"}</TableCell>
                        <TableCell className="max-w-64 truncate text-muted-foreground">{v.notes ?? "—"}</TableCell>
                        <TableCell>{actions(v)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <ul className="flex flex-col divide-y md:hidden">
                {vendors.map((v) => (
                  <li key={v.id} className="flex items-start gap-3 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-foreground">{v.name}</p>
                      <p className="text-xs text-muted-foreground tabular">
                        {formatUsd(Number(v.cost_per_lead_usd))} per lead · {v.leads.toLocaleString()} leads
                      </p>
                      {v.contact && <p className="truncate text-xs text-muted-foreground">{v.contact}</p>}
                    </div>
                    {actions(v)}
                  </li>
                ))}
              </ul>
            </>
          )}
        </CardContent>
      </Card>

      {dialog?.kind === "edit" && <VendorDialog vendor={dialog.vendor} onClose={close} />}
      {dialog?.kind === "delete" && <DeleteVendorDialog vendor={dialog.vendor} onClose={close} />}
    </>
  )
}

function VendorDialog({ vendor, onClose }: { vendor: VendorItem | null; onClose: () => void }) {
  const [pending, start] = React.useTransition()
  const [form, setForm] = React.useState({
    name: vendor?.name ?? "",
    cost_per_lead_usd: vendor ? String(vendor.cost_per_lead_usd) : "0",
    contact: vendor?.contact ?? "",
    notes: vendor?.notes ?? "",
  })

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    start(async () => {
      const input = { ...form, cost_per_lead_usd: form.cost_per_lead_usd || "0" }
      const res = vendor ? await updateVendor(vendor.id, input) : await createVendor(input)
      if (!res.ok) return void toast.error("Couldn't save the vendor", { description: res.error })
      toast.success(vendor ? `Saved ${res.data.name}` : `Added ${res.data.name}`)
      onClose()
    })
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent className="sm:max-w-110">
        <form onSubmit={submit} className="flex flex-col gap-5">
          <DialogHeader>
            <DialogTitle>{vendor ? `Edit ${vendor.name}` : "Add a vendor"}</DialogTitle>
            <DialogDescription>Changes are recorded in the audit log.</DialogDescription>
          </DialogHeader>
          <Field label="Name" htmlFor="vendor-name">
            <Input id="vendor-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required maxLength={120} autoFocus />
          </Field>
          <Field label="Cost per lead (USD)" htmlFor="vendor-cost">
            <Input
              id="vendor-cost"
              type="number"
              inputMode="decimal"
              min={0}
              step="0.01"
              value={form.cost_per_lead_usd}
              onChange={(e) => setForm({ ...form, cost_per_lead_usd: e.target.value })}
            />
          </Field>
          <Field label="Contact" htmlFor="vendor-contact" optional>
            <Input id="vendor-contact" value={form.contact} onChange={(e) => setForm({ ...form, contact: e.target.value })} maxLength={200} placeholder="Name, email or phone" />
          </Field>
          <Field label="Notes" htmlFor="vendor-notes" optional>
            <Textarea id="vendor-notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} maxLength={2000} rows={3} />
          </Field>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="ghost" tone="neutral" disabled={pending}>
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit" disabled={pending || !form.name.trim()}>
              {pending && <Loader2Icon className="animate-spin" />}
              {vendor ? "Save" : "Add vendor"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function DeleteVendorDialog({ vendor, onClose }: { vendor: VendorItem; onClose: () => void }) {
  const [pending, start] = React.useTransition()
  return (
    <Dialog open onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent className="sm:max-w-110">
        <DialogHeader>
          <DialogTitle>Delete {vendor.name}?</DialogTitle>
          <DialogDescription>
            {vendor.leads > 0
              ? `Its ${vendor.leads.toLocaleString()} leads stay in the CRM but will no longer show a vendor, and its numbers drop out of vendor reports.`
              : "No leads use this vendor."}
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
            onClick={() =>
              start(async () => {
                const res = await deleteVendor(vendor.id)
                if (!res.ok) return void toast.error("Couldn't delete the vendor", { description: res.error })
                toast.success(`Deleted ${vendor.name}`)
                onClose()
              })
            }
          >
            {pending && <Loader2Icon className="animate-spin" />}
            Delete vendor
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
