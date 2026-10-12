import { z } from "zod"

import { IMPORT_FIELDS, type ImportField } from "../import-fields"

// What the Google Sheet connect and edit forms send, checked on the server. Every field comes in;
// those left as "Don't sync" are "" (or missing) and are dropped, so a saved mapping only names
// mapped columns. Problems come back as a plain message plus the id of the control to highlight.

const fieldKeys = IMPORT_FIELDS.map((f) => f.key) as [ImportField, ...ImportField[]]
const label = (key: string) => IMPORT_FIELDS.find((f) => f.key === key)?.label ?? key

export const tabInput = z.object({ spreadsheetId: z.string().regex(/^[A-Za-z0-9_-]{20,100}$/), sheetId: z.number().int().min(0) })

const savedMapping = z
  .partialRecord(z.enum(fieldKeys), z.string().trim().max(200).optional())
  .transform((m) => Object.fromEntries(Object.entries(m).filter(([, v]) => v)) as Partial<Record<ImportField, string>>)
  .refine((m) => m.full_name || m.first_name || m.last_name, { message: "Full name: pick the column with each person's name.", path: ["full_name"] })
  .refine((m) => m.phone || m.email, { message: "Phone or Email: pick at least one of them.", path: ["phone"] })

export const syncInput = z.object({
  mapping: savedMapping,
  vendorId: z.union([z.string().uuid(), z.literal("").transform(() => null)]).nullable(),
  listName: z.string().trim().min(1).max(120),
})

export type FormProblem = { error: string; field: string }

/** The first problem, worded for people, with the id of the control it's about. */
export function formProblem(error: z.ZodError): FormProblem {
  const issue = error.issues[0]
  const [top, key] = (issue?.path ?? []).map(String)
  if (top === "mapping") {
    const field = key && fieldKeys.includes(key as ImportField) ? key : "full_name"
    return {
      field: `map-${field}`,
      error: issue?.code === "custom" ? issue.message : `${label(field)}: pick a column from the sheet, or set it to "Don't sync".`,
    }
  }
  if (top === "vendorId") return { field: "sync-vendor", error: "Vendor: pick or add the vendor this sheet comes from." }
  if (top === "listName") return { field: "sync-list", error: "List name: give the list a name (up to 120 characters)." }
  if (top === "sheetId" || top === "spreadsheetId") return { field: "sheet-tab", error: "Tab: pick the tab to sync." }
  return { field: "", error: "Check the form and try again." }
}

export function parseForm<S extends z.ZodType>(schema: S, input: unknown): { ok: true; data: z.output<S> } | ({ ok: false } & FormProblem) {
  const res = schema.safeParse(input)
  return res.success ? { ok: true, data: res.data } : { ok: false, ...formProblem(res.error) }
}
