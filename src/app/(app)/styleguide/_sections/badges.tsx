import { ArrowDownIcon, ArrowUpIcon } from "lucide-react"

import { StageBadge, StageDot } from "@/components/patterns/stage-badge"
import { Badge } from "@/components/ui/badge"
import { ACTIVE_STAGES, EXIT_STAGES } from "@/lib/stages"
import type { Tone } from "@/lib/tones"
import { Group, Section } from "../_components/section"

const TONES: Tone[] = ["primary", "secondary", "success", "warning", "destructive", "info", "teal", "indigo", "orange", "neutral"]

export function BadgesSection() {
  return (
    <Section
      id="badges"
      title="Badges and stage chips"
      description="Tinted chips use darker same-hue text (≥4.5:1). Each active stage has its own hue; exits use quiet tones so active leads stand out."
    >
      <Group label="Active stages" note="Stored as keys (new, attempting, callback…), shown as labels">
        {ACTIVE_STAGES.map((s) => (
          <StageBadge key={s} stage={s} />
        ))}
      </Group>
      <Group label="Exit stages">
        {EXIT_STAGES.map((s) => (
          <StageBadge key={s} stage={s} />
        ))}
      </Group>
      <Group label="Stage chip variants" note="With dot for dense tables; small on kanban cards; dot legend">
        <StageBadge stage="interested" dot />
        <StageBadge stage="payment_pending" dot />
        <StageBadge stage="nurture" dot />
        <StageBadge stage="callback" size="sm" />
        <StageBadge stage="enrolled" size="sm" />
        <StageDot stage="consultation_booked" className="text-sm" />
        <StageDot stage="lost" className="text-sm" />
      </Group>

      <Group label="Metric chips · soft">
        {TONES.map((t) => (
          <Badge key={t} tone={t}>
            {t}
          </Badge>
        ))}
      </Group>
      <Group label="Metric chips · with trend">
        <Badge tone="success">
          <ArrowUpIcon /> 12%
        </Badge>
        <Badge tone="destructive">
          <ArrowDownIcon /> 4%
        </Badge>
        <Badge tone="primary">25%</Badge>
      </Group>
      <Group label="Solid and outline">
        {TONES.slice(0, 6).map((t) => (
          <Badge key={t} variant="solid" tone={t}>
            {t}
          </Badge>
        ))}
        {TONES.slice(0, 4).map((t) => (
          <Badge key={`o-${t}`} variant="outline" tone={t}>
            {t}
          </Badge>
        ))}
      </Group>
      <Group label="Status, tag and count shapes">
        <Badge shape="status" tone="success">
          Active
        </Badge>
        <Badge shape="status" tone="neutral">
          Inactive
        </Badge>
        <Badge shape="status" tone="warning">
          Invited
        </Badge>
        <Badge shape="tag" variant="solid" tone="primary">
          GradPipeline
        </Badge>
        <Badge shape="tag" variant="solid" tone="destructive">
          Overdue
        </Badge>
        <Badge shape="tag" variant="soft" tone="neutral">
          DNC
        </Badge>
        <Badge shape="count" variant="solid" tone="primary">
          9
        </Badge>
        <Badge shape="count" variant="solid" tone="destructive">
          3
        </Badge>
        <Badge shape="count" tone="secondary">
          12
        </Badge>
      </Group>
    </Section>
  )
}
