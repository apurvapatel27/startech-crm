"use client"

import * as React from "react"
import Cropper, { type Area } from "react-easy-crop"
import { Loader2Icon, ZoomInIcon, ZoomOutIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogBody, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { PICTURE, type PictureKind } from "@/lib/profile-images"

/** Draws the cropped area at the output size and encodes it (WebP, or JPEG where WebP encoding isn't supported). */
async function render(src: string, area: Area, kind: PictureKind): Promise<Blob> {
  const image = new Image()
  image.src = src
  await image.decode()
  const { width, height } = PICTURE[kind]
  // Never upscale past the source: a small photo stays small rather than blurry.
  const scale = Math.min(1, area.width / width)
  const canvas = document.createElement("canvas")
  canvas.width = Math.round(width * scale) || width
  canvas.height = Math.round(height * scale) || height
  const ctx = canvas.getContext("2d")!
  ctx.imageSmoothingQuality = "high"
  ctx.drawImage(image, area.x, area.y, area.width, area.height, 0, 0, canvas.width, canvas.height)
  const encode = (type: string) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.86))
  const webp = await encode("image/webp")
  if (webp && webp.type === "image/webp") return webp
  const jpeg = await encode("image/jpeg")
  if (!jpeg) throw new Error("This browser couldn't process the image.")
  return jpeg
}

export function PictureCropper({
  kind,
  src,
  onCancel,
  onCropped,
}: {
  kind: PictureKind
  /** Object URL of the chosen file. */
  src: string
  onCancel: () => void
  /** Uploads the result; the dialog stays open (busy) until it settles. */
  onCropped: (blob: Blob) => Promise<void>
}) {
  const [crop, setCrop] = React.useState({ x: 0, y: 0 })
  const [zoom, setZoom] = React.useState(1)
  const [area, setArea] = React.useState<Area | null>(null)
  const [busy, setBusy] = React.useState(false)
  const avatar = kind === "avatar"

  const save = async () => {
    if (!area) return
    setBusy(true)
    try {
      await onCropped(await render(src, area, kind))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onCancel()}>
      <DialogContent className="sm:max-w-140" data-testid="picture-cropper">
        <DialogHeader>
          <DialogTitle>{avatar ? "Crop your photo" : "Crop your cover image"}</DialogTitle>
          <DialogDescription>Drag to move, use the slider or pinch to zoom.</DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-4">
          <div className={avatar ? "relative h-72 overflow-hidden rounded-lg bg-muted" : "relative h-56 overflow-hidden rounded-lg bg-muted sm:h-64"}>
            <Cropper
              image={src}
              crop={crop}
              zoom={zoom}
              aspect={PICTURE[kind].aspect}
              cropShape={avatar ? "round" : "rect"}
              showGrid={!avatar}
              objectFit={avatar ? "contain" : "horizontal-cover"}
              onCropChange={setCrop}
              onZoomChange={setZoom}
              onCropComplete={(_, pixels) => setArea(pixels)}
            />
          </div>
          <label className="flex items-center gap-3 text-muted-foreground">
            <ZoomOutIcon className="size-4 shrink-0" aria-hidden />
            <input
              type="range"
              min={1}
              max={4}
              step={0.01}
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              aria-label="Zoom"
              className="h-2 flex-1 cursor-pointer accent-primary"
            />
            <ZoomInIcon className="size-4 shrink-0" aria-hidden />
          </label>
        </DialogBody>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="ghost" tone="neutral" disabled={busy}>
              Cancel
            </Button>
          </DialogClose>
          <Button onClick={save} disabled={busy || !area} data-testid="save-picture">
            {busy && <Loader2Icon className="animate-spin" />}
            {avatar ? "Save photo" : "Save cover"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
