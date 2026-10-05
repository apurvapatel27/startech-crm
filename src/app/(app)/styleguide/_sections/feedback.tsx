import { CircleCheckIcon, InboxIcon, InfoIcon, PhoneOffIcon, TriangleAlertIcon, UploadIcon } from "lucide-react"

import { EmptyState } from "@/components/patterns/empty-state"
import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { Skeleton } from "@/components/ui/skeleton"
import { Group, Section } from "../_components/section"

export function FeedbackSection() {
  return (
    <Section id="feedback" title="Alerts, empty states and loading" description="Soft alerts by default; filled and outlined for emphasis. Empty states sit centred inside their card.">
      <Group label="Soft" className="grid w-full gap-3 md:grid-cols-2">
        <Alert tone="info">
          <InfoIcon />
          <AlertTitle>Calling hours</AlertTitle>
          <AlertDescription>The queue only shows leads where it’s 9 am – 8 pm local time.</AlertDescription>
        </Alert>
        <Alert tone="success">
          <CircleCheckIcon />
          <AlertTitle>Import finished</AlertTitle>
          <AlertDescription>412 new leads added, 38 duplicates skipped.</AlertDescription>
        </Alert>
        <Alert tone="warning">
          <TriangleAlertIcon />
          <AlertTitle>14 rows have no phone number</AlertTitle>
          <AlertDescription>They will be imported as Bad data.</AlertDescription>
          <AlertAction>
            <Button size="sm" variant="ghost" tone="warning">
              Review rows
            </Button>
          </AlertAction>
        </Alert>
        <Alert tone="destructive">
          <PhoneOffIcon />
          <AlertTitle>Do not call</AlertTitle>
          <AlertDescription>This lead asked not to be contacted again.</AlertDescription>
        </Alert>
      </Group>

      <Group label="Filled and outlined" className="grid w-full gap-3 md:grid-cols-2">
        <Alert variant="filled" tone="primary">
          <InfoIcon />
          <AlertDescription>New leads were assigned to you.</AlertDescription>
        </Alert>
        <Alert variant="filled" tone="destructive">
          <TriangleAlertIcon />
          <AlertDescription>3 follow-ups are more than a day overdue.</AlertDescription>
        </Alert>
        <Alert variant="outlined" tone="success">
          <CircleCheckIcon />
          <AlertDescription>All caught up for today.</AlertDescription>
        </Alert>
        <Alert variant="outlined" tone="warning">
          <TriangleAlertIcon />
          <AlertDescription>Your Google session expires in 10 minutes.</AlertDescription>
        </Alert>
      </Group>

      <Group label="Empty states" className="grid w-full gap-6 md:grid-cols-2">
        <Card nested>
          <EmptyState
            icon={<CircleCheckIcon />}
            tone="success"
            title="No calls due right now"
            description="You're all caught up. Next follow-up is at 8:15 pm with Sneha Iyer."
          />
        </Card>
        <Card nested>
          <EmptyState
            icon={<InboxIcon />}
            title="No leads yet"
            description="Import a CSV or Excel file from your vendor to start calling."
            action={
              <Button>
                <UploadIcon /> Import leads
              </Button>
            }
          />
        </Card>
      </Group>

      <div className="grid gap-8 md:grid-cols-2">
        <Group label="Skeleton" className="flex-col items-stretch gap-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex items-center gap-3">
              <Skeleton className="size-10 rounded-full" />
              <div className="flex flex-1 flex-col gap-2">
                <Skeleton className="h-4 w-2/5" />
                <Skeleton className="h-3 w-3/5" />
              </div>
              <Skeleton className="h-8 w-20 rounded-pill" />
            </div>
          ))}
        </Group>
        <Group label="Progress" className="flex-col items-stretch gap-4">
          <div className="flex flex-col gap-2">
            <div className="flex justify-between text-sm">
              <span className="text-foreground">Importing leads.csv</span>
              <span className="text-muted-foreground tabular">64%</span>
            </div>
            <Progress value={64} />
          </div>
          <div className="flex flex-col gap-2">
            <div className="flex justify-between text-sm">
              <span className="text-foreground">Daily call target</span>
              <span className="text-muted-foreground tabular">46 / 60</span>
            </div>
            <Progress value={77} />
          </div>
        </Group>
      </div>
    </Section>
  )
}
