"use client"

import * as React from "react"
import {
  ArrowRightLeftIcon,
  BanIcon,
  CalendarCheckIcon,
  HistoryIcon,
  InfoIcon,
  LoaderCircleIcon,
  NotebookPenIcon,
  PencilIcon,
  PhoneIcon,
  PhoneMissedIcon,
  PlayIcon,
  Trash2Icon,
  UserPlusIcon,
  VoicemailIcon,
} from "lucide-react"
import { toast } from "sonner"

import { CopyButton } from "@/components/patterns/copy-button"
import { EmptyState } from "@/components/patterns/empty-state"
import { Field } from "@/components/patterns/field"
import { InitialsAvatar, Person } from "@/components/patterns/initials-avatar"
import { ViewLinkedInButton } from "@/components/patterns/linkedin"
import { StageBadge, StageDot } from "@/components/patterns/stage-badge"
import { Timeline, TimelineItem } from "@/components/patterns/timeline"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { CallButton } from "@/components/zoom/call-button"
import { assignLeads, changeStage, deleteLeads, updateLead } from "@/app/(app)/leads/actions"
import type { CallOutcome } from "@/lib/database.types"
import { formatClock, formatDay, formatDuration, followUpLabel, zoneLabel } from "@/lib/format"
import type { Caller, LeadBundle } from "@/lib/lead-detail"
import { OUTCOME_LABEL, OUTCOME_TONE } from "@/lib/outcomes"
import { formatPhone } from "@/lib/phone"
import { allowed, ROLE_LABEL, type Role } from "@/lib/roles"
import { STAGES, stageLabel, type StageKey } from "@/lib/stages"
import type { Tone } from "@/lib/tones"
import { cn } from "@/lib/utils"
import { FollowUpPicker, fromLocalInput, toLocalInput } from "./follow-up-picker"
import { LogCallDialog } from "./log-call-dialog"
import { LogCallForm } from "./log-call-form"

type LeadPanelProps = {
  bundle: LeadBundle
  role: Role
  userId: string
  callers: Caller[]
  /** Called after any change so the parent can reload the lead. */
  onChanged: () => void
  /** Called after the lead is deleted. */
  onDeleted?: () => void
  className?: string
}

const OUTCOME_ICON: Partial<Record<CallOutcome, React.ReactNode>> = {
  no_answer: <PhoneMissedIcon />,
  busy: <PhoneMissedIcon />,
  voicemail: <VoicemailIcon />,
  consultation_booked: <CalendarCheckIcon />,
  wrong_number: <PhoneMissedIcon />,
  do_not_call: <BanIcon />,
}

export function LeadPanel({ bundle, role, userId, callers, onChanged, onDeleted, className }: LeadPanelProps) {
  const { lead } = bundle
  const ownLead = lead.owner_id === userId
  const canEdit = allowed(role, "editLeads") && (role !== "career_advisor" || ownLead)
  const canSeeHistory = allowed(role, "seeCallHistory")
  const [tab, setTab] = React.useState("details")
  const [editing, setEditing] = React.useState(false)
  const now = new Date()

  return (
    <div className={cn("flex min-h-0 flex-col", className)}>
      <div className="flex items-start gap-3">
        <InitialsAvatar name={lead.full_name} size="lg" />
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-heading text-lg font-bold text-foreground" data-testid="lead-name">
            {lead.full_name}
          </h2>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <StageBadge stage={lead.stage} />
            {lead.dnc && (
              <Badge shape="chip" tone="destructive">
                <BanIcon className="size-3.5" /> Do not call
              </Badge>
            )}
            <span className="text-xs text-muted-foreground">
              {lead.owner ? (
                <span className="inline-flex items-center gap-1.5">
                  Advisor: <Person name={lead.owner.full_name} avatarPath={lead.owner.avatar_path} />
                </span>
              ) : (
                "Unassigned"
              )}
            </span>
          </div>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <ViewLinkedInButton url={lead.linkedin_url} className="flex-1 sm:flex-none" />
        {canEdit && <CallButton lead={lead} size="full" tone="success" className="flex-1 sm:flex-none" />}
      </div>

      {canSeeHistory ? (
        <Tabs value={tab} onValueChange={setTab} className="mt-4 min-h-0 flex-1 gap-4">
          <TabsList>
            <TabsTrigger value="details">
              <InfoIcon /> Details
            </TabsTrigger>
            {canEdit && (
              <TabsTrigger value="log">
                <NotebookPenIcon /> Log call
              </TabsTrigger>
            )}
            <TabsTrigger value="history">
              <HistoryIcon /> History
              <span className="text-xs tabular">{bundle.calls.length}</span>
            </TabsTrigger>
          </TabsList>
          <TabsContent value="details">
            {editing ? (
              <EditLead bundle={bundle} onDone={(changed) => (setEditing(false), changed && onChanged())} />
            ) : (
              <Details bundle={bundle} now={now} onEdit={canEdit ? () => setEditing(true) : undefined} />
            )}
            {!editing && (
              <LeadControls bundle={bundle} role={role} canEdit={canEdit} callers={callers} onChanged={onChanged} onDeleted={onDeleted} />
            )}
          </TabsContent>
          {canEdit && (
            <TabsContent value="log">
              <LogCallForm
                lead={lead}
                onDone={() => {
                  onChanged()
                  setTab("history")
                }}
              />
            </TabsContent>
          )}
          <TabsContent value="history">
            <History bundle={bundle} now={now} canLog={canEdit} onChanged={onChanged} />
          </TabsContent>
        </Tabs>
      ) : (
        <div className="mt-6">
          <Details bundle={bundle} now={now} />
          <p className="mt-6 rounded-lg bg-muted px-4 py-3 text-sm text-muted-foreground">
            Read-only. Lead gen specialists see the leads they imported, without call history.
          </p>
        </div>
      )}
    </div>
  )
}

function Detail({ label, value, copy, className }: { label: string; value: React.ReactNode; copy?: string | null; className?: string }) {
  return (
    <div className={cn("min-w-0", className)}>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="flex min-h-7 items-center gap-1">
        <span className="truncate text-base font-semibold text-foreground">{value || "—"}</span>
        {copy && <CopyButton value={copy} label={label.toLowerCase()} />}
      </dd>
    </div>
  )
}

function Details({ bundle, now, onEdit }: { bundle: LeadBundle; now: Date; onEdit?: () => void }) {
  const { lead } = bundle
  const tz = lead.timezone ?? undefined
  return (
    <div>
      {onEdit && (
        <div className="-mt-1 mb-2 flex justify-end">
          <Button variant="ghost" tone="primary" size="sm" onClick={onEdit}>
            <PencilIcon /> Edit details
          </Button>
        </div>
      )}
      <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
        <Detail label="Phone" value={formatPhone(lead.phone_e164)} copy={lead.phone_e164 ? formatPhone(lead.phone_e164) : null} />
        <Detail label="Email" value={lead.email} copy={lead.email} />
        <Detail
          label="LinkedIn"
          value={
            lead.linkedin_url ? (
              <a href={lead.linkedin_url} target="_blank" rel="noreferrer" className="text-primary-fg hover:underline">
                {lead.linkedin_url.replace(/^https?:\/\/(www\.)?linkedin\.com\//, "")}
              </a>
            ) : null
          }
        />
        <Detail label="Local time" value={tz ? `${formatClock(now, tz)} ${zoneLabel(tz)}` : null} />
        <Detail label="University" value={lead.university} />
        <Detail label="Graduated" value={lead.grad_date} />
        <Detail label="Target role" value={lead.target_role} />
        <Detail label="Visa" value={lead.visa_status} />
        <Detail label="Market" value={lead.market} />
        <Detail label="Attempts" value={String(lead.attempts)} />
        <Detail label="Next follow-up" value={lead.next_follow_up_at ? followUpLabel(lead.next_follow_up_at, now, tz) : "None"} />
        <Detail label="Last called" value={lead.last_called_at ? `${formatDay(lead.last_called_at, now)}, ${formatClock(lead.last_called_at)} ET` : "Never"} />
        <Detail label="Vendor" value={lead.vendor?.name} />
        <Detail label="List" value={lead.batch?.list_name} />
        <Detail label="Imported" value={`${formatDay(lead.created_at, now)}${lead.importer ? ` by ${lead.importer.full_name}` : ""}`} />
      </dl>
      {lead.notes && (
        <div className="mt-5">
          <p className="text-xs text-muted-foreground">Notes</p>
          <p className="mt-1 text-sm whitespace-pre-wrap text-foreground">{lead.notes}</p>
        </div>
      )}
    </div>
  )
}

function LeadControls({
  bundle,
  role,
  canEdit,
  callers,
  onChanged,
  onDeleted,
}: {
  bundle: LeadBundle
  role: Role
  canEdit: boolean
  callers: Caller[]
  onChanged: () => void
  onDeleted?: () => void
}) {
  const { lead } = bundle
  const [pending, startTransition] = React.useTransition()
  const canAssign = allowed(role, "assign")
  const canDelete = allowed(role, "deleteLeads")
  if (!canEdit && !canAssign && !canDelete) return null

  const act = (fn: () => Promise<{ ok: boolean; error?: string }>, success: string) =>
    startTransition(async () => {
      const res = await fn()
      if (!res.ok) toast.error("Couldn't save", { description: res.error })
      else {
        toast.success(success)
        onChanged()
      }
    })

  return (
    <div className="mt-6 grid gap-4 border-t pt-5 sm:grid-cols-2" aria-busy={pending || undefined}>
      {canEdit && (
        <Field label="Stage" htmlFor="lead-stage">
          <Select
            value={lead.stage}
            disabled={pending}
            onValueChange={(v) => act(() => changeStage({ leadIds: [lead.id], stage: v as StageKey }), `Moved to ${stageLabel(v as StageKey)}`)}
          >
            <SelectTrigger id="lead-stage">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {STAGES.map((s) => (
                <SelectItem key={s} value={s}>
                  <StageDot stage={s} />
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      )}
      {canAssign && (
        <Field label="Advisor" htmlFor="lead-owner">
          <Select
            value={lead.owner_id ?? "none"}
            disabled={pending}
            onValueChange={(v) =>
              act(
                () => assignLeads({ leadIds: [lead.id], ownerId: v === "none" ? null : v }),
                v === "none" ? "Moved to Unassigned" : `Assigned to ${callers.find((c) => c.id === v)?.full_name}`,
              )
            }
          >
            <SelectTrigger id="lead-owner">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Unassigned</SelectItem>
              {lead.owner_id && !callers.some((c) => c.id === lead.owner_id) && (
                <SelectItem value={lead.owner_id} disabled>
                  {lead.owner?.full_name ?? "Former user"} (inactive)
                </SelectItem>
              )}
              {callers.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.full_name} <span className="text-muted-foreground">· {ROLE_LABEL[c.role]}</span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      )}
      {canEdit && (
        <label className="flex items-center justify-between gap-3 rounded-lg border px-4 py-3 sm:col-span-2">
          <span>
            <span className="block text-sm font-medium text-foreground">Do not call</span>
            <span className="block text-xs text-muted-foreground">Removes the lead from every call queue.</span>
          </span>
          <Switch
            checked={lead.dnc}
            disabled={pending}
            onCheckedChange={(dnc) => act(() => updateLead({ ...editable(bundle), dnc }), dnc ? "Marked do not call" : "Back in the call queue")}
          />
        </label>
      )}
      {canDelete && <DeleteLead name={lead.full_name} id={lead.id} onDeleted={onDeleted} />}
    </div>
  )
}

function DeleteLead({ id, name, onDeleted }: { id: string; name: string; onDeleted?: () => void }) {
  const [pending, startTransition] = React.useTransition()
  const [open, setOpen] = React.useState(false)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="soft" tone="destructive" className="justify-self-start sm:col-span-2">
          <Trash2Icon /> Delete lead
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-110">
        <DialogHeader>
          <DialogTitle>Delete {name}?</DialogTitle>
          <DialogDescription>Their call history is deleted too. The deletion is recorded in the audit log. This can&apos;t be undone.</DialogDescription>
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
            onClick={() =>
              startTransition(async () => {
                const res = await deleteLeads({ leadIds: [id] })
                if (!res.ok) return void toast.error("Couldn't delete", { description: res.error })
                toast.success(`${name} deleted`)
                setOpen(false)
                onDeleted?.()
              })
            }
          >
            {pending && <LoaderCircleIcon className="animate-spin" />} Delete lead
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Current values in the shape updateLead expects. */
function editable({ lead }: LeadBundle) {
  return {
    id: lead.id,
    full_name: lead.full_name,
    phone: lead.phone_e164,
    email: lead.email,
    linkedin_url: lead.linkedin_url,
    university: lead.university,
    grad_date: lead.grad_date,
    target_role: lead.target_role,
    visa_status: lead.visa_status,
    market: lead.market,
    timezone: lead.timezone,
    next_follow_up_at: lead.next_follow_up_at,
    notes: lead.notes,
  }
}

const TEXT_FIELDS = [
  ["full_name", "Full name"],
  ["phone", "Phone"],
  ["email", "Email"],
  ["linkedin_url", "LinkedIn URL"],
  ["university", "University"],
  ["grad_date", "Graduated"],
  ["target_role", "Target role"],
  ["visa_status", "Visa status"],
] as const

function EditLead({ bundle, onDone }: { bundle: LeadBundle; onDone: (changed: boolean) => void }) {
  const [values, setValues] = React.useState(() => ({
    ...editable(bundle),
    phone: bundle.lead.phone_e164 ? formatPhone(bundle.lead.phone_e164) : "",
  }))
  const [followUp, setFollowUp] = React.useState(toLocalInput(bundle.lead.next_follow_up_at))
  const [error, setError] = React.useState<string | null>(null)
  const [pending, startTransition] = React.useTransition()
  const set = (key: string, value: string | null) => setValues((v) => ({ ...v, [key]: value }))

  const save = (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    startTransition(async () => {
      const res = await updateLead({ ...values, next_follow_up_at: fromLocalInput(followUp) })
      if (!res.ok) return setError(res.error)
      toast.success("Lead saved")
      onDone(true)
    })
  }

  return (
    <form onSubmit={save} className="grid grid-cols-1 gap-4 sm:grid-cols-2" noValidate>
      {TEXT_FIELDS.map(([key, label]) => (
        <Field key={key} label={label} htmlFor={`edit-${key}`} optional={key !== "full_name"}>
          <Input
            id={`edit-${key}`}
            value={values[key] ?? ""}
            onChange={(e) => set(key, e.target.value)}
            type={key === "email" ? "email" : key === "phone" ? "tel" : "text"}
            required={key === "full_name"}
          />
        </Field>
      ))}
      <Field label="Market" htmlFor="edit-market">
        <Select value={values.market ?? "auto"} onValueChange={(v) => set("market", v === "auto" ? null : v)}>
          <SelectTrigger id="edit-market">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="auto">From phone number</SelectItem>
            <SelectItem value="USA">USA</SelectItem>
            <SelectItem value="Canada">Canada</SelectItem>
          </SelectContent>
        </Select>
      </Field>
      <Field label="Next follow-up" htmlFor="edit-follow" optional className="sm:col-span-2">
        <FollowUpPicker id="edit-follow" value={followUp} onChange={setFollowUp} timeZone={values.timezone} />
      </Field>
      <Field label="Notes" htmlFor="edit-notes" optional className="sm:col-span-2">
        <Textarea id="edit-notes" rows={4} value={values.notes ?? ""} onChange={(e) => set("notes", e.target.value)} />
      </Field>
      {error && (
        <p role="alert" className="text-sm text-destructive-fg sm:col-span-2">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2 sm:col-span-2">
        <Button type="button" variant="soft" tone="destructive" onClick={() => onDone(false)} disabled={pending}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending}>
          {pending && <LoaderCircleIcon className="animate-spin" />} Save
        </Button>
      </div>
    </form>
  )
}

type Event =
  | {
      kind: "call"
      at: string
      id: string
      tone: Tone
      icon: React.ReactNode
      title: string
      meta: React.ReactNode
      note?: string
      actions: React.ReactNode
    }
  | { kind: "stage"; at: string; id: string; tone: Tone; icon: React.ReactNode; title: string; meta: React.ReactNode }

const SOURCE_LABEL: Record<string, string> = {
  import: "imported",
  call: "after a call",
  board: "on the pipeline",
  bulk: "bulk change",
  assign: "assignment",
  edit: "edited",
}

/** Joins the non-empty parts with middle dots. */
function dots(parts: React.ReactNode[]) {
  return parts
    .filter(Boolean)
    .map((p, i) => (
      <React.Fragment key={i}>
        {i > 0 && " · "}
        {p}
      </React.Fragment>
    ))
}

function History({ bundle, now, canLog, onChanged }: { bundle: LeadBundle; now: Date; canLog: boolean; onChanged: () => void }) {
  // A Zoom call saved without an outcome yet.
  const [logging, setLogging] = React.useState<{ callId: string; durationSec: number | null } | null>(null)
  const events: Event[] = [
    ...bundle.calls.map<Event>((c) => ({
      kind: "call",
      at: c.started_at,
      id: `c-${c.id}`,
      tone: c.outcome ? OUTCOME_TONE[c.outcome] : "warning",
      icon: (c.outcome && OUTCOME_ICON[c.outcome]) ?? <PhoneIcon />,
      title: c.outcome ? OUTCOME_LABEL[c.outcome] : "Zoom call · outcome not logged",
      meta: dots([
        `${formatDay(c.started_at, now)}, ${formatClock(c.started_at)} ET`,
        c.user && <Person name={c.user.full_name} avatarPath={c.user.avatar_path} />,
        c.duration_sec ? formatDuration(c.duration_sec) : null,
        c.source !== "crm" && c.outcome ? "Zoom" : null,
        c.stage_after && c.stage_before !== c.stage_after ? `→ ${stageLabel(c.stage_after)}` : null,
      ]),
      note: c.note ?? undefined,
      actions:
        (!c.outcome && canLog) || c.recording_url ? (
          <>
            {!c.outcome && canLog && (
              <Button variant="soft" tone="warning" size="sm" onClick={() => setLogging({ callId: c.id, durationSec: c.duration_sec })}>
                <NotebookPenIcon /> Log outcome
              </Button>
            )}
            {c.recording_url && (
              <Button asChild variant="soft" tone="neutral" size="sm">
                <a href={`/api/zoom/recording/${c.id}`} target="_blank" rel="noreferrer">
                  <PlayIcon /> Play recording
                </a>
              </Button>
            )}
          </>
        ) : null,
    })),
    // Stage changes caused by a call are already shown on the call.
    ...bundle.history
      .filter((h) => h.source !== "call")
      .map<Event>((h) => ({
        kind: "stage",
        at: h.changed_at,
        id: `s-${h.id}`,
        tone: "neutral",
        icon: <ArrowRightLeftIcon />,
        title: h.from_stage ? `${stageLabel(h.from_stage)} → ${stageLabel(h.to_stage)}` : `Added as ${stageLabel(h.to_stage)}`,
        meta: dots([
          `${formatDay(h.changed_at, now)}, ${formatClock(h.changed_at)} ET`,
          h.user && <Person name={h.user.full_name} avatarPath={h.user.avatar_path} />,
          SOURCE_LABEL[h.source] ?? h.source,
        ]),
      })),
  ].sort((a, b) => b.at.localeCompare(a.at))

  if (events.length === 0) {
    return <EmptyState icon={<UserPlusIcon />} title="No history yet" description="Calls and stage changes appear here." />
  }

  return (
    <>
      <Timeline data-testid="lead-history">
        {events.map((e) => (
          <TimelineItem key={e.id} tone={e.tone} icon={e.icon} title={e.title} meta={e.meta} note={e.kind === "call" ? e.note : undefined}>
            {e.kind === "call" && e.actions}
          </TimelineItem>
        ))}
      </Timeline>
      <LogCallDialog
        lead={logging ? bundle.lead : null}
        callId={logging?.callId}
        callSummary={logging ? `${logging.durationSec ? formatDuration(logging.durationSec) : "The"} call is saved from Zoom.` : undefined}
        onOpenChange={(o) => !o && setLogging(null)}
        onDone={onChanged}
      />
    </>
  )
}
