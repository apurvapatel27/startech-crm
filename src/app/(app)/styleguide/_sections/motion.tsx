import { CheckIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { NavStates, SidebarDemo } from "../_components/motion-demo"
import { Group, Section, ThemePair } from "../_components/section"

const TIMING = [
  { what: "Nav hover: lift 2px, glow, icon nudge 2px", time: "300ms", ease: "bounce" },
  { what: "Press: shrink to 95%", time: "120ms", ease: "standard" },
  { what: "Release: back to 100%", time: "300ms", ease: "bounce" },
  { what: "Accent bar moves to the new page", time: "350ms", ease: "bounce" },
  { what: "Collapse to the 72px rail, page slides over", time: "350ms", ease: "bounce" },
  { what: "Labels fade and slide 8px", time: "200ms fade, 350ms slide", ease: "standard / bounce" },
  { what: "Phone drawer items enter", time: "280ms each, 30ms apart", ease: "bounce" },
]

export function MotionSection() {
  return (
    <Section
      id="motion"
      title="Motion"
      description="Flip7's bounce on the sidebar and buttons. Only transform and opacity animate, nothing runs longer than 500ms, and with reduced motion everything changes instantly."
    >
      <Group label="Nav item states" className="block w-full">
        <ThemePair>
          <NavStates />
        </ThemePair>
      </Group>

      <Group label="Live sidebar" note="Click items to move the accent bar; collapse to the rail." className="block w-full">
        <ThemePair>
          <SidebarDemo />
        </ThemePair>
      </Group>

      <Group label="Press" note="Hold a button down: it shrinks to 95%, then bounces back.">
        <Button>
          <CheckIcon /> Save
        </Button>
        <Button variant="outline">Cancel</Button>
        <Button variant="soft" tone="secondary">
          Log call
        </Button>
      </Group>

      <Group label="Timing" className="block w-full">
        <div className="overflow-x-auto">
          <table className="w-full min-w-md text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th className="py-2 pr-4 font-medium">Interaction</th>
                <th className="py-2 pr-4 font-medium">Duration</th>
                <th className="py-2 font-medium">Easing</th>
              </tr>
            </thead>
            <tbody>
              {TIMING.map((t) => (
                <tr key={t.what} className="border-b last:border-0">
                  <td className="py-2 pr-4 text-foreground">{t.what}</td>
                  <td className="py-2 pr-4 text-muted-foreground tabular">{t.time}</td>
                  <td className="py-2 text-muted-foreground">{t.ease}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          Bounce is cubic-bezier(0.34, 1.56, 0.64, 1); standard is cubic-bezier(0.4, 0, 0.2, 1).
        </p>
      </Group>
    </Section>
  )
}
