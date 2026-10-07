"use client"

import * as React from "react"
import Link from "next/link"
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core"
import { ArrowRightLeftIcon, EllipsisVerticalIcon } from "lucide-react"
import { toast } from "sonner"

import { useOpenLead } from "@/components/leads/lead-drawer"
import { KanbanCard, KanbanColumn } from "@/components/patterns/kanban"
import { StageDot } from "@/components/patterns/stage-badge"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { changeStage } from "@/app/(app)/leads/actions"
import type { BoardRow } from "@/lib/database.types"
import { ACTIVE_STAGES, EXIT_STAGES, STAGES, stageLabel, type StageKey } from "@/lib/stages"
import { cn } from "@/lib/utils"

type BoardProps = { rows: BoardRow[]; showOwner: boolean; perStage: number }

type Move = { id: string; to: StageKey }

export function Board({ rows, showOwner, perStage }: BoardProps) {
  const openLead = useOpenLead()
  const [now] = React.useState(() => new Date())
  const [activeId, setActiveId] = React.useState<string | null>(null)
  const [, startTransition] = React.useTransition()
  // Cards move columns at once; the server refresh then confirms (or the move is undone).
  const [items, applyMove] = React.useOptimistic(rows, (current, move: Move) =>
    current.map((r) => (r.id === move.id ? { ...r, stage: move.to, updated_at: new Date().toISOString() } : r)),
  )

  const totals = React.useMemo(() => {
    const t = new Map<StageKey, number>()
    for (const r of rows) t.set(r.stage, Number(r.stage_total))
    // Optimistic moves shift one card between counts.
    for (const r of items) {
      const original = rows.find((o) => o.id === r.id)
      if (original && original.stage !== r.stage) {
        t.set(original.stage, (t.get(original.stage) ?? 1) - 1)
        t.set(r.stage, (t.get(r.stage) ?? 0) + 1)
      }
    }
    return t
  }, [rows, items])

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
    useSensor(KeyboardSensor),
  )

  const move = (lead: BoardRow, to: StageKey) => {
    if (lead.stage === to) return
    const from = lead.stage
    startTransition(async () => {
      applyMove({ id: lead.id, to })
      const res = await changeStage({ leadIds: [lead.id], stage: to, source: "board" })
      if (!res.ok) return void toast.error(`Couldn't move ${lead.full_name}`, { description: res.error })
      toast.success(`${lead.full_name} → ${stageLabel(to)}`, {
        action: {
          label: "Undo",
          onClick: () =>
            startTransition(async () => {
              applyMove({ id: lead.id, to: from })
              const undo = await changeStage({ leadIds: [lead.id], stage: from, source: "board" })
              if (!undo.ok) toast.error("Couldn't undo", { description: undo.error })
            }),
        },
      })
    })
  }

  const onDragStart = (e: DragStartEvent) => setActiveId(String(e.active.id))
  const onDragEnd = (e: DragEndEvent) => {
    setActiveId(null)
    const lead = items.find((r) => r.id === e.active.id)
    const to = e.over?.id as StageKey | undefined
    if (lead && to && STAGES.includes(to)) move(lead, to)
  }
  const active = activeId ? items.find((r) => r.id === activeId) : null

  const column = (stage: StageKey) => {
    const cards = items.filter((r) => r.stage === stage)
    const total = totals.get(stage) ?? 0
    return (
      <DroppableColumn key={stage} stage={stage} count={total}>
        {cards.map((lead) => (
          <DraggableCard key={lead.id} lead={lead}>
            <KanbanCard
              lead={lead}
              now={now}
              showOwner={showOwner}
              dragging={activeId === lead.id}
              className={cn(activeId === lead.id && "opacity-40")}
              onOpen={() => openLead(lead.id)}
              actions={<MoveMenu lead={lead} onMove={(to) => move(lead, to)} />}
            />
          </DraggableCard>
        ))}
        {cards.length === 0 && (
          <p className="rounded-lg border border-dashed border-foreground/15 px-3 py-6 text-center text-xs text-muted-foreground">
            Drop a lead here
          </p>
        )}
        {total > cards.length && cards.length >= perStage && (
          <Link href={`/leads?stage=${stage}`} className="text-center text-xs text-primary-fg hover:underline">
            Showing {cards.length} of {total}. See all in All leads
          </Link>
        )}
      </DroppableColumn>
    )
  }

  return (
    <DndContext sensors={sensors} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={() => setActiveId(null)}>
      <div
        className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-4 overflow-x-auto px-4 pb-4 sm:-mx-6 sm:scroll-px-6 sm:px-6 lg:snap-none"
        data-testid="pipeline-board"
      >
        {ACTIVE_STAGES.map(column)}
        <div className="flex shrink-0 flex-col items-center justify-start gap-2 pt-4" aria-hidden="true">
          <span className="h-full w-px bg-border" />
        </div>
        <div className="flex shrink-0 flex-col gap-2">
          <p className="px-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Exits</p>
          <div className="flex gap-4">{EXIT_STAGES.map(column)}</div>
        </div>
      </div>
      <DragOverlay dropAnimation={null}>
        {active ? <KanbanCard lead={active} now={now} showOwner={showOwner} dragging className="w-64 cursor-grabbing" /> : null}
      </DragOverlay>
    </DndContext>
  )
}

function DroppableColumn({ stage, count, children }: { stage: StageKey; count: number; children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: stage })
  return (
    <KanbanColumn
      ref={setNodeRef}
      stage={stage}
      count={count}
      data-stage={stage}
      className={cn("transition-shadow", isOver && "ring-2 ring-brand ring-inset")}
    >
      {children}
    </KanbanColumn>
  )
}

function DraggableCard({ lead, children }: { lead: BoardRow; children: React.ReactNode }) {
  const { attributes, listeners, setNodeRef } = useDraggable({ id: lead.id })
  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      aria-roledescription="Draggable lead"
      aria-label={`${lead.full_name}, ${stageLabel(lead.stage)}. Press space to pick up, arrows to move.`}
      data-lead-id={lead.id}
      className="cursor-grab touch-manipulation rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring/40 active:cursor-grabbing"
    >
      {children}
    </div>
  )
}

// Phones and keyboard users move cards with this menu instead of dragging.
function MoveMenu({ lead, onMove }: { lead: BoardRow; onMove: (to: StageKey) => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          className="-mt-1 -mr-2"
          aria-label={`Move ${lead.full_name}`}
          onPointerDown={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
        >
          <EllipsisVerticalIcon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="flex items-center gap-2">
          <ArrowRightLeftIcon className="size-4" /> Move to
        </DropdownMenuLabel>
        <DropdownMenuRadioGroup value={lead.stage} onValueChange={(v) => onMove(v as StageKey)}>
          {STAGES.map((s) => (
            <DropdownMenuRadioItem key={s} value={s}>
              <StageDot stage={s} />
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
