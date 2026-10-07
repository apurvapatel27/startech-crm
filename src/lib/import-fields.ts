// CRM fields a vendor file can map to, with the header names each one is recognised by.

export const IMPORT_FIELDS = [
  { key: "full_name", label: "Full name", hint: "Or map First name and Last name" },
  { key: "first_name", label: "First name" },
  { key: "last_name", label: "Last name" },
  { key: "phone", label: "Phone", hint: "Any format; saved as +1XXXXXXXXXX" },
  { key: "email", label: "Email" },
  { key: "linkedin", label: "LinkedIn URL" },
  { key: "university", label: "University" },
  { key: "grad_date", label: "Graduation date" },
  { key: "target_role", label: "Target role" },
  { key: "visa_status", label: "Visa status" },
  { key: "call_status", label: "Call status", hint: "Sets the stage, like the Lead Desk migration" },
  { key: "notes", label: "Notes" },
] as const

export type ImportField = (typeof IMPORT_FIELDS)[number]["key"]

/** Column index per field; null when not mapped. */
export type Mapping = Record<ImportField, number | null>

const SYNONYMS: Record<ImportField, RegExp> = {
  full_name: /^(full ?name|name|candidate( name)?|contact( name)?|lead( name)?|student( name)?|person|prospect( name)?)$/,
  first_name: /^(first ?name|fname|given ?name|first)$/,
  last_name: /^(last ?name|lname|surname|family ?name|last)$/,
  phone: /^(phone|phone ?(number|no|#)?|mobile( number| no)?|cell( phone)?|contact ?(number|no)|telephone|tel|whats ?app|primary phone|number)$/,
  email: /^(e-?mail|e-?mail ?(address|id)|mail|email id)$/,
  linkedin: /^(linked ?in( url| profile| link)?|li ?(url|profile)|profile ?(url|link))$/,
  university: /^(university|college|school|institution|education|uni|university name|college name)$/,
  grad_date: /^(grad(uation)?( date| year)?|passing year|graduated|year of graduation|class of|grad yr)$/,
  target_role: /^(target ?role|role|job ?title|title|position|desired ?role|interest(ed in)?|course|program|domain|skill|technology)$/,
  visa_status: /^(visa( status| type)?|work ?(authorization|auth|permit)|immigration status|status of visa)$/,
  call_status: /^(call ?status|status|disposition|outcome|lead ?status|stage|call ?outcome|call ?result|result)$/,
  notes: /^(notes?|comments?|remarks?|feedback|description)$/,
}

const clean = (h: string) =>
  h
    .toLowerCase()
    .replace(/[_.\-/]+/g, " ")
    .replace(/[^a-z0-9 #]/g, "")
    .replace(/\s+/g, " ")
    .trim()

/** Best-guess mapping from the file's header row. Each column maps to at most one field. */
export function autoMap(headers: string[]): Mapping {
  const mapping = Object.fromEntries(IMPORT_FIELDS.map((f) => [f.key, null])) as Mapping
  const used = new Set<number>()
  for (const field of IMPORT_FIELDS) {
    const index = headers.findIndex((h, i) => !used.has(i) && SYNONYMS[field.key].test(clean(h)))
    if (index >= 0) {
      mapping[field.key] = index
      used.add(index)
    }
  }
  // Loose second pass for headers like "Student Phone Number" or "Personal Email".
  const loose: [ImportField, RegExp][] = [
    ["phone", /phone|mobile|cell/],
    ["email", /e-?mail/],
    ["linkedin", /linked ?in/],
    ["full_name", /\bname\b/],
  ]
  for (const [key, pattern] of loose) {
    if (mapping[key] !== null) continue
    if (key === "full_name" && (mapping.first_name !== null || mapping.last_name !== null)) continue
    const index = headers.findIndex((h, i) => !used.has(i) && pattern.test(clean(h)))
    if (index >= 0) {
      mapping[key] = index
      used.add(index)
    }
  }
  return mapping
}

export const hasName = (m: Mapping) => m.full_name !== null || m.first_name !== null || m.last_name !== null
export const hasContact = (m: Mapping) => m.phone !== null || m.email !== null

/** A normalised row, ready for the import_leads database function. */
export type CleanRow = {
  full_name: string
  phone_e164: string | null
  email: string | null
  linkedin_url: string | null
  university: string | null
  grad_date: string | null
  target_role: string | null
  visa_status: string | null
  market: "USA" | "Canada" | null
  timezone: string | null
  stage: string
  notes: string | null
  dnc: boolean
}

export type RowStatus = "new" | "existing" | "in_file" | "missing"

export type AnalyzedRow = {
  /** 1-based row number in the sheet, for messages. */
  line: number
  status: RowStatus
  /** Which value matched for duplicates ("phone", "email", "linkedin"). */
  match?: "phone" | "email" | "linkedin"
  reason?: string
  row: CleanRow
}
