"use client"

import * as React from "react"
import { DownloadIcon, EllipsisVerticalIcon, SearchIcon, SearchXIcon, UserPlusIcon, XIcon } from "lucide-react"
import {
  createColumnHelper,
  createPaginatedRowModel,
  rowPaginationFeature,
  rowSelectionFeature,
  tableFeatures,
  useTable,
  type PaginationState,
  type RowSelectionState,
} from "@tanstack/react-table"

import { CopyButton } from "@/components/patterns/copy-button"
import { EmptyState } from "@/components/patterns/empty-state"
import { InitialsAvatar } from "@/components/patterns/initials-avatar"
import { StageBadge } from "@/components/patterns/stage-badge"
import { Button } from "@/components/ui/button"
import { Card, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Label } from "@/components/ui/label"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { followUpLabel } from "@/lib/format"
import { formatPhone, leads, SAMPLE_NOW, userById, type Lead } from "@/app/(app)/styleguide/_components/sample-data"
import { STAGE_META, STAGES } from "@/lib/stages"
import { cn } from "@/lib/utils"
import { Section } from "../_components/section"

const features = tableFeatures({
  rowSelectionFeature,
  rowPaginationFeature,
  paginatedRowModel: createPaginatedRowModel(),
})
const helper = createColumnHelper<typeof features, Lead>()

function FollowUp({ lead }: { lead: Lead }) {
  if (!lead.nextFollowUpAt) return <span className="text-muted-foreground">—</span>
  const overdue = new Date(lead.nextFollowUpAt) < SAMPLE_NOW
  return (
    <span className={cn("whitespace-nowrap", overdue ? "text-destructive-fg" : "text-foreground")}>
      {followUpLabel(lead.nextFollowUpAt, SAMPLE_NOW, lead.timezone)}
    </span>
  )
}

const columns = helper.columns([
  helper.display({
    id: "select",
    header: ({ table }) => (
      <Checkbox
        aria-label="Select all on page"
        checked={table.getIsAllPageRowsSelected() ? true : table.getIsSomePageRowsSelected() ? "indeterminate" : false}
        onCheckedChange={(v) => table.toggleAllPageRowsSelected(v === true)}
      />
    ),
    cell: ({ row }) => (
      <Checkbox
        aria-label={`Select ${row.original.fullName}`}
        checked={row.getIsSelected()}
        onCheckedChange={(v) => row.toggleSelected(v === true)}
      />
    ),
  }),
  helper.accessor("fullName", {
    header: "Lead",
    cell: ({ row }) => (
      <div className="flex items-center gap-3">
        <InitialsAvatar name={row.original.fullName} />
        <div className="min-w-0">
          <p className="truncate font-medium text-foreground">{row.original.fullName}</p>
          <p className="truncate text-xs text-muted-foreground">{row.original.university}</p>
        </div>
      </div>
    ),
  }),
  helper.accessor("phoneE164", {
    header: "Phone",
    cell: ({ getValue }) => (
      <span className="inline-flex items-center gap-1 whitespace-nowrap tabular">
        {formatPhone(getValue())}
        <CopyButton value={getValue()} label="phone" />
      </span>
    ),
  }),
  helper.accessor("stage", {
    header: "Stage",
    cell: ({ getValue }) => <StageBadge stage={getValue()} />,
  }),
  helper.accessor("ownerId", {
    header: "Owner",
    cell: ({ getValue }) => <span className="whitespace-nowrap">{userById(getValue())?.name ?? "Unassigned"}</span>,
  }),
  helper.display({
    id: "followUp",
    header: "Next follow-up",
    cell: ({ row }) => <FollowUp lead={row.original} />,
  }),
  helper.display({
    id: "actions",
    header: () => <span className="sr-only">Actions</span>,
    cell: ({ row }) => (
      <Button variant="ghost" size="icon" aria-label={`More actions for ${row.original.fullName}`}>
        <EllipsisVerticalIcon />
      </Button>
    ),
  }),
])

export function TableSection() {
  const [query, setQuery] = React.useState("")
  const [stage, setStage] = React.useState("all")
  const [showEmpty, setShowEmpty] = React.useState(false)
  const [rowSelection, setRowSelection] = React.useState<RowSelectionState>({ "L-1002": true, "L-1004": true })
  const [pagination, setPagination] = React.useState<PaginationState>({ pageIndex: 0, pageSize: 6 })

  const data = React.useMemo(() => {
    if (showEmpty) return []
    const q = query.trim().toLowerCase()
    return leads.filter(
      (l) =>
        (stage === "all" || l.stage === stage) &&
        (!q || l.fullName.toLowerCase().includes(q) || l.phoneE164.includes(q.replace(/\D/g, "") || "~") || l.email.includes(q)),
    )
  }, [query, stage, showEmpty])

  const table = useTable({
    features,
    columns,
    data,
    getRowId: (row) => row.id,
    state: { rowSelection, pagination },
    onRowSelectionChange: setRowSelection,
    onPaginationChange: setPagination,
  })

  const selected = Object.keys(rowSelection).length
  const rows = table.getRowModel().rows
  const { pageIndex, pageSize } = pagination
  const total = data.length
  const from = total === 0 ? 0 : pageIndex * pageSize + 1
  const to = Math.min(total, (pageIndex + 1) * pageSize)

  const resetPage = () => setPagination((p) => ({ ...p, pageIndex: 0 }))

  return (
    <Section
      id="table"
      title="Table"
      description="TanStack Table with row selection, a bulk-action bar, pagination and an empty state. Below 900px rows collapse into cards."
    >
      <div className="flex flex-wrap items-center gap-6">
        <Label className="font-normal">
          <Switch checked={showEmpty} onCheckedChange={setShowEmpty} /> Show empty state
        </Label>
      </div>

      <Card nested className="overflow-hidden">
        <CardHeader divided className="items-center">
          <CardTitle>All leads</CardTitle>
          <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto">
            <InputGroup className="h-9 w-full sm:w-64">
              <InputGroupAddon>
                <SearchIcon />
              </InputGroupAddon>
              <InputGroupInput
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value)
                  resetPage()
                }}
                placeholder="Search name, phone, email"
                aria-label="Search leads"
              />
            </InputGroup>
            <Select
              value={stage}
              onValueChange={(v) => {
                setStage(v)
                resetPage()
              }}
            >
              <SelectTrigger size="sm" className="w-40" aria-label="Filter by stage">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All stages</SelectItem>
                {STAGES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {STAGE_META[s].label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button variant="outline" tone="primary" size="icon" aria-label="Export CSV">
              <DownloadIcon />
            </Button>
          </div>
        </CardHeader>

        {selected > 0 && (
          <div className="flex flex-wrap items-center gap-3 border-b bg-primary-soft px-5 py-2.5 sm:px-7.5">
            <span className="text-sm font-medium text-primary-fg">{selected} selected</span>
            <div className="flex flex-1 flex-wrap items-center gap-2">
              <Button size="sm">
                <UserPlusIcon /> Assign to…
              </Button>
              <Button size="sm" variant="outline" tone="primary">
                Change stage
              </Button>
            </div>
            <Button size="icon-sm" variant="ghost" tone="primary" aria-label="Clear selection" onClick={() => setRowSelection({})}>
              <XIcon />
            </Button>
          </div>
        )}

        {rows.length === 0 ? (
          <EmptyState
            icon={<SearchXIcon />}
            title="No leads match these filters"
            description="Try a different name or phone number, or clear the stage filter to see every lead."
            action={
              <Button
                variant="soft"
                onClick={() => {
                  setQuery("")
                  setStage("all")
                  setShowEmpty(false)
                }}
              >
                Clear filters
              </Button>
            }
          />
        ) : (
          <>
            {/* md and up: table */}
            <div className="hidden md:block">
              <Table>
                <TableHeader>
                  {table.getHeaderGroups().map((group) => (
                    <TableRow key={group.id}>
                      {group.headers.map((header) => (
                        <TableHead key={header.id} className={cn(header.column.id === "select" && "w-12")}>
                          {header.isPlaceholder ? null : <table.FlexRender header={header} />}
                        </TableHead>
                      ))}
                    </TableRow>
                  ))}
                </TableHeader>
                <TableBody>
                  {rows.map((row) => (
                    <TableRow key={row.id} data-state={row.getIsSelected() ? "selected" : undefined}>
                      {row.getAllCells().map((cell) => (
                        <TableCell key={cell.id}>
                          <table.FlexRender cell={cell} />
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            {/* Phones: card rows */}
            <ul className="divide-y md:hidden">
              {rows.map((row) => {
                const lead = row.original
                return (
                  <li key={row.id} className={cn("flex items-start gap-3 px-5 py-4", row.getIsSelected() && "bg-accent")}>
                    <Checkbox
                      className="mt-3"
                      aria-label={`Select ${lead.fullName}`}
                      checked={row.getIsSelected()}
                      onCheckedChange={(v) => row.toggleSelected(v === true)}
                    />
                    <InitialsAvatar name={lead.fullName} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-foreground">{lead.fullName}</p>
                      <p className="truncate text-xs text-muted-foreground">{formatPhone(lead.phoneE164)}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                        <StageBadge stage={lead.stage} />
                        <FollowUp lead={lead} />
                      </div>
                    </div>
                    <Button variant="ghost" size="icon" aria-label={`More actions for ${lead.fullName}`}>
                      <EllipsisVerticalIcon />
                    </Button>
                  </li>
                )
              })}
            </ul>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t px-5 py-3 text-sm text-muted-foreground sm:px-7.5">
              <span className="tabular">
                {from}–{to} of {total}
              </span>
              <div className="flex items-center gap-2">
                <Button variant="ghost" size="sm" disabled={!table.getCanPreviousPage()} onClick={() => table.previousPage()}>
                  Previous
                </Button>
                <span className="tabular">
                  Page {pageIndex + 1} of {Math.max(1, table.getPageCount())}
                </span>
                <Button variant="ghost" size="sm" disabled={!table.getCanNextPage()} onClick={() => table.nextPage()}>
                  Next
                </Button>
              </div>
            </div>
          </>
        )}
      </Card>
    </Section>
  )
}
