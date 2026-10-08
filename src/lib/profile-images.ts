// Profile photos and cover images live in the public "profile-images" Storage bucket, under
// "<user id>/". The database stores the object path; this turns it into a URL.

export const PROFILE_BUCKET = "profile-images"

/** Uploads must be one of these, at most 5 MB (the bucket enforces the same limits). */
export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024

/** Output sizes after cropping: square photos, 4:1 covers. */
export const PICTURE = {
  avatar: { width: 400, height: 400, aspect: 1 },
  cover: { width: 1600, height: 400, aspect: 4 },
} as const
export type PictureKind = keyof typeof PICTURE

export function profileImageUrl(path: string | null | undefined) {
  if (!path) return null
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${PROFILE_BUCKET}/${path.split("/").map(encodeURIComponent).join("/")}`
}
