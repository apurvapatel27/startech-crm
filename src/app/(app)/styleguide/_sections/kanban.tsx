import { KanbanCard, KanbanColumn } from "@/components/patterns/kanban"
import { leads, SAMPLE_NOW, vendorById } from "@/lib/sample-data"
import type { StageKey } from "@/lib/stages"
import { Section } from "../_components/section"

const COLUMNS: StageKey[] = ["callback", "interested", "consultation_booked", "enrolled", "nurture"]

export function KanbanSection() {
  return (
    <Section id="kanban" title="Pipeline board" description="Tinted columns per stage; white cards with the follow-up date and a solid vendor tag. The second card shows the drag state. Scrolls sideways with snap on phones.">
      <div className="-mx-5 flex snap-x snap-mandatory scroll-px-5 gap-4 overflow-x-auto px-5 pb-2 scrollbar-none sm:-mx-7.5 sm:scroll-px-7.5 sm:px-7.5">
        {COLUMNS.map((stage) => {
          const items = leads.filter((l) => l.stage === stage).slice(0, 3)
          return (
            <KanbanColumn key={stage} stage={stage} count={items.length}>
              {items.map((lead, i) => (
                <KanbanCard
                  key={lead.id}
                  lead={lead}
                  now={SAMPLE_NOW}
                  vendorName={vendorById(lead.vendorId)?.name}
                  dragging={stage === "interested" && i === 1}
                />
              ))}
            </KanbanColumn>
          )
        })}
      </div>
    </Section>
  )
}
