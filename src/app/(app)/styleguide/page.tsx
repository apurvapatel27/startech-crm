import type { Metadata } from "next"

import { PageHeader } from "@/components/shell/page-header"
import { Button } from "@/components/ui/button"
import { BadgesSection } from "./_sections/badges"
import { ButtonsSection } from "./_sections/buttons"
import { CardsSection } from "./_sections/cards"
import { ChartsSection } from "./_sections/charts"
import { DataDisplaySection } from "./_sections/data-display"
import { FeedbackSection } from "./_sections/feedback"
import { FormsSection } from "./_sections/forms"
import { FoundationsSection } from "./_sections/foundations"
import { KanbanSection } from "./_sections/kanban"
import { MotionSection } from "./_sections/motion"
import { NavigationSection } from "./_sections/navigation"
import { OverlaysSection } from "./_sections/overlays"
import { TableSection } from "./_sections/table"

export const metadata: Metadata = { title: "Styleguide" }

const TOC = [
  { id: "foundations", label: "Foundations" },
  { id: "buttons", label: "Buttons" },
  { id: "badges", label: "Badges" },
  { id: "forms", label: "Forms" },
  { id: "cards", label: "Cards" },
  { id: "table", label: "Table" },
  { id: "navigation", label: "Navigation" },
  { id: "motion", label: "Motion" },
  { id: "overlays", label: "Overlays" },
  { id: "feedback", label: "Feedback" },
  { id: "lists", label: "Lists" },
  { id: "charts", label: "Charts" },
  { id: "kanban", label: "Pipeline" },
]

export default function StyleguidePage() {
  return (
    <>
      <PageHeader
        title="Styleguide"
        breadcrumbs={[{ label: "Home", href: "/calls" }, { label: "Styleguide" }]}
        stats={[
          { label: "Components", value: "34", tone: "primary", data: [4, 6, 5, 8, 7, 9, 8, 10] },
          { label: "Contrast pairs", value: "116", tone: "secondary", data: [6, 7, 7, 8, 9, 9, 10, 10] },
        ]}
      />
      <nav aria-label="Styleguide sections" className="-mx-4 mb-6 flex gap-2 overflow-x-auto px-4 pb-1 scrollbar-none sm:mx-0 sm:flex-wrap sm:px-0">
        {TOC.map((s) => (
          <Button key={s.id} asChild variant="soft" tone="neutral" size="sm" className="bg-card shadow-card">
            <a href={`#${s.id}`}>{s.label}</a>
          </Button>
        ))}
      </nav>
      <div className="flex flex-col gap-6">
        <FoundationsSection />
        <ButtonsSection />
        <BadgesSection />
        <FormsSection />
        <CardsSection />
        <TableSection />
        <NavigationSection />
        <MotionSection />
        <OverlaysSection />
        <FeedbackSection />
        <DataDisplaySection />
        <ChartsSection />
        <KanbanSection />
      </div>
    </>
  )
}
