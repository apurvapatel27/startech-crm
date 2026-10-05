import { CalendarCheckIcon, PhoneIcon, PhoneMissedIcon, VoicemailIcon } from "lucide-react"

import { AvatarStack, InitialsAvatar } from "@/components/patterns/initials-avatar"
import { QueueRow } from "@/components/patterns/queue-row"
import { Timeline, TimelineItem } from "@/components/patterns/timeline"
import { Card, CardContent } from "@/components/ui/card"
import { formatDay, formatClock, formatDuration } from "@/lib/format"
import { calls, leads, SAMPLE_NOW, userById, users, OUTCOME_LABEL, type CallOutcome } from "@/lib/sample-data"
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
  const queue = [leads[0]!, leads[1]!, leads[4]!]
  const history = calls.filter((c) => c.leadId === "L-1002").reverse()

  return (
    <Section id="lists" title="Lists, avatars and timeline" description="The ranked call queue row, initials avatars (colour from a name hash) and the call history timeline.">
      <Group label="Call queue rows" note="Rank, local time, due chip, copy + call buttons, quick outcomes" className="block w-full">
        <Card nested>
          <CardContent className="px-2 pt-2 pb-2 first:pt-2 sm:px-3 sm:pt-3 sm:pb-3 sm:first:pt-3">
            <ul className="flex flex-col gap-1">
              {queue.map((lead, i) => (
                <QueueRow key={lead.id} rank={i + 1} lead={lead} now={SAMPLE_NOW} />
              ))}
            </ul>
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
