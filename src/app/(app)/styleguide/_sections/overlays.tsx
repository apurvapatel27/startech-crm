"use client"

import * as React from "react"
import { toast } from "sonner"
import { ArchiveIcon, FilterIcon, InfoIcon, MailIcon, PencilIcon, PhoneIcon, StarIcon, Trash2Icon, UserPlusIcon } from "lucide-react"

import { CopyButton } from "@/components/patterns/copy-button"
import { Field } from "@/components/patterns/field"
import { InitialsAvatar } from "@/components/patterns/initials-avatar"
import { StageBadge, StageDot } from "@/components/patterns/stage-badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { formatPhone, leads, vendorById } from "@/app/(app)/styleguide/_components/sample-data"
import { STAGES, type StageKey } from "@/lib/stages"
import { Group, Section } from "../_components/section"

const lead = leads[1]!

function Detail({ label, value, copy }: { label: string; value: string; copy?: string }) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-muted-foreground">{label}</p>
      <div className="flex items-center gap-1">
        <p className="truncate text-base font-semibold text-foreground">{value}</p>
        {copy && <CopyButton value={copy} label={label.toLowerCase()} />}
      </div>
    </div>
  )
}

export function OverlaysSection() {
  const [stage, setStage] = React.useState<StageKey>(lead.stage)

  return (
    <Section
      id="overlays"
      title="Overlays and toasts"
      description="Dialogs are centred on desktop and slide up as bottom sheets on phones. The lead drawer is a 560px right sheet (full width on phones)."
    >
      <Group label="Dialog and sheet">
        <Dialog>
          <DialogTrigger asChild>
            <Button>Add vendor</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Add vendor</DialogTitle>
              <DialogDescription>Vendors appear in the import wizard and in vendor ROI reports.</DialogDescription>
            </DialogHeader>
            <DialogBody className="flex flex-col gap-4">
              <Field label="Vendor name" htmlFor="dlg-vendor">
                <Input id="dlg-vendor" placeholder="e.g. GradPipeline" />
              </Field>
              <Field label="Cost per lead (USD)" htmlFor="dlg-cost" hint="Used to calculate cost per enrollment.">
                <Input id="dlg-cost" inputMode="decimal" placeholder="2.50" />
              </Field>
            </DialogBody>
            <DialogFooter>
              <DialogClose asChild>
                <Button onClick={() => toast.success("Vendor added", { description: "GradPipeline is ready for imports." })}>
                  Save vendor
                </Button>
              </DialogClose>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog>
          <DialogTrigger asChild>
            <Button variant="soft" tone="destructive">
              <Trash2Icon /> Delete lead
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-110">
            <DialogHeader>
              <DialogTitle>Delete {lead.fullName}?</DialogTitle>
              <DialogDescription>Their call history is deleted too. This can’t be undone.</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <DialogClose asChild>
                <Button tone="destructive">Delete lead</Button>
              </DialogClose>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Sheet>
          <SheetTrigger asChild>
            <Button variant="outline" tone="primary">
              Open lead drawer
            </Button>
          </SheetTrigger>
          <SheetContent>
            <SheetHeader className="flex-row items-center justify-start gap-3">
              <InitialsAvatar name={lead.fullName} size="lg" />
              <div className="min-w-0">
                <SheetTitle>{lead.fullName}</SheetTitle>
                <SheetDescription className="mt-0.5 flex items-center gap-2">
                  <StageBadge stage={stage} /> {lead.id}
                </SheetDescription>
              </div>
            </SheetHeader>
            <SheetBody className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <Detail label="Phone" value={formatPhone(lead.phoneE164)} copy={lead.phoneE164} />
              <Detail label="Email" value={lead.email} copy={lead.email} />
              <Detail label="University" value={lead.university} />
              <Detail label="Graduated" value={lead.gradDate} />
              <Detail label="Target role" value={lead.targetRole} />
              <Detail label="Visa" value={lead.visaStatus} />
              <Detail label="Vendor" value={vendorById(lead.vendorId)?.name ?? "—"} />
              <Detail label="Attempts" value={String(lead.attempts)} />
            </SheetBody>
            <SheetFooter className="flex-row justify-end gap-2">
              <Button variant="soft" tone="success" asChild>
                <a href={`tel:${lead.phoneE164}`}>
                  <PhoneIcon /> Call
                </a>
              </Button>
              <Button>Log call</Button>
            </SheetFooter>
          </SheetContent>
        </Sheet>
      </Group>

      <Group label="Dropdown, popover, tooltip">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline">Lead actions</Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuLabel>{lead.fullName}</DropdownMenuLabel>
            <DropdownMenuItem>
              <PencilIcon /> Edit details
            </DropdownMenuItem>
            <DropdownMenuItem>
              <UserPlusIcon /> Assign to…
            </DropdownMenuItem>
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>
                <StarIcon /> Change stage
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent>
                <DropdownMenuRadioGroup value={stage} onValueChange={(v) => setStage(v as StageKey)}>
                  {STAGES.map((s) => (
                    <DropdownMenuRadioItem key={s} value={s}>
                      <StageDot stage={s} />
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            <DropdownMenuItem>
              <MailIcon /> Copy email
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem>
              <ArchiveIcon /> Mark as bad data
            </DropdownMenuItem>
            <DropdownMenuItem variant="destructive">
              <Trash2Icon /> Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline">
              <FilterIcon /> Filters
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-64">
            <p className="mb-3 text-sm font-semibold text-foreground">Market</p>
            <div className="flex flex-col gap-2.5">
              <Label className="font-normal">
                <Checkbox defaultChecked /> USA
              </Label>
              <Label className="font-normal">
                <Checkbox defaultChecked /> Canada
              </Label>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="ghost" size="sm">
                Reset
              </Button>
              <Button size="sm">Apply</Button>
            </div>
          </PopoverContent>
        </Popover>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="soft" size="icon" aria-label="About warm leads">
              <InfoIcon />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Call back + Interested + Consultation booked</TooltipContent>
        </Tooltip>
      </Group>

      <Group label="Toasts" note="Bottom-right, 4 seconds">
        <Button variant="soft" tone="success" onClick={() => toast.success("Call logged", { description: "Ananya Reddy moved to Interested." })}>
          Success
        </Button>
        <Button variant="soft" onClick={() => toast.info("Lead reassigned", { description: "Rohan Mehta is now with Ayesha Siddiqui." })}>
          Info
        </Button>
        <Button variant="soft" tone="warning" onClick={() => toast.warning("12 duplicates skipped", { description: "Matched by phone number." })}>
          Warning
        </Button>
        <Button variant="soft" tone="destructive" onClick={() => toast.error("Couldn't save", { description: "Check your connection and try again." })}>
          Error
        </Button>
        <Button
          variant="soft"
          tone="neutral"
          onClick={() =>
            toast("Stage changed to Not interested", {
              action: { label: "Undo", onClick: () => toast.success("Stage restored") },
            })
          }
        >
          With undo
        </Button>
      </Group>
    </Section>
  )
}
