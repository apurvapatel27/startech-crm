import {
  ArrowRightIcon,
  DownloadIcon,
  Loader2Icon,
  MessageCircleIcon,
  PencilIcon,
  PhoneIcon,
  PlusIcon,
  StarIcon,
  Trash2Icon,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import type { Tone } from "@/lib/tones"
import { Demo, Group, Section } from "../_components/section"

const VARIANTS = ["solid", "soft", "outline", "ghost"] as const
const TONE_DEMO: { tone: Tone; label: string }[] = [
  { tone: "primary", label: "Save" },
  { tone: "secondary", label: "Next" },
  { tone: "success", label: "Enroll" },
  { tone: "warning", label: "Snooze" },
  { tone: "destructive", label: "Delete" },
  { tone: "info", label: "Assign" },
  { tone: "neutral", label: "Cancel" },
]

// Simulated interaction states use the same utilities the real states apply.
const HOVER = "brightness-95 dark:brightness-110"
const FOCUS = "ring-2 ring-ring/40 ring-offset-2 ring-offset-background"

export function ButtonsSection() {
  return (
    <Section
      id="buttons"
      title="Buttons"
      description="Buttons use a 12px radius and Roboto 500, as on startechcareer.com; icon buttons are round. Coral, yellow, green and sky fills use dark text; teal, red and violet fills use white, so every label stays at 4.5:1."
    >
      <Group label="Variants × tones" className="flex-col items-stretch gap-3">
        {VARIANTS.map((variant) => (
          <div key={variant} className="flex flex-wrap items-center gap-3">
            <span className="w-14 text-xs text-muted-foreground">{variant}</span>
            {TONE_DEMO.map(({ tone, label }) => (
              <Button key={tone} variant={variant} tone={tone}>
                {label}
              </Button>
            ))}
          </div>
        ))}
        <div className="flex flex-wrap items-center gap-3">
          <span className="w-14 text-xs text-muted-foreground">link</span>
          <Button variant="link">View all leads</Button>
        </div>
      </Group>

      <Group label="States">
        <Demo label="Default">
          <Button>Log call</Button>
        </Demo>
        <Demo label="Hover">
          <Button className={HOVER}>Log call</Button>
        </Demo>
        <Demo label="Focus-visible">
          <Button className={FOCUS}>Log call</Button>
        </Demo>
        <Demo label="Loading">
          <Button disabled className="disabled:bg-primary disabled:text-primary-foreground disabled:opacity-80">
            <Loader2Icon className="animate-spin" /> Saving
          </Button>
        </Demo>
        <Demo label="Disabled">
          <Button disabled>Log call</Button>
        </Demo>
        <Demo label="Soft hover">
          <Button variant="soft" className={HOVER}>
            Export
          </Button>
        </Demo>
        <Demo label="Outline hover">
          <Button variant="outline" tone="primary" className="bg-primary-soft">
            Filters
          </Button>
        </Demo>
        <Demo label="Ghost hover">
          <Button variant="ghost" className="bg-accent text-foreground">
            Cancel
          </Button>
        </Demo>
      </Group>

      <Group label="Sizes and icons">
        <Button size="sm">
          <PlusIcon /> Small
        </Button>
        <Button>
          <PlusIcon /> Add lead
        </Button>
        <Button size="lg">
          Next step <ArrowRightIcon />
        </Button>
        <Button variant="outline" tone="primary">
          <DownloadIcon /> Export CSV
        </Button>
        <Button variant="soft" tone="destructive">
          <Trash2Icon /> Remove
        </Button>
      </Group>

      <Group label="Round icon buttons" note="Soft tint circles from the reference contact list; 28 / 34 / 40px">
        <Button variant="soft" size="icon-sm" aria-label="Edit">
          <PencilIcon />
        </Button>
        <Button variant="soft" size="icon" aria-label="Call">
          <PhoneIcon />
        </Button>
        <Button variant="soft" tone="success" size="icon" aria-label="Message">
          <MessageCircleIcon />
        </Button>
        <Button variant="soft" tone="warning" size="icon" aria-label="Star">
          <StarIcon />
        </Button>
        <Button variant="soft" tone="destructive" size="icon" aria-label="Delete">
          <Trash2Icon />
        </Button>
        <Button variant="ghost" size="icon" aria-label="Edit">
          <PencilIcon />
        </Button>
        <Button variant="soft" size="icon-lg" aria-label="Call">
          <PhoneIcon />
        </Button>
        <Button size="fab" aria-label="Add lead">
          <PlusIcon />
        </Button>
        <Button size="fab-sm" tone="secondary" aria-label="Add lead">
          <PlusIcon />
        </Button>
      </Group>

      <Group label="Toggle groups">
        <ToggleGroup type="single" defaultValue="today" variant="outline" spacing={0}>
          <ToggleGroupItem value="today">Today</ToggleGroupItem>
          <ToggleGroupItem value="week">This week</ToggleGroupItem>
          <ToggleGroupItem value="month">This month</ToggleGroupItem>
        </ToggleGroup>
        <ToggleGroup type="multiple" defaultValue={["usa"]}>
          <ToggleGroupItem value="usa">USA</ToggleGroupItem>
          <ToggleGroupItem value="canada">Canada</ToggleGroupItem>
        </ToggleGroup>
      </Group>
    </Section>
  )
}
