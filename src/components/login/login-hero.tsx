"use client"

import * as React from "react"
import { animate, motion, useMotionValue, useReducedMotion, useSpring, useTransform } from "framer-motion"

import { INTRO_ATTR } from "./intro-constants"

// The login panel's 3D StarTech logo: an 8 s intro (once per browser session, decided before
// paint by login-hero-script.tsx), then the exact last frame as a still. The panel background
// turns from the intro's grey to its blue in step with the video, so no edge ever shows. The
// logo tilts toward the cursor anywhere on the page, a soft glare follows it, and it floats
// gently when the cursor rests. Only transform and opacity animate. Reduced motion: the still
// alone. Touch screens: the intro, no tilt. Phones never see this panel (they keep the banner).
// Layout and the pre-hydration states live in globals.css ("Login hero").

const ASSETS = "/images/login-3d"
/** Where the video's background turns from grey to blue (sampled from the frames). */
const BLUE = { from: 3.63, to: 4.92 }
/** Give up on the video if it hasn't started by then, and end it then at the latest. */
const START_TIMEOUT_MS = 4000
const SAFETY_MS = 8500
const CROSSFADE_S = 0.4
const TILT_DEG = 6
const SPRING = { stiffness: 150, damping: 20 }
/** The glare travels this share of the logo's width and height either side of the centre. */
const GLARE_TRAVEL = 0.4
const FLOAT_PX = 3.5
const IDLE_MS = 1200

type Mode = "intro" | "still"
type Phase = "playing" | "done"

const noSubscribe = () => () => {}
/** The script's choice for this page load. "still" once the intro has run, so coming back to /login
 *  without a reload shows the still. (Not on unmount: React's dev double-mount would end the intro.) */
let pageMode: Mode | undefined
const readMode = (): Mode => (pageMode ??= document.documentElement.getAttribute(INTRO_ATTR) === "play" ? "intro" : "still")
const smooth = (p: number) => p * p * (3 - 2 * p)

export function LoginHero({ alt }: { alt: string }) {
  const reduce = useReducedMotion()
  // Null while hydrating: the server can't know, so the pre-paint CSS shows the right frame until then.
  const snapshot = React.useSyncExternalStore(noSubscribe, readMode, () => null)
  const mode = snapshot && reduce ? "still" : snapshot
  const [phase, setPhase] = React.useState<Phase>("playing")
  const intro = mode === "intro" && phase === "playing"

  const video = React.useRef<HTMLVideoElement>(null)
  const blue = React.useRef<HTMLDivElement>(null)
  const hero = React.useRef<HTMLImageElement>(null)

  // ─── Playback ──────────────────────────────────────────────────────────────────
  React.useEffect(() => {
    const v = video.current
    if (!intro || !v) return
    let finished = false
    let frame = 0
    let safety: number | undefined
    const finish = () => {
      if (finished) return
      finished = true
      window.clearTimeout(start)
      window.clearTimeout(safety)
      cancelAnimationFrame(frame)
      // Looks the same as the intro's end, so the switch is invisible.
      pageMode = "still"
      if (blue.current) blue.current.style.opacity = "1"
      // The still is the video's last frame, so the fade is invisible when the video ended.
      const fade = hero.current ? animate(hero.current, { opacity: 1 }, { duration: CROSSFADE_S, ease: "easeOut" }) : null
      void Promise.resolve(fade?.finished).then(() => setPhase("done"))
    }
    // Background: grey to blue exactly when the video's own background turns.
    const sync = () => {
      const p = Math.min(1, Math.max(0, (v.currentTime - BLUE.from) / (BLUE.to - BLUE.from)))
      if (blue.current) blue.current.style.opacity = String(smooth(p))
      if (!finished) frame = requestAnimationFrame(sync)
    }
    const start = window.setTimeout(finish, START_TIMEOUT_MS)
    const onPlaying = () => {
      window.clearTimeout(start)
      safety ??= window.setTimeout(finish, SAFETY_MS)
    }
    // A <source> that fails fires its own error, not the video's; the last one failing means none plays.
    const onError = (e: Event) => (e.target === v || e.target === v.querySelector("source:last-of-type")) && finish()
    v.addEventListener("playing", onPlaying)
    v.addEventListener("ended", finish)
    v.addEventListener("error", onError, true)
    // Signing in ends the intro, and removing the video stops its download, so on a slow
    // connection the sign-in and the next page don't share the bandwidth with it.
    document.addEventListener("submit", finish, true)
    frame = requestAnimationFrame(sync)
    // Autoplay can be refused (power saving, browser settings): show the still.
    v.play().catch(finish)
    return () => {
      finished = true
      window.clearTimeout(start)
      window.clearTimeout(safety)
      cancelAnimationFrame(frame)
      v.removeEventListener("playing", onPlaying)
      v.removeEventListener("ended", finish)
      v.removeEventListener("error", onError, true)
      document.removeEventListener("submit", finish, true)
    }
  }, [intro])

  // ─── Cursor motion ─────────────────────────────────────────────────────────────
  const touch = React.useSyncExternalStore(
    noSubscribe,
    () => window.matchMedia("(hover: none) and (pointer: coarse)").matches,
    () => false,
  )
  const tilts = mode !== null && !reduce && !touch
  // Cursor across the whole page, -1 to 1 from the centre, so it reacts while people type.
  const px = useMotionValue(0)
  const py = useMotionValue(0)
  const sx = useSpring(px, SPRING)
  const sy = useSpring(py, SPRING)
  const rotateY = useTransform(sx, (v) => v * TILT_DEG)
  const rotateX = useTransform(sy, (v) => -v * TILT_DEG)
  const glareX = useTransform(sx, (v) => `${(v * GLARE_TRAVEL * 100) / 0.7}%`)
  const glareY = useTransform(sy, (v) => `${(v * GLARE_TRAVEL * 100) / 0.7}%`)
  const glare = useMotionValue(0)
  const floatY = useMotionValue(0)
  const [idle, setIdle] = React.useState(true)

  React.useEffect(() => {
    if (!tilts) return
    let timer: number | undefined
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return
      px.set(Math.max(-1, Math.min(1, (e.clientX / window.innerWidth) * 2 - 1)))
      py.set(Math.max(-1, Math.min(1, (e.clientY / window.innerHeight) * 2 - 1)))
      animate(glare, 1, { duration: 0.3 })
      setIdle(false)
      window.clearTimeout(timer)
      timer = window.setTimeout(() => setIdle(true), IDLE_MS)
    }
    // Back to the centre when the cursor leaves the window (or the window loses focus).
    const onLeave = () => {
      px.set(0)
      py.set(0)
      animate(glare, 0, { duration: 0.5 })
      window.clearTimeout(timer)
      setIdle(true)
    }
    const onOut = (e: PointerEvent) => !e.relatedTarget && onLeave()
    window.addEventListener("pointermove", onMove, { passive: true })
    document.documentElement.addEventListener("pointerleave", onLeave)
    window.addEventListener("pointerout", onOut)
    window.addEventListener("blur", onLeave)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener("pointermove", onMove)
      document.documentElement.removeEventListener("pointerleave", onLeave)
      window.removeEventListener("pointerout", onOut)
      window.removeEventListener("blur", onLeave)
    }
  }, [tilts, px, py, glare])

  // A slow float once the intro is over, while the cursor rests.
  const floats = mode !== null && !reduce && !intro && idle
  React.useEffect(() => {
    const run = floats
      ? animate(floatY, [floatY.get(), -FLOAT_PX, 0], { duration: 6, ease: "easeInOut", repeat: Infinity, repeatType: "loop" })
      : animate(floatY, 0, { duration: 0.6, ease: "easeOut" })
    return () => run.stop()
  }, [floats, floatY])

  return (
    <div className="login-hero" data-mode={mode ?? undefined} data-phase={mode === "intro" ? phase : undefined} data-testid="login-hero" role="img" aria-label={alt}>
      <div aria-hidden className="login-hero-bg login-hero-bg-grey" />
      <div aria-hidden ref={blue} className="login-hero-bg login-hero-bg-blue" />
      <div aria-hidden className="login-hero-stage">
        <motion.div className="login-hero-float" style={{ y: floatY }}>
          <motion.div className="login-hero-frame" style={tilts ? { rotateX, rotateY, scale: 1.06 } : { scale: 1.06 }}>
            {/* eslint-disable @next/next/no-img-element -- exact video frames; next/image re-encoding would show a jump at the crossfade */}
            <img src={`${ASSETS}/login-poster.webp`} alt="" className="login-hero-poster" decoding="async" />
            {intro && (
              <video
                ref={video}
                className="login-hero-video"
                poster={`${ASSETS}/login-poster.webp`}
                muted
                playsInline
                autoPlay
                preload="auto"
                disablePictureInPicture
                data-testid="login-hero-video"
              >
                <source src={`${ASSETS}/login-intro.webm`} type="video/webm" />
                <source src={`${ASSETS}/login-intro.mp4`} type="video/mp4" />
              </video>
            )}
            <img ref={hero} src={`${ASSETS}/login-hero.webp`} alt="" className="login-hero-still" decoding="async" data-testid="login-hero-still" />
            {/* eslint-enable @next/next/no-img-element */}
            {tilts && (
              <motion.div className="login-hero-glare" style={{ x: glareX, y: glareY, opacity: glare }}>
                <div className="login-hero-glare-light" />
              </motion.div>
            )}
          </motion.div>
        </motion.div>
      </div>
    </div>
  )
}
