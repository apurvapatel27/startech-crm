"use client"

import { AlertTriangleIcon } from "lucide-react"

import { Field } from "@/components/patterns/field"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { hasContact, hasName, IMPORT_FIELDS, type ImportField, type Mapping } from "@/lib/import-fields"
import { nameColumnProblems, type NameStats } from "@/lib/import-row"
import { cn } from "@/lib/utils"

// The column matching used by Import and by Google Sheet sync: one picker per CRM field,
// and a preview of the first rows with the mapped columns highlighted.

const fieldFor = (mapping: Mapping) => {
  const usedBy = new Map<number, ImportField>()
  for (const f of IMPORT_FIELDS) if (mapping[f.key] !== null) usedBy.set(mapping[f.key]!, f.key)
  return usedBy
}

export function MappingFields({
  headers,
  preview,
  mapping,
  onChange,
  disabled,
  skipLabel = "Don't import",
  names,
  rows = 0,
  errors,
}: {
  headers: string[]
  preview: string[][]
  mapping: Mapping
  onChange: (m: Mapping) => void
  disabled?: boolean
  skipLabel?: string
  /** Name stats per column over all `rows` (Google Sheet sync); without them the name columns aren't checked. */
  names?: NameStats[]
  rows?: number
  /** Messages to show under fields, e.g. from a save the server refused. */
  errors?: Partial<Record<ImportField, string>>
}) {
  const nameOk = hasName(mapping)
  const contactOk = hasContact(mapping)
  const nameProblems = names ? nameColumnProblems(mapping, names, rows) : []
  const sample = (col: number) => preview.map((r) => r[col]).find((v) => v) ?? ""
  const usedBy = fieldFor(mapping)

  const set = (key: ImportField, col: number | null) => {
    const next = { ...mapping }
    // A column feeds one field; picking it here clears it elsewhere.
    if (col !== null) for (const f of IMPORT_FIELDS) if (next[f.key] === col) next[f.key] = null
    next[key] = col
    onChange(next)
  }

  return (
    <div className="flex flex-col gap-4">
      {(!nameOk || !contactOk) && (
        <Alert tone="warning">
          <AlertTriangleIcon />
          <AlertTitle>{!nameOk ? "Pick the name column" : "Pick a phone or email column"}</AlertTitle>
          <AlertDescription>Every lead needs a name and at least one of phone or email.</AlertDescription>
        </Alert>
      )}
      {nameProblems.map(({ field, column, reason }) => {
        const label = IMPORT_FIELDS.find((f) => f.key === field)!.label
        return (
          <Alert key={field} tone="warning" data-testid="name-column-warning">
            <AlertTriangleIcon />
            <AlertTitle>
              “{headers[column]}” doesn’t look like {field === "full_name" ? "names" : `${label.toLowerCase()}s`}
            </AlertTitle>
            <AlertDescription>
              {reason === "few"
                ? "Most of its rows aren’t a person’s name."
                : "The same few values repeat down the column, like a list or team name."}{" "}
              Pick the column with each person’s name for {label}, or set it to “{skipLabel}”.
            </AlertDescription>
          </Alert>
        )
      })}
      <div className="grid gap-x-6 gap-y-4 md:grid-cols-2" data-testid="column-mapping">
        {IMPORT_FIELDS.map((f) => {
          const col = mapping[f.key]
          const required = f.key === "full_name" ? !nameOk : f.key === "phone" || f.key === "email" ? !contactOk : false
          return (
            <Field
              key={f.key}
              label={f.label}
              htmlFor={`map-${f.key}`}
              error={errors?.[f.key]}
              hint={col !== null && sample(col) ? `e.g. ${sample(col).slice(0, 60)}` : "hint" in f ? f.hint : undefined}
            >
              <Select value={col === null ? "none" : String(col)} onValueChange={(v) => set(f.key, v === "none" ? null : Number(v))} disabled={disabled}>
                <SelectTrigger
                  id={`map-${f.key}`}
                  className={cn("w-full", required && "border-warning")}
                  aria-describedby={`map-${f.key}-message`}
                  aria-invalid={errors?.[f.key] ? true : undefined}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">{skipLabel}</SelectItem>
                  {headers.map((h, i) => (
                    <SelectItem key={i} value={String(i)}>
                      {h}
                      {usedBy.has(i) && usedBy.get(i) !== f.key ? <span className="text-muted-foreground"> (used)</span> : null}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          )
        })}
      </div>
    </div>
  )
}

export function MappingPreview({ headers, preview, mapping, testId = "file-preview" }: { headers: string[]; preview: string[][]; mapping: Mapping; testId?: string }) {
  const usedBy = fieldFor(mapping)
  return (
    <div className="overflow-x-auto" data-testid={testId}>
      <Table>
        <TableHeader>
          <TableRow>
            {headers.map((h, i) => (
              <TableHead key={i} className={cn("whitespace-nowrap", usedBy.has(i) && "text-primary-fg")}>
                {h}
                {usedBy.has(i) && (
                  <span className="block text-2xs font-normal text-muted-foreground">→ {IMPORT_FIELDS.find((f) => f.key === usedBy.get(i))?.label}</span>
                )}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {preview.map((r, ri) => (
            <TableRow key={ri}>
              {headers.map((_, ci) => (
                <TableCell key={ci} className={cn("max-w-56 truncate whitespace-nowrap", !usedBy.has(ci) && "text-muted-foreground")}>
                  {r[ci]}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
