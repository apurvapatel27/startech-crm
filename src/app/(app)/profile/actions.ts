"use server"

import { refresh } from "next/cache"
import { z } from "zod"

import { must, run, type Result } from "@/lib/action-result"
import { normalizePhone } from "@/lib/phone"
import { PROFILE_BUCKET, type PictureKind } from "@/lib/profile-images"
import { ActionError, getSession } from "@/lib/session"
import { createClient } from "@/lib/supabase/server"

// My profile. Everything runs as the signed-in user: RLS lets people update only their own
// row (and a trigger only their name, phones and pictures), and Storage policies limit
// uploads to their own folder.

async function me() {
  const session = await getSession()
  if (!session || !session.profile.active) throw new ActionError("Your session has ended. Sign in again.")
  return session
}

const detailsInput = z.object({
  full_name: z.string().trim().min(1, "Enter your name.").max(120, "Use at most 120 characters."),
  phone: z.string().trim().max(40).optional(),
  /** Left out by people who don't make calls (the field isn't shown); empty clears it. */
  zoom_caller_id: z.string().trim().max(40).optional(),
})

export async function updateMyProfile(input: z.input<typeof detailsInput>): Promise<Result<null>> {
  return run(async () => {
    const v = detailsInput.parse(input)
    const session = await me()
    const phone = v.phone ? normalizePhone(v.phone) : null
    if (v.phone && !phone) throw new z.ZodError([{ code: "custom", path: ["phone"], message: "Enter a valid phone number, like +1 617 555 0101." }])
    const callerId = v.zoom_caller_id ? normalizePhone(v.zoom_caller_id) : null
    if (v.zoom_caller_id && !callerId)
      throw new z.ZodError([{ code: "custom", path: ["zoom_caller_id"], message: "Enter your Zoom number with its country code, like +1 617 555 0101." }])
    const supabase = await createClient()
    const update = { full_name: v.full_name, phone, ...(v.zoom_caller_id !== undefined ? { zoom_caller_id: callerId } : {}) }
    must(await supabase.from("profiles").update(update).eq("id", session.userId).select("id").single())
    refresh()
    return null
  })
}

const themeInput = z.enum(["light", "dark", "system"])

/** Saves the top-bar theme choice so it follows the user to other browsers. No refresh: the page already shows it. */
export async function saveMyTheme(theme: z.input<typeof themeInput>): Promise<Result<null>> {
  return run(async () => {
    const v = themeInput.parse(theme)
    const session = await me()
    const supabase = await createClient()
    must(await supabase.from("profiles").update({ theme: v }).eq("id", session.userId).select("id").single())
    return null
  })
}

/** Saves whether the desktop sidebar is collapsed to its icon rail. No refresh, like the theme. */
export async function saveMySidebar(collapsed: boolean): Promise<Result<null>> {
  return run(async () => {
    const v = z.boolean().parse(collapsed)
    const session = await me()
    const supabase = await createClient()
    must(await supabase.from("profiles").update({ sidebar_collapsed: v }).eq("id", session.userId).select("id").single())
    return null
  })
}

const COLUMN = { avatar: "avatar_path", cover: "cover_path" } as const satisfies Record<PictureKind, string>
const kind = z.enum(["avatar", "cover"])

/** Points the profile at a picture the browser just uploaded, and deletes the one it replaces. */
export async function savePicture(input: { kind: PictureKind; path: string }): Promise<Result<null>> {
  return run(async () => {
    const k = kind.parse(input.kind)
    const session = await me()
    const path = z
      .string()
      .regex(new RegExp(`^${session.userId}/${k}-\\d{10,16}\\.(webp|jpg|png)$`), "That upload doesn't belong to you.")
      .parse(input.path)
    await setPicture(session.userId, k, path)
    return null
  })
}

export async function removePicture(input: { kind: PictureKind }): Promise<Result<null>> {
  return run(async () => {
    const k = kind.parse(input.kind)
    const session = await me()
    await setPicture(session.userId, k, null)
    return null
  })
}

async function setPicture(userId: string, k: PictureKind, path: string | null) {
  const supabase = await createClient()
  const column = COLUMN[k]
  const { data: before } = await supabase.from("profiles").select("avatar_path, cover_path").eq("id", userId).single()
  must(
    await supabase
      .from("profiles")
      .update(k === "avatar" ? { avatar_path: path } : { cover_path: path })
      .eq("id", userId)
      .select("id")
      .single(),
  )
  const old = before?.[column]
  // Best effort: an orphaned old file costs a few KB, not worth failing the save over.
  if (old && old !== path) await supabase.storage.from(PROFILE_BUCKET).remove([old])
  refresh()
}
