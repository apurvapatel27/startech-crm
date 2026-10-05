import { HistoryIcon, NotebookPenIcon, PhoneCallIcon, UserRoundIcon } from "lucide-react"

import { Stepper } from "@/components/patterns/stepper"
import { Badge } from "@/components/ui/badge"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Group, Section } from "../_components/section"

const IMPORT_STEPS = [{ label: "Upload file" }, { label: "Map columns" }, { label: "Review duplicates" }, { label: "Done" }]

export function NavigationSection() {
  return (
    <Section id="navigation" title="Navigation" description="Line tabs with a 2px brand underline, segmented pill switch, breadcrumb, pagination and the import stepper.">
      <Group label="Line tabs · lead drawer" className="block w-full">
        <Tabs defaultValue="log">
          <TabsList>
            <TabsTrigger value="details">
              <UserRoundIcon /> Details
            </TabsTrigger>
            <TabsTrigger value="log">
              <NotebookPenIcon /> Log call
            </TabsTrigger>
            <TabsTrigger value="history">
              <HistoryIcon /> History
              <Badge shape="count" tone="primary">
                5
              </Badge>
            </TabsTrigger>
            <TabsTrigger value="calls" disabled>
              <PhoneCallIcon /> Recordings
            </TabsTrigger>
          </TabsList>
          <TabsContent value="details" className="pt-4 text-sm text-muted-foreground">
            Contact details and editable fields.
          </TabsContent>
          <TabsContent value="log" className="pt-4 text-sm text-muted-foreground">
            Outcome chips, notes and the follow-up date.
          </TabsContent>
          <TabsContent value="history" className="pt-4 text-sm text-muted-foreground">
            Call history timeline.
          </TabsContent>
        </Tabs>
      </Group>

      <div className="grid gap-8 lg:grid-cols-2">
        <Group label="Segmented tabs · saved views">
          <Tabs defaultValue="mine">
            <TabsList variant="segment">
              <TabsTrigger value="mine">My leads</TabsTrigger>
              <TabsTrigger value="unassigned">Unassigned</TabsTrigger>
              <TabsTrigger value="all">All</TabsTrigger>
            </TabsList>
          </Tabs>
        </Group>

        <Group label="Breadcrumb">
          <Breadcrumb>
            <BreadcrumbList>
              <BreadcrumbItem>
                <BreadcrumbLink href="/calls">Home</BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbLink href="/leads">All leads</BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbPage>Ananya Reddy</BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
        </Group>
      </div>

      <Group label="Pagination">
        <Pagination className="mx-0 w-auto justify-start">
          <PaginationContent>
            <PaginationItem>
              <PaginationPrevious href="#table" />
            </PaginationItem>
            <PaginationItem>
              <PaginationLink href="#table">1</PaginationLink>
            </PaginationItem>
            <PaginationItem>
              <PaginationLink href="#table" isActive>
                2
              </PaginationLink>
            </PaginationItem>
            <PaginationItem>
              <PaginationLink href="#table">3</PaginationLink>
            </PaginationItem>
            <PaginationItem>
              <PaginationEllipsis />
            </PaginationItem>
            <PaginationItem>
              <PaginationNext href="#table" />
            </PaginationItem>
          </PaginationContent>
        </Pagination>
      </Group>

      <Group label="Stepper · import wizard" className="block w-full">
        <Stepper steps={IMPORT_STEPS} current={1} />
      </Group>
    </Section>
  )
}
