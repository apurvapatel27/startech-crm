import { CalendarCheckIcon, PhoneIcon, PhoneMissedIcon, VoicemailIcon } from "lucide-react"

import { AvatarStack, InitialsAvatar } from "@/components/patterns/initials-avatar"
import { DemoQueue } from "../_components/demo-queue"
import { Timeline, TimelineItem } from "@/components/patterns/timeline"
import { Card, CardContent } from "@/components/ui/card"
import { formatDay, formatClock, formatDuration } from "@/lib/format"
import { calls, SAMPLE_NOW, userById, users, OUTCOME_LABEL, type CallOutcome } from "@/app/(app)/styleguide/_components/sample-data"
import type { Tone } from "@/lib/tones"
import { Group, Section } from "../_components/section"

const OUTCOME_STYLE: Record<CallOutcome, { tone: Tone; icon: React.ReactNode }> = {
  no_answer: { tone: "neutral", icon: <PhoneMissedIcon /> },
  voicemail: { tone: "secondary", icon: <VoicemailIcon /> },
  call_back: { tone: "warning", icon: <PhoneIcon /> },
  interested: { tone: "success", icon: <PhoneIcon /> },
  consultation_booked: { tone: "indigo", icon: <CalendarCheckIcon /> },
  not_interested: { tone: "destructive", icon: <PhoneIcon /> },
  wrong_number: { tone: "neutral", icon: <PhoneMissedIcon /> },
}

export function DataDisplaySection() {
  const history = calls.filter((c) => c.leadId === "L-1002").reverse()

  return (
    <Section id="lists" title="Lists, avatars and timeline" description="The ranked call queue row, initials avatars (colour from a name hash) and the call history timeline.">
      <Group label="Call queue rows" note="Rank, local time, due chip, copy + call buttons, quick outcomes" className="block w-full">
        <Card nested>
          <CardContent className="px-2 pt-2 pb-2 first:pt-2 sm:px-3 sm:pt-3 sm:pb-3 sm:first:pt-3">
            <DemoQueue />
          </CardContent>
        </Card>
      </Group>

      <div className="grid gap-8 lg:grid-cols-2">
        <Group label="Avatars">
          <InitialsAvatar name="Priya Sharma" size="sm" />
          <InitialsAvatar name="Rahul Khanna" online />
          <InitialsAvatar name="Emily Carter" size="lg" />
          <InitialsAvatar name="Karthik Subramanian" size="xl" />
          <AvatarStack names={users.map((u) => u.name)} />
        </Group>

        <Group label="Call history" className="block w-full">
          <Timeline>
            {history.map((c) => {
              const style = OUTCOME_STYLE[c.outcome]
              return (
                <TimelineItem
                  key={c.id}
                  tone={style.tone}
                  icon={style.icon}
                  title={OUTCOME_LABEL[c.outcome]}
                  meta={`${formatDay(c.startedAt, SAMPLE_NOW)} · ${formatClock(c.startedAt)} ET · ${userById(c.userId)?.name} · ${formatDuration(c.durationSec)}`}
                  note={c.note || undefined}
                />
              )
            })}
          </Timeline>
        </Group>
      </div>
    </Section>
  )
}
