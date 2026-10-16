"use client"

import * as React from "react"
import { CameraIcon, ImageIcon, Loader2Icon, Trash2Icon, UploadIcon } from "lucide-react"
import { toast } from "sonner"

import { Field } from "@/components/patterns/field"
import { InitialsAvatar } from "@/components/patterns/initials-avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { formatPhone } from "@/lib/phone"
import { IMAGE_TYPES, MAX_IMAGE_BYTES, PROFILE_BUCKET, type PictureKind } from "@/lib/profile-images"
import { ROLE_LABEL, type Role } from "@/lib/roles"
import { createClient } from "@/lib/supabase/client"
import { removePicture, savePicture, updateMyProfile } from "./actions"
import { PictureCropper } from "./picture-cropper"

type Profile = {
  id: string
  name: string
  phone: string
  /** null for people who don't make calls. */
  zoomCallerId: string | null
  email: string
  role: Role
  avatarUrl: string | null
  coverUrl: string | null
}

const LABEL: Record<PictureKind, string> = { avatar: "photo", cover: "cover image" }

/** companyCallerId: the shared Zoom number from the build, offered but never used unless chosen. */
export function ProfileEditor({ profile, companyCallerId }: { profile: Profile; companyCallerId: string | null }) {
  const [name, setName] = React.useState(profile.name)
  const [phone, setPhone] = React.useState(profile.phone)
  const [callerId, setCallerId] = React.useState(profile.zoomCallerId ?? "")
  const [error, setError] = React.useState<string | null>(null)
  const [saving, startSave] = React.useTransition()
  const [cropping, setCropping] = React.useState<{ kind: PictureKind; src: string } | null>(null)
  const [busy, setBusy] = React.useState<PictureKind | null>(null)
  const avatarInput = React.useRef<HTMLInputElement>(null)
  const coverInput = React.useRef<HTMLInputElement>(null)
  const inputs = { avatar: avatarInput, cover: coverInput }
  const dirty = name.trim() !== profile.name || phone.trim() !== profile.phone || (profile.zoomCallerId !== null && callerId.trim() !== profile.zoomCallerId)

  const save = (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    startSave(async () => {
      const res = await updateMyProfile({ full_name: name, phone, ...(profile.zoomCallerId !== null ? { zoom_caller_id: callerId } : {}) })
      if (!res.ok) return setError(res.error)
      toast.success("Profile saved")
    })
  }

  const choose = (kind: PictureKind, file: File | undefined) => {
    if (!file) return
    if (!(IMAGE_TYPES as readonly string[]).includes(file.type)) return void toast.error("Use a JPG, PNG or WebP image.")
    if (file.size > MAX_IMAGE_BYTES) return void toast.error("That image is over 5 MB. Choose a smaller one.")
    setCropping({ kind, src: URL.createObjectURL(file) })
  }

  const closeCropper = () => {
    if (cropping) URL.revokeObjectURL(cropping.src)
    setCropping(null)
  }

  const upload = async (kind: PictureKind, blob: Blob) => {
    const ext = blob.type === "image/webp" ? "webp" : "jpg"
    const path = `${profile.id}/${kind}-${Date.now()}.${ext}`
    const { error: uploadError } = await createClient()
      .storage.from(PROFILE_BUCKET)
      .upload(path, blob, { contentType: blob.type, cacheControl: "31536000" })
    if (uploadError) return void toast.error(`Couldn't upload your ${LABEL[kind]}`, { description: uploadError.message })
    const res = await savePicture({ kind, path })
    if (!res.ok) return void toast.error(`Couldn't save your ${LABEL[kind]}`, { description: res.error })
    toast.success(kind === "avatar" ? "Photo updated" : "Cover image updated")
    closeCropper()
  }

  const remove = async (kind: PictureKind) => {
    setBusy(kind)
    const res = await removePicture({ kind })
    setBusy(null)
    if (!res.ok) return void toast.error(`Couldn't remove your ${LABEL[kind]}`, { description: res.error })
    toast.success(kind === "avatar" ? "Photo removed" : "Cover image removed")
  }

  const pictureMenu = (kind: PictureKind, trigger: React.ReactNode, hasPicture: boolean) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => inputs[kind].current?.click()}>
          <UploadIcon /> Upload {hasPicture ? "a new" : "a"} {LABEL[kind]}
        </DropdownMenuItem>
        {hasPicture && (
          <DropdownMenuItem variant="destructive" onSelect={() => remove(kind)}>
            <Trash2Icon /> Remove {LABEL[kind]}
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )

  return (
    <Card className="overflow-hidden">
      {/* Cover: 4:1, the brand pattern until one is uploaded. */}
      <div className="relative aspect-[4/1] min-h-28 bg-brand-pattern" data-testid="profile-cover">
        {profile.coverUrl && (
          // eslint-disable-next-line @next/next/no-img-element -- Storage URL, already resized to 1600px
          <img src={profile.coverUrl} alt="" className="absolute inset-0 size-full object-cover" data-testid="cover-image" />
        )}
        <div className="absolute top-3 right-3">
          {pictureMenu(
            "cover",
            <Button size="sm" variant="soft" tone="neutral" className="bg-card/90 backdrop-blur" disabled={busy === "cover"} aria-label="Change cover image">
              {busy === "cover" ? <Loader2Icon className="animate-spin" /> : <ImageIcon />}
              <span className="max-sm:sr-only">Change cover</span>
            </Button>,
            !!profile.coverUrl,
          )}
        </div>
      </div>

      <CardContent className="pb-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:gap-5">
          <div className="relative -mt-12 w-fit sm:-mt-16">
            <InitialsAvatar
              name={profile.name}
              src={profile.avatarUrl}
              size="xl"
              className="size-24 ring-4 ring-card sm:size-28 [&_[data-slot=avatar-fallback]]:text-3xl"
            />
            <div className="absolute right-0 bottom-0">
              {pictureMenu(
                "avatar",
                <Button size="icon" className="ring-2 ring-card" disabled={busy === "avatar"} aria-label="Change photo">
                  {busy === "avatar" ? <Loader2Icon className="animate-spin" /> : <CameraIcon />}
                </Button>,
                !!profile.avatarUrl,
              )}
            </div>
          </div>
          <div className="min-w-0 sm:pt-4">
            <h2 className="truncate font-heading text-page-title text-foreground" data-testid="profile-name">
              {profile.name}
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              <Badge tone="primary">{ROLE_LABEL[profile.role]}</Badge>
              <span className="truncate">{profile.email}</span>
            </div>
          </div>
        </div>

        <form onSubmit={save} className="mt-8 grid max-w-2xl grid-cols-1 gap-5 sm:grid-cols-2" noValidate>
          <Field label="Display name" htmlFor="profile-name-input" hint="How your name shows across the CRM.">
            <Input id="profile-name-input" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} required autoComplete="name" />
          </Field>
          <Field label="Phone" htmlFor="profile-phone" optional>
            <Input id="profile-phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+1 617 555 0101" autoComplete="tel" />
          </Field>
          {profile.zoomCallerId !== null && (
            <Field
              label="Zoom caller ID"
              htmlFor="profile-zoom-caller-id"
              optional
              hint={
                <>
                  The number leads see when you call from the CRM. It has to be one of your Zoom Phone numbers. Leave it empty to use your
                  Zoom default.
                  {companyCallerId && callerId.trim() !== formatPhone(companyCallerId) && (
                    <>
                      {" "}
                      <button
                        type="button"
                        className="font-medium text-primary-fg underline-offset-2 hover:underline"
                        onClick={() => setCallerId(formatPhone(companyCallerId))}
                      >
                        Use the company number {formatPhone(companyCallerId)}
                      </button>
                    </>
                  )}
                </>
              }
            >
              <Input
                id="profile-zoom-caller-id"
                type="tel"
                value={callerId}
                onChange={(e) => setCallerId(e.target.value)}
                placeholder="+1 617 555 0101"
                autoComplete="off"
              />
            </Field>
          )}
          <Field label="Role" htmlFor="profile-role" hint="Set by an Admin.">
            <Input id="profile-role" value={ROLE_LABEL[profile.role]} readOnly disabled />
          </Field>
          <Field label="Email" htmlFor="profile-email" hint="Only an Admin can change your email.">
            <Input id="profile-email" value={profile.email} readOnly disabled />
          </Field>
          {error && (
            <p role="alert" className="text-sm text-destructive-fg sm:col-span-2">
              {error}
            </p>
          )}
          <div className="sm:col-span-2">
            <Button type="submit" disabled={saving || !dirty || !name.trim()}>
              {saving && <Loader2Icon className="animate-spin" />}
              Save changes
            </Button>
          </div>
        </form>
      </CardContent>

      {(["avatar", "cover"] as const).map((kind) => (
        <input
          key={kind}
          ref={inputs[kind]}
          type="file"
          accept={IMAGE_TYPES.join(",")}
          className="sr-only"
          tabIndex={-1}
          aria-label={kind === "avatar" ? "Choose a photo" : "Choose a cover image"}
          data-testid={`${kind}-file`}
          onChange={(e) => {
            choose(kind, e.target.files?.[0])
            e.target.value = ""
          }}
        />
      ))}

      {cropping && <PictureCropper kind={cropping.kind} src={cropping.src} onCancel={closeCropper} onCropped={(blob) => upload(cropping.kind, blob)} />}
    </Card>
  )
}
