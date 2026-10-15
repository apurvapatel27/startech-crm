import { createHmac } from "node:crypto"

import { expect, test, type Page } from "@playwright/test"

import { dialCheck } from "../../src/lib/dialing"
import { parseZoomDuration, ZOOM_EMBED_URL } from "../../src/lib/zoom/embed"
import { parseZoomCallEvent, signZoomRequest, urlValidation, verifyZoomSignature } from "../../src/lib/zoom/webhook"
import { adminClient, authFile, signIn, state, USERS } from "./helpers"

// Zoom Phone. The dialing rules and Zoom's payloads are tested directly; the docked phone with a
// stand-in for the Smart Embed (Zoom's real one needs a signed-in Zoom Phone user and the desktop
// app); and the webhook route with requests signed like Zoom's.

const WEBHOOK_SECRET = process.env.ZOOM_WEBHOOK_SECRET_TOKEN

test.describe("Zoom dialing rules and payloads", () => {
  const ny = (iso: string) => new Date(iso) // Times below are UTC; New York is UTC-4 in October.

  test("blocks no number, Do Not Call, and outside 8 am to 9 pm in the lead's time", () => {
    const lead = { phone_e164: "+16175550177", dnc: false, timezone: "America/New_York" }
    expect(dialCheck({ ...lead, phone_e164: null }, ny("2026-10-08T16:00:00Z"))).toMatchObject({ ok: false, code: "no_phone" })
    expect(dialCheck({ ...lead, dnc: true }, ny("2026-10-08T16:00:00Z"))).toMatchObject({ ok: false, code: "dnc", reason: "This lead is on the Do Not Call list." })
    expect(dialCheck(lead, ny("2026-10-08T11:59:00Z"))).toMatchObject({ ok: false, code: "hours" }) // 7:59 am
    expect(dialCheck(lead, ny("2026-10-08T12:00:00Z"))).toMatchObject({ ok: true }) // 8:00 am
    expect(dialCheck(lead, ny("2026-10-09T00:59:00Z"))).toMatchObject({ ok: true }) // 8:59 pm
    const late = dialCheck(lead, ny("2026-10-09T01:00:00Z")) // 9:00 pm
    expect(late).toMatchObject({ ok: false, code: "hours" })
    expect(!late.ok && late.reason).toMatch(/^It's 9:00 pm ET for this lead\. Calls are allowed 8 am to 9 pm their time\.$/)
    // No saved zone: from the area code (415 is Pacific). 8:30 am in Boston is 5:30 am there.
    expect(dialCheck({ ...lead, timezone: null, phone_e164: "+14155550100" }, ny("2026-10-08T12:30:00Z"))).toMatchObject({ ok: false, code: "hours" })
  })

  test("reads Zoom's call lengths", () => {
    expect([125, "125", "2:05", "01:02:05", "", "x", null].map(parseZoomDuration)).toEqual([125, 125, 125, 3725, null, null, null])
  })

  test("signs and checks webhook requests like Zoom", () => {
    const now = 1_760_000_000_000
    const ts = String(now / 1000)
    const body = '{"event":"phone.callee_call_log_completed"}'
    const signature = signZoomRequest("s3cret", ts, body)
    expect(signature).toBe(`v0=${createHmac("sha256", "s3cret").update(`v0:${ts}:${body}`).digest("hex")}`)
    expect(verifyZoomSignature({ secret: "s3cret", timestamp: ts, signature, body, now })).toBe(true)
    expect(verifyZoomSignature({ secret: "other", timestamp: ts, signature, body, now })).toBe(false)
    expect(verifyZoomSignature({ secret: "s3cret", timestamp: ts, signature, body: body + " ", now })).toBe(false)
    expect(verifyZoomSignature({ secret: "s3cret", timestamp: ts, signature, body, now: now + 10 * 60_000 })).toBe(false)
    expect(verifyZoomSignature({ secret: "", timestamp: ts, signature, body, now })).toBe(false)
    expect(urlValidation("s3cret", "abc")).toEqual({ plainToken: "abc", encryptedToken: createHmac("sha256", "s3cret").update("abc").digest("hex") })
  })

  test("reads calls from Zoom Phone webhook events", () => {
    const history = parseZoomCallEvent({
      event: "phone.caller_call_history_completed",
      payload: {
        account_id: "acc",
        object: {
          user_id: "zu-1",
          call_logs: [
            {
              call_id: "7300000000000000001",
              direction: "outbound",
              caller_email: "Priya@StarTech.example",
              callee_number: "+16175550177",
              start_time: "2026-10-08T15:00:00Z",
              duration: 95,
            },
          ],
        },
      },
    })
    expect(history).toEqual([
      {
        zoomCallId: "7300000000000000001",
        direction: "outbound",
        externalNumber: "+16175550177",
        startedAt: "2026-10-08T15:00:00Z",
        durationSec: 95,
        recordingUrl: null,
        zoomUserId: "zu-1",
        userEmail: "priya@startech.example",
      },
    ])

    const inbound = parseZoomCallEvent({
      event: "phone.callee_call_log_completed",
      payload: { object: { call_logs: [{ id: "log-2", caller_number: "6175550177", date_time: "2026-10-08T16:00:00Z", duration: 12 }] } },
    })
    expect(inbound[0]).toMatchObject({ zoomCallId: "log-2", direction: "inbound", externalNumber: "6175550177", durationSec: 12 })

    const recording = parseZoomCallEvent({
      event: "phone.recording_completed",
      payload: {
        object: {
          recordings: [
            {
              call_id: "7300000000000000001",
              direction: "outbound",
              callee_number: "+16175550177",
              date_time: "2026-10-08T15:00:00Z",
              download_url: "https://zoom.us/v2/phone/recording/download/abc",
              owner: { type: "user", id: "zu-1" },
            },
          ],
        },
      },
    })
    expect(recording[0]).toMatchObject({ zoomCallId: "7300000000000000001", recordingUrl: "https://zoom.us/v2/phone/recording/download/abc", zoomUserId: "zu-1" })

    expect(parseZoomCallEvent({ event: "meeting.started", payload: { object: { id: "1" } } })).toEqual([])
  })
})

// ─── The docked phone ────────────────────────────────────────────────────────────

/** A zone where it's mid-day now, and one where it's night, for the 8 am to 9 pm rule. */
function zones(now = new Date()) {
  const all = ["Pacific/Honolulu", "America/Anchorage", "America/Los_Angeles", "America/Denver", "America/Chicago", "America/New_York", "America/Halifax", "Atlantic/Azores", "Europe/London", "Europe/Athens", "Asia/Dubai", "Asia/Kolkata", "Asia/Bangkok", "Asia/Tokyo", "Australia/Sydney", "Pacific/Auckland"]
  const hour = (timeZone: string) => Number(new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", hourCycle: "h23" }).format(now))
  const day = all.find((z) => hour(z) >= 10 && hour(z) <= 18)
  const night = all.find((z) => hour(z) <= 5 || hour(z) >= 22)
  if (!day || !night) throw new Error("No suitable time zones")
  return { day, night }
}

/** Exactly one zp-make-call, with the lead's E.164 number (and a valid caller ID if the build sets one). */
async function expectOneCall(zoom: { made: () => Promise<unknown[]> }, number: string) {
  await expect.poll(zoom.made).toEqual([{ type: "zp-make-call", data: expect.objectContaining({ number, autoDial: true }) }])
  const [sent] = (await zoom.made()) as { data: { callerId?: unknown } }[]
  if (sent.data.callerId !== undefined) expect(sent.data.callerId).toMatch(/^\+[1-9]\d{6,14}$/)
}

/** A browser where Zoom has answered a call before (so the CRM knows it's signed in). */
const zoomSignedInBefore = (page: Page) => page.addInitScript(() => window.localStorage.setItem("crm.zoomPhone.signedIn", "1"))

/**
 * Stands in for Zoom's Smart Embed: says it's ready, then answers zp-make-call with ringing,
 * connected and ended events (and a recording) like Zoom does. "silent" ignores the call.
 */
async function fakeZoom(page: Page, mode: "answer" | "silent" = "answer") {
  const callId = `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  const script = `
    window.made = [];
    let n = 0;
    const send = (type, data) => parent.postMessage({ id: "ev-" + (++n) + "-${callId}", type, data }, "*");
    window.addEventListener("message", (e) => {
      const m = e.data || {};
      if (m.type !== "zp-make-call") return;
      window.made.push(m);
      if (${JSON.stringify(mode)} === "silent") return;
      const callee = { phoneNumber: m.data.number };
      send("zp-call-ringing-event", { callId: "${callId}", direction: "outbound", callee });
      setTimeout(() => send("zp-call-connected-event", { callId: "${callId}", direction: "outbound", callee }), 300);
      setTimeout(() => send("zp-call-ended-event", { callId: "${callId}", direction: "outbound", callee }), 2300);
      setTimeout(() => send("zp-call-recording-completed-event", { callId: "${callId}", recordingUrl: "https://zoom.us/recording/play/${callId}" }), 3500);
    });
    parent.postMessage({ type: "onZoomPhoneIframeApiReady" }, "*");
  `
  await page.route(`${ZOOM_EMBED_URL}**`, (route) =>
    route.fulfill({ contentType: "text/html", body: `<!doctype html><title>Zoom Phone</title><p>Fake Zoom Phone</p><script>${script}</script>` }),
  )
  return {
    callId,
    made: async () => (await page.frame({ url: (u) => u.href.startsWith(ZOOM_EMBED_URL) })?.evaluate(() => (window as unknown as { made: unknown[] }).made)) ?? [],
  }
}

test.describe("Zoom Phone in the CRM", () => {
  test.use({ storageState: authFile("career_advisor") })
  const PHONES = { day: "+16175550177", night: "+16175550178", dnc: "+16175550179", queue: "+16175550181" }
  const ids = {} as Record<keyof typeof PHONES | "nophone", string>

  test.beforeAll(async () => {
    const db = adminClient()
    const { day, night } = zones()
    const owner = state().users.career_advisor
    const rows = [
      { key: "day", full_name: "E2E Lead Zoom Day", phone_e164: PHONES.day, timezone: day, dnc: false },
      { key: "night", full_name: "E2E Lead Zoom Night", phone_e164: PHONES.night, timezone: night, dnc: false },
      { key: "dnc", full_name: "E2E Lead Zoom DNC", phone_e164: PHONES.dnc, timezone: day, dnc: true },
      // Stays in today's queue (the drawer test logs a call on "day").
      { key: "queue", full_name: "E2E Lead Zoom Queue", phone_e164: PHONES.queue, timezone: day, dnc: false },
      { key: "nophone", full_name: "E2E Lead Zoom No Phone", phone_e164: null, email: "zoom-nophone@e2e.example.com", timezone: day, dnc: false },
    ] as const
    for (const { key, ...lead } of rows) {
      await db.from("leads").delete().eq("full_name", lead.full_name)
      const { data, error } = await db.from("leads").insert({ ...lead, owner_id: owner, market: "USA" }).select("id").single()
      if (error) throw error
      ids[key] = data.id
    }
  })

  test.afterAll(async () => {
    const db = adminClient()
    const leadIds = Object.values(ids)
    await db.from("audit_log").delete().eq("entity", "call").in("details->>lead_id", leadIds)
    await db.from("leads").delete().in("id", leadIds)
  })

  test("Call in the lead drawer dials through Zoom, saves the call and asks for the outcome", async ({ page }) => {
    test.setTimeout(90_000)
    const zoom = await fakeZoom(page)
    await page.goto(`/leads?lead=${ids.day}`)
    const drawer = page.getByRole("dialog").filter({ has: page.getByTestId("lead-name") })
    await expect(drawer.getByTestId("lead-name")).toHaveText("E2E Lead Zoom Day")
    const phone = page.getByTestId("zoom-phone")
    await expect(phone).toHaveAttribute("data-status", "off")

    await drawer.getByTestId("call-button").click()
    // One-time reminder that Zoom has to keep running.
    await expect(page.getByTestId("zoom-banner")).toHaveText(/Keep Zoom running in the background to make calls/)
    await expectOneCall(zoom, PHONES.day)

    // Zoom says the call ended: the call is saved and the outcome picker opens.
    const dialog = page.getByTestId("log-call-dialog")
    await expect(dialog).toBeVisible({ timeout: 15_000 })
    await expect(dialog).toContainText("call is saved from Zoom")
    await expect(phone).toHaveAttribute("data-status", "connected")
    const db = adminClient()
    const { data: saved } = await db.from("calls").select("id, outcome, source, duration_sec, user_id").eq("zoom_call_id", zoom.callId).single()
    expect(saved).toMatchObject({ outcome: null, source: "zoom", user_id: state().users.career_advisor })
    expect(saved!.duration_sec).toBeGreaterThanOrEqual(1)

    // Closing it leaves the call waiting in History, where the outcome can still be logged.
    await dialog.getByRole("button", { name: "Cancel" }).click()
    await expect(dialog).toBeHidden()
    await drawer.getByRole("tab", { name: /history/i }).click()
    const history = drawer.getByTestId("lead-history")
    await expect(history).toContainText("Zoom call · outcome not logged")
    // The recording link arrives a moment later.
    await expect(history.getByRole("link", { name: "Play recording" })).toHaveAttribute("href", `/api/zoom/recording/${saved!.id}`, { timeout: 15_000 })

    await history.getByRole("button", { name: "Log outcome" }).click()
    await expect(dialog).toBeVisible()
    await dialog.getByRole("radio", { name: "Interested", exact: true }).click()
    await dialog.getByRole("button", { name: "Save call" }).click()
    await expect(dialog).toBeHidden()
    await expect(history).toContainText("Interested")
    await expect(history).not.toContainText("outcome not logged")

    const { data: done } = await db.from("calls").select("outcome, recording_url").eq("zoom_call_id", zoom.callId).single()
    expect(done).toEqual({ outcome: "interested", recording_url: `https://zoom.us/recording/play/${zoom.callId}` })
    const { data: audit } = await db.from("audit_log").select("action").eq("entity_id", saved!.id).order("id")
    expect(audit?.map((a) => a.action)).toEqual(["call.zoom", "call.log"])

    // The banner is gone for good once dismissed; the phone stays started on the next page.
    await page.keyboard.press("Escape")
    await page.getByTestId("zoom-banner").getByRole("button", { name: "Dismiss" }).click()
    await page.goto("/calls")
    await expect(page.getByTestId("zoom-phone")).not.toHaveAttribute("data-status", "off")
    await expect(page.getByTestId("zoom-banner")).toHaveCount(0)
  })

  test("Today's calls and All leads have Call buttons; DNC and night-time leads are blocked", async ({ page }) => {
    const zoom = await fakeZoom(page)
    await page.goto("/calls")
    await expect(page.getByTestId("call-queue")).toHaveAttribute("data-hydrated", "true")
    await expect(page.getByTestId("call-queue").locator(`[data-lead-id="${ids.queue}"]`).getByTestId("call-button")).toBeVisible()

    await page.goto("/leads?q=E2E%20Lead%20Zoom")
    const table = page.getByTestId("leads-table")
    const button = (key: keyof typeof ids) => table.locator(`tr[data-lead-id="${ids[key]}"]`).getByTestId("call-button")
    await expect(button("day")).not.toHaveAttribute("data-blocked")
    await expect(button("night")).toHaveAttribute("data-blocked", "hours")
    await expect(button("dnc")).toHaveAttribute("data-blocked", "dnc")
    await expect(button("nophone")).toHaveAttribute("data-blocked", "no_phone")

    await button("night").hover()
    await expect(page.getByRole("tooltip")).toContainText("Calls are allowed 8 am to 9 pm their time.")
    await page.keyboard.press("Escape")
    await expect(page.getByRole("tooltip")).toHaveCount(0)
    await button("dnc").hover()
    await expect(page.getByRole("tooltip")).toContainText("This lead is on the Do Not Call list.")
    await page.keyboard.press("Escape")
    await expect(page.getByRole("tooltip")).toHaveCount(0)

    // Blocked buttons (aria-disabled, so the reason stays readable) say why when clicked (touch
    // screens can't hover), and don't dial or open the lead.
    for (const [key, why] of [
      ["dnc", "This lead is on the Do Not Call list."],
      ["night", "Calls are allowed 8 am to 9 pm their time."],
      ["nophone", "This lead has no phone number."],
    ] as const) {
      await button(key).click({ force: true })
      await expect(page.getByRole("tooltip")).toContainText(why)
      await page.keyboard.press("Escape")
      await expect(page.getByRole("tooltip")).toHaveCount(0)
    }
    await expect(page).not.toHaveURL(/lead=/)
    expect(await zoom.made()).toEqual([])
    const { count } = await adminClient().from("calls").select("id", { count: "exact", head: true }).in("lead_id", [ids.night, ids.dnc, ids.nophone])
    expect(count).toBe(0)
  })

  test("asks to sign in to Zoom when Zoom never answers on a browser that hasn't signed in", async ({ page }) => {
    test.setTimeout(60_000)
    const zoom = await fakeZoom(page, "silent")
    await page.goto(`/leads?lead=${ids.day}`)
    await page.getByRole("dialog").filter({ has: page.getByTestId("lead-name") }).getByTestId("call-button").click()
    await expect.poll(zoom.made).toHaveLength(1)
    const phone = page.getByTestId("zoom-phone")
    await expect(phone).toHaveAttribute("data-status", "signed_out", { timeout: 30_000 })
    const prompt = page.getByTestId("zoom-sign-in")
    await expect(prompt).toContainText("Sign in to Zoom to call")
    await expect(page.getByTestId("zoom-phone-toggle")).toHaveCount(0) // the panel is open

    // The button reloads Zoom's sign-in in the panel; the prompt stays until Zoom answers a call.
    const reloaded = page.waitForRequest((r) => r.url().startsWith(ZOOM_EMBED_URL))
    // (By text: the open lead drawer is modal, so the docked phone is outside its accessibility tree.)
    await prompt.locator("button", { hasText: "Sign in to Zoom" }).click()
    await reloaded
    await expect(prompt).toBeVisible()
    await expect(phone).toHaveAttribute("data-status", "signed_out")
  })

  test("says so when Zoom doesn't start the call", async ({ page }) => {
    test.setTimeout(60_000)
    await zoomSignedInBefore(page)
    const zoom = await fakeZoom(page, "silent")
    await page.goto(`/leads?lead=${ids.day}`)
    await page.getByRole("dialog").filter({ has: page.getByTestId("lead-name") }).getByTestId("call-button").click()
    await expect.poll(zoom.made).toHaveLength(1)
    await expect(page.getByText("Zoom didn't start the call")).toBeVisible({ timeout: 30_000 })
    await expect(page.getByTestId("zoom-phone")).toHaveAttribute("data-status", "no_response")
    await expect(page.getByTestId("zoom-sign-in")).toHaveCount(0)
  })
})

test.describe("A career advisor calling from All leads", () => {
  // Signs in through the login page like a new advisor would; no saved session.
  test.use({ storageState: { cookies: [], origins: [] } })

  test("signs in, opens an assigned lead, clicks Call and the CRM posts zp-make-call", async ({ page }) => {
    const db = adminClient()
    const phone = "+16175550183"
    await db.from("leads").delete().eq("phone_e164", phone)
    const { data: lead, error } = await db
      .from("leads")
      .insert({ full_name: "E2E Lead Zoom Advisor", phone_e164: phone, owner_id: state().users.career_advisor, timezone: zones().day, market: "USA" })
      .select("id")
      .single()
    if (error) throw error
    try {
      const zoom = await fakeZoom(page, "silent")
      await signIn(page, USERS.career_advisor.email, state().password)
      await page.waitForURL(/\/calls/)

      await page.goto("/leads?q=E2E%20Lead%20Zoom%20Advisor")
      const row = page.getByTestId("leads-table").locator(`tr[data-lead-id="${lead.id}"]`)
      await row.getByRole("button", { name: "E2E Lead Zoom Advisor", exact: true }).click()
      const drawer = page.getByRole("dialog").filter({ has: page.getByTestId("lead-name") })
      await expect(drawer.getByTestId("lead-name")).toHaveText("E2E Lead Zoom Advisor")

      const call = drawer.getByTestId("call-button")
      await expect(call).not.toHaveAttribute("aria-disabled")
      await call.click()
      await expectOneCall(zoom, phone)
    } finally {
      await db.from("leads").delete().eq("id", lead.id)
    }
  })
})

test.describe("Zoom Phone for roles that don't call", () => {
  test.use({ storageState: authFile("lead_gen") })

  test("lead specialists get no phone", async ({ page }) => {
    await page.goto("/leads")
    await expect(page.getByTestId("leads-table").or(page.getByText("No leads"))).toBeVisible()
    await expect(page.getByTestId("zoom-phone")).toHaveCount(0)
    await expect(page.getByTestId("call-button")).toHaveCount(0)
  })
})

// ─── Webhooks ────────────────────────────────────────────────────────────────────

test.describe("Zoom Phone webhook", () => {
  const url = "/api/zoom/webhook"
  const signed = (body: unknown, secret = WEBHOOK_SECRET!) => {
    const raw = JSON.stringify(body)
    const ts = String(Math.floor(Date.now() / 1000))
    return { data: raw, headers: { "content-type": "application/json", "x-zm-request-timestamp": ts, "x-zm-signature": signZoomRequest(secret, ts, raw) } }
  }

  test("refuses requests without Zoom's signature", async ({ request }) => {
    expect((await request.post(url, { data: { event: "endpoint.url_validation", payload: { plainToken: "x" } } })).status()).toBe(401)
    expect((await request.post(url, signed({ event: "x" }, "not-the-secret"))).status()).toBe(401)
  })

  test("answers Zoom's URL check and logs calls made outside the CRM", async ({ request }) => {
    test.skip(!WEBHOOK_SECRET, "ZOOM_WEBHOOK_SECRET_TOKEN isn't set")
    const check = await request.post(url, signed({ event: "endpoint.url_validation", payload: { plainToken: "plain-123" } }))
    expect(check.status()).toBe(200)
    expect(await check.json()).toEqual(urlValidation(WEBHOOK_SECRET!, "plain-123"))

    const db = adminClient()
    const phone = "+16175550180"
    await db.from("leads").delete().eq("phone_e164", phone)
    const { data: lead, error } = await db
      .from("leads")
      .insert({ full_name: "E2E Lead Zoom Webhook", phone_e164: phone, owner_id: state().users.career_advisor, timezone: "America/New_York" })
      .select("id")
      .single()
    if (error) throw error
    const zoomCallId = `e2e-hook-${Date.now()}`
    const event = (logs: object[]) => ({ event: "phone.caller_call_log_completed", payload: { account_id: "acc", object: { call_logs: logs } } })
    const res = await request.post(
      url,
      signed(
        event([
          { call_id: zoomCallId, direction: "outbound", caller_email: USERS.career_advisor.email.toUpperCase(), callee_number: phone, start_time: new Date(Date.now() - 3600_000).toISOString(), duration: 42 },
          { call_id: `${zoomCallId}-x`, direction: "outbound", callee_number: "+16175559999", start_time: new Date().toISOString(), duration: 5 },
        ]),
      ),
    )
    expect(res.status()).toBe(200)
    expect(await res.json()).toEqual({ saved: 1, skipped: 1 })

    const { data: call } = await db.from("calls").select("id, lead_id, user_id, duration_sec, outcome, source").eq("zoom_call_id", zoomCallId).single()
    expect(call).toMatchObject({ lead_id: lead.id, user_id: state().users.career_advisor, duration_sec: 42, outcome: null, source: "zoom_webhook" })
    await db.from("audit_log").delete().eq("entity_id", call!.id)
    await db.from("leads").delete().eq("id", lead.id)
  })
})
