// Demo content for the /styleguide page only (Admin-only). The CRM screens read Supabase.
// Phone numbers use the reserved fictional 555-01xx range; emails use example.com.

import type { StageKey } from "@/lib/stages"

export const SAMPLE_NOW = new Date("2026-10-06T19:30:00-04:00") // 7:30 pm ET, during the US calling shift

export type Role = "admin" | "manager" | "caller" | "viewer"

export type User = {
  id: string
  name: string
  email: string
  role: Role
  active: boolean
}

export type Vendor = {
  id: string
  name: string
  costPerLeadUsd: number
  contact: string
}

export type VisaStatus = "F-1 OPT" | "STEM OPT" | "H-1B" | "H-4 EAD" | "Green card" | "US citizen" | "PGWP" | "Canadian PR"

export type Lead = {
  id: string
  fullName: string
  phoneE164: string
  email: string
  linkedinUrl: string
  university: string
  gradDate: string
  targetRole: string
  visaStatus: VisaStatus
  market: "USA" | "Canada"
  timezone: string
  stage: StageKey
  ownerId: string | null
  vendorId: string
  attempts: number
  lastCalledAt: string | null
  nextFollowUpAt: string | null
  dnc: boolean
  createdAt: string
}

export type CallOutcome =
  | "no_answer"
  | "voicemail"
  | "call_back"
  | "interested"
  | "consultation_booked"
  | "not_interested"
  | "wrong_number"

export type Call = {
  id: string
  leadId: string
  userId: string
  startedAt: string
  durationSec: number
  outcome: CallOutcome
  note: string
}

export const ROLE_LABEL: Record<Role, string> = {
  admin: "Admin",
  manager: "Sales manager",
  caller: "Caller",
  viewer: "Viewer",
}

export const users: User[] = [
  { id: "u1", name: "Nikunj Suthar", email: "nikunj@startechcareer.com", role: "admin", active: true },
  { id: "u2", name: "Priya Sharma", email: "priya@startechcareer.com", role: "manager", active: true },
  { id: "u3", name: "Rahul Khanna", email: "rahul@startechcareer.com", role: "caller", active: true },
  { id: "u4", name: "Ayesha Siddiqui", email: "ayesha@startechcareer.com", role: "caller", active: true },
  { id: "u5", name: "Daniel Wilson", email: "daniel@startechcareer.com", role: "caller", active: true },
  { id: "u6", name: "Meghna Rao", email: "meghna@startechcareer.com", role: "caller", active: false },
  { id: "u7", name: "Andrew Collins", email: "andrew@partners.example.com", role: "viewer", active: true },
]

export const currentUser = users[1]

export const vendors: Vendor[] = [
  { id: "v1", name: "GradPipeline", costPerLeadUsd: 2.4, contact: "sales@gradpipeline.example.com" },
  { id: "v2", name: "CampusConnect Data", costPerLeadUsd: 3.1, contact: "accounts@campusconnect.example.com" },
  { id: "v3", name: "OPT Leads Co", costPerLeadUsd: 1.75, contact: "hello@optleads.example.com" },
  { id: "v4", name: "TalentList Pro", costPerLeadUsd: 4.5, contact: "team@talentlist.example.com" },
  { id: "v5", name: "NorthBridge Lists", costPerLeadUsd: 2.0, contact: "info@northbridge.example.com" },
]

type Seed = [
  name: string,
  area: string,
  university: string,
  role: string,
  visa: VisaStatus,
  stage: StageKey,
  owner: string | null,
  vendor: string,
  attempts: number,
  followUpHours: number | null,
]

// followUpHours: hours from SAMPLE_NOW (negative = overdue)
const seeds: Seed[] = [
  ["Aarav Patel", "617", "Northeastern University", "Data Analyst", "STEM OPT", "callback", "u3", "v1", 2, -20],
  ["Ananya Reddy", "972", "University of Texas at Dallas", "Software Engineer", "F-1 OPT", "interested", "u3", "v2", 3, -2],
  ["Emily Carter", "480", "Arizona State University", "Business Analyst", "US citizen", "new", "u3", "v4", 0, 0],
  ["Rohan Mehta", "408", "San Jose State University", "Java Full Stack Developer", "F-1 OPT", "attempting", "u3", "v3", 2, -1],
  ["Sneha Iyer", "201", "Stevens Institute of Technology", "Data Engineer", "STEM OPT", "consultation_booked", "u4", "v1", 3, 0.25],
  ["Jacob Miller", "312", "University of Illinois Chicago", "QA Automation Engineer", "US citizen", "attempting", "u4", "v4", 4, -3],
  ["Vikram Nair", "765", "Purdue University", "Machine Learning Engineer", "STEM OPT", "consultation_done", "u2", "v2", 4, 20],
  ["Priyanka Desai", "404", "Georgia State University", "Business Analyst", "H-4 EAD", "proposal_sent", "u2", "v1", 5, 26],
  ["Liam Tremblay", "416", "University of Toronto", "Cloud Engineer", "PGWP", "new", "u5", "v5", 0, 0],
  ["Karthik Subramanian", "646", "NYU Tandon School of Engineering", "DevOps Engineer", "F-1 OPT", "payment_pending", "u2", "v2", 5, 4],
  ["Olivia Johnson", "513", "University of Cincinnati", "Data Analyst", "US citizen", "nurture", "u5", "v4", 6, 24 * 30],
  ["Divya Menon", "979", "Texas A&M University", "Salesforce Developer", "STEM OPT", "enrolled", "u2", "v1", 4, null],
  ["Arjun Kapoor", "617", "Boston University", "Software Engineer", "F-1 OPT", "callback", "u4", "v3", 1, -0.5],
  ["Neha Gupta", "201", "Rutgers University", "Data Analyst", "H-4 EAD", "interested", "u4", "v2", 2, 1],
  ["Ethan Brooks", "480", "Arizona State University", "Cloud Engineer", "US citizen", "lost", "u3", "v4", 3, null],
  ["Chloe Gagnon", "514", "Concordia University", "QA Automation Engineer", "Canadian PR", "attempting", "u5", "v5", 1, -4],
  ["Siddharth Rao", "972", "University of Texas at Dallas", "Data Engineer", "STEM OPT", "new", null, "v3", 0, 0],
  ["Kavya Krishnan", "408", "Santa Clara University", "Machine Learning Engineer", "F-1 OPT", "new", null, "v1", 0, 0],
  ["Madison Hayes", "404", "Georgia Tech", "Business Analyst", "US citizen", "invalid", "u5", "v4", 2, null],
  ["Rahul Verma", "312", "Illinois Institute of Technology", "Java Full Stack Developer", "STEM OPT", "attempting", "u3", "v3", 3, -26],
  ["Ishita Banerjee", "646", "Pace University", "Data Analyst", "F-1 OPT", "consultation_booked", "u3", "v2", 2, 22],
  ["Tyler Bennett", "513", "University of Cincinnati", "DevOps Engineer", "Green card", "new", "u4", "v4", 0, 0],
  ["Aditya Joshi", "519", "University of Waterloo", "Software Engineer", "PGWP", "callback", "u5", "v5", 2, 2],
  ["Meera Pillai", "604", "University of British Columbia", "Data Engineer", "PGWP", "interested", "u5", "v5", 2, -6],
  ["Nikhil Chawla", "765", "Purdue University", "Cloud Engineer", "STEM OPT", "enrolled", "u2", "v2", 3, null],
  ["Hannah Clarke", "617", "Northeastern University", "QA Automation Engineer", "US citizen", "nurture", "u4", "v4", 6, 24 * 21],
  ["Pooja Shah", "201", "New Jersey Institute of Technology", "Salesforce Developer", "H-4 EAD", "proposal_sent", "u2", "v1", 4, -8],
  ["Harsh Agarwal", "979", "Texas A&M University", "Data Analyst", "F-1 OPT", "attempting", "u4", "v3", 5, 3],
  ["Ryan Mitchell", "972", "University of North Texas", "Software Engineer", "US citizen", "lost", "u3", "v4", 4, null],
  ["Tanvi Kulkarni", "408", "San Jose State University", "Business Analyst", "STEM OPT", "consultation_done", "u2", "v2", 4, 6],
  ["Sophia Turner", "480", "Grand Canyon University", "Data Analyst", "US citizen", "invalid", null, "v4", 1, null],
  ["Varun Bhatt", "416", "York University", "DevOps Engineer", "PGWP", "new", "u5", "v5", 0, 0],
  ["Lucas Reed", "312", "DePaul University", "Cloud Engineer", "US citizen", "attempting", "u3", "v4", 1, -2],
  ["Shruti Malhotra", "646", "Stony Brook University", "Machine Learning Engineer", "STEM OPT", "enrolled", "u2", "v1", 5, null],
  ["Abhishek Singh", "404", "Kennesaw State University", "Java Full Stack Developer", "F-1 OPT", "callback", "u3", "v3", 3, 18],
  ["Riya Choudhary", "617", "Northeastern University", "Data Engineer", "F-1 OPT", "new", "u3", "v1", 0, 0],
]

const AREA_TZ: Record<string, string> = {
  "617": "America/New_York", "201": "America/New_York", "646": "America/New_York", "404": "America/New_York",
  "513": "America/New_York", "765": "America/Indiana/Indianapolis", "312": "America/Chicago", "972": "America/Chicago",
  "979": "America/Chicago", "480": "America/Phoenix", "408": "America/Los_Angeles", "416": "America/Toronto",
  "519": "America/Toronto", "514": "America/Toronto", "604": "America/Vancouver",
}
const CANADA = new Set(["416", "519", "514", "604"])

const hoursFromNow = (h: number) => new Date(SAMPLE_NOW.getTime() + h * 3_600_000).toISOString()

export const leads: Lead[] = seeds.map((s, i) => {
  const [name, area, university, targetRole, visaStatus, stage, ownerId, vendorId, attempts, followUp] = s
  const [first, ...rest] = name.toLowerCase().split(" ")
  const last = rest.join("")
  const n = String(i).padStart(2, "0")
  return {
    id: `L-${1001 + i}`,
    fullName: name,
    phoneE164: `+1${area}55501${n}`,
    email: `${first}.${last}@example.com`,
    linkedinUrl: `https://www.linkedin.com/in/${first}-${last}-${(i * 7919) % 9000 + 1000}`,
    university,
    gradDate: ["May 2025", "Dec 2025", "May 2026", "Aug 2025", "Dec 2024"][i % 5],
    targetRole,
    visaStatus,
    market: CANADA.has(area) ? "Canada" : "USA",
    timezone: AREA_TZ[area],
    stage,
    ownerId,
    vendorId,
    attempts,
    lastCalledAt: attempts > 0 ? hoursFromNow(-(i % 6) * 13 - 3) : null,
    nextFollowUpAt: followUp === null ? null : hoursFromNow(followUp),
    dnc: false,
    createdAt: hoursFromNow(-24 * ((i % 12) + 1)),
  }
})

export const OUTCOME_LABEL: Record<CallOutcome, string> = {
  no_answer: "No answer",
  voicemail: "Left voicemail",
  call_back: "Call back",
  interested: "Interested",
  consultation_booked: "Consultation booked",
  not_interested: "Not interested",
  wrong_number: "Wrong number",
}

export const calls: Call[] = [
  { id: "c1", leadId: "L-1001", userId: "u3", startedAt: hoursFromNow(-44), durationSec: 0, outcome: "no_answer", note: "" },
  { id: "c2", leadId: "L-1001", userId: "u3", startedAt: hoursFromNow(-21), durationSec: 312, outcome: "call_back", note: "Finishing a contract role this week. Asked to call back Tuesday evening after 7 pm ET. Interested in the data analyst track." },
  { id: "c3", leadId: "L-1002", userId: "u3", startedAt: hoursFromNow(-50), durationSec: 41, outcome: "voicemail", note: "Left voicemail with callback number." },
  { id: "c4", leadId: "L-1002", userId: "u3", startedAt: hoursFromNow(-26), durationSec: 0, outcome: "no_answer", note: "" },
  { id: "c5", leadId: "L-1002", userId: "u3", startedAt: hoursFromNow(-3), durationSec: 486, outcome: "interested", note: "OPT ends in March, wants help with interview prep and resume. Comparing us with one other program. Send the plan comparison." },
]

export const userById = (id: string | null) => users.find((u) => u.id === id)
export const vendorById = (id: string) => vendors.find((v) => v.id === id)
export const leadById = (id: string) => leads.find((l) => l.id === id)

export const formatPhone = (e164: string) => {
  const d = e164.replace(/\D/g, "").slice(-10)
  return `+1 (${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`
}

/** Shapes a sample lead like a database row, for the shared queue and kanban patterns. */
export const asRow = (l: Lead) => ({
  id: l.id,
  full_name: l.fullName,
  phone_e164: l.phoneE164,
  university: l.university,
  visa_status: l.visaStatus,
  target_role: l.targetRole,
  timezone: l.timezone,
  stage: l.stage,
  attempts: l.attempts,
  next_follow_up_at: l.nextFollowUpAt,
  vendor_name: vendorById(l.vendorId)?.name ?? null,
  owner_name: userById(l.ownerId)?.name ?? null,
})
