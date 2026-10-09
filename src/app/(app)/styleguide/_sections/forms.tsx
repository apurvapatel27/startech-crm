"use client"

import * as React from "react"
import { MailIcon, PhoneIcon, SearchIcon } from "lucide-react"

import { CopyButton } from "@/components/patterns/copy-button"
import { Field } from "@/components/patterns/field"
import { StageDot } from "@/components/patterns/stage-badge"
import { Calendar } from "@/components/ui/calendar"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from "@/components/ui/input-group"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { SAMPLE_NOW } from "@/app/(app)/styleguide/_components/sample-data"
import { ACTIVE_STAGES, EXIT_STAGES } from "@/lib/stages"
import { Group, Section } from "../_components/section"

export function FormsSection() {
  const [date, setDate] = React.useState<Date | undefined>(new Date(2026, 9, 8))

  return (
    <Section
      id="forms"
      title="Form controls"
      description="44px fields with the theme's radius, 1px border that turns to the theme accent on focus. Labels 14/600 above, helper text 12px below."
    >
      <Group label="Text input states" className="grid w-full items-start gap-5 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="Full name" htmlFor="sg-name">
          <Input id="sg-name" placeholder="e.g. Ananya Reddy" />
        </Field>
        <Field label="Full name" htmlFor="sg-name-filled" hint="Filled">
          <Input id="sg-name-filled" defaultValue="Ananya Reddy" />
        </Field>
        <Field label="University" htmlFor="sg-focus" hint="Focused (simulated)">
          <Input id="sg-focus" defaultValue="Northeastern University" className="border-brand ring-1 ring-brand ring-inset" />
        </Field>
        <Field label="Phone" htmlFor="sg-invalid" error="Enter a US or Canada number, e.g. +1 617 555 0123.">
          <Input id="sg-invalid" defaultValue="617-55" aria-invalid aria-describedby="sg-invalid-message" />
        </Field>
        <Field label="Email" htmlFor="sg-success" success="Looks good. No duplicate found.">
          <Input id="sg-success" defaultValue="ananya.reddy@example.com" data-state="success" />
        </Field>
        <Field label="Lead ID" htmlFor="sg-readonly" hint="Read-only">
          <Input id="sg-readonly" defaultValue="L-1002" readOnly />
        </Field>
        <Field label="Vendor" htmlFor="sg-disabled" hint="Disabled">
          <Input id="sg-disabled" defaultValue="CampusConnect Data" disabled />
        </Field>
        <Field label="LinkedIn" htmlFor="sg-optional" optional>
          <Input id="sg-optional" placeholder="https://www.linkedin.com/in/…" />
        </Field>
      </Group>

      <Group label="Input groups" className="grid w-full items-start gap-5 sm:grid-cols-2 lg:grid-cols-3">
        <InputGroup>
          <InputGroupAddon>
            <SearchIcon />
          </InputGroupAddon>
          <InputGroupInput placeholder="Search name, phone, email…" aria-label="Search leads" />
        </InputGroup>
        <InputGroup>
          <InputGroupAddon>
            <PhoneIcon />
            <InputGroupText>+1</InputGroupText>
          </InputGroupAddon>
          <InputGroupInput defaultValue="(617) 555-0100" aria-label="Phone" />
          <InputGroupAddon align="inline-end">
            <CopyButton value="+16175550100" label="phone" />
          </InputGroupAddon>
        </InputGroup>
        <InputGroup>
          <InputGroupAddon>
            <MailIcon />
          </InputGroupAddon>
          <InputGroupInput defaultValue="aarav.patel@example.com" aria-label="Email" />
          <InputGroupAddon align="inline-end">
            <CopyButton value="aarav.patel@example.com" label="email" />
          </InputGroupAddon>
        </InputGroup>
      </Group>

      <div className="grid gap-8 lg:grid-cols-2">
        <div className="flex flex-col gap-5">
          <Field label="Stage" htmlFor="sg-stage">
            <Select defaultValue="interested">
              <SelectTrigger id="sg-stage" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectLabel>Active</SelectLabel>
                  {ACTIVE_STAGES.map((s) => (
                    <SelectItem key={s} value={s}>
                      <StageDot stage={s} />
                    </SelectItem>
                  ))}
                </SelectGroup>
                <SelectSeparator />
                <SelectGroup>
                  <SelectLabel>Exits</SelectLabel>
                  {EXIT_STAGES.map((s) => (
                    <SelectItem key={s} value={s}>
                      <StageDot stage={s} />
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </Field>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Owner" htmlFor="sg-owner">
              <Select>
                <SelectTrigger id="sg-owner" className="w-full">
                  <SelectValue placeholder="Unassigned" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="u3">Rahul Khanna</SelectItem>
                  <SelectItem value="u4">Ayesha Siddiqui</SelectItem>
                  <SelectItem value="u5">Daniel Wilson</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label="Market" htmlFor="sg-market" hint="Small trigger (36px) for filter bars">
              <Select defaultValue="usa">
                <SelectTrigger id="sg-market" size="sm" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="usa">USA</SelectItem>
                  <SelectItem value="canada">Canada</SelectItem>
                </SelectContent>
              </Select>
            </Field>
          </div>
          <Field label="Call notes" htmlFor="sg-notes" hint="Shown in the call history timeline.">
            <Textarea id="sg-notes" placeholder="What did they say? Next step?" />
          </Field>
        </div>

        <div className="flex flex-wrap gap-x-12 gap-y-8">
          <div className="flex flex-col gap-6">
            <div className="flex flex-col gap-3">
              <p className="text-sm font-semibold text-foreground">Checkbox</p>
              <Label className="font-normal">
                <Checkbox /> Do not call (DNC)
              </Label>
              <Label className="font-normal">
                <Checkbox defaultChecked /> Send follow-up email
              </Label>
              <Label className="font-normal">
                <Checkbox checked="indeterminate" /> Select all on page
              </Label>
              <Label className="font-normal text-muted-foreground">
                <Checkbox disabled /> Disabled
              </Label>
              <Label className="font-normal text-muted-foreground">
                <Checkbox disabled defaultChecked /> Disabled checked
              </Label>
            </div>
            <div className="flex flex-col gap-3">
              <p className="text-sm font-semibold text-foreground">Radio</p>
              <RadioGroup defaultValue="usa">
                <Label className="font-normal">
                  <RadioGroupItem value="usa" /> USA
                </Label>
                <Label className="font-normal">
                  <RadioGroupItem value="canada" /> Canada
                </Label>
                <Label className="font-normal text-muted-foreground">
                  <RadioGroupItem value="other" disabled /> Other (disabled)
                </Label>
              </RadioGroup>
            </div>
            <div className="flex flex-col gap-3">
              <p className="text-sm font-semibold text-foreground">Switch</p>
              <Label className="font-normal">
                <Switch defaultChecked /> Active user
              </Label>
              <Label className="font-normal">
                <Switch /> Email digests
              </Label>
              <Label className="font-normal text-muted-foreground">
                <Switch disabled /> Disabled
              </Label>
            </div>
          </div>
          <div className="flex flex-col gap-3">
            <p className="text-sm font-semibold text-foreground">Follow-up date</p>
            <Calendar
              mode="single"
              selected={date}
              onSelect={setDate}
              defaultMonth={new Date(2026, 9, 1)}
              today={SAMPLE_NOW}
              className="w-fit rounded-lg border"
            />
          </div>
        </div>
      </div>
    </Section>
  )
}
