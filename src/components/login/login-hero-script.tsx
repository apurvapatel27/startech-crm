import { INTRO_ATTR, INTRO_PLAYED_KEY } from "./intro-constants"

// Runs before the login panel paints: play the intro once per browser session, never with
// reduced motion, and on phones not at all (they show the banner, not the panel). The panel
// shows the matching first frame or the final still from this alone, before React loads.
const script = `(function(){var d=document.documentElement,p="still";try{if(!sessionStorage.getItem("${INTRO_PLAYED_KEY}")&&!matchMedia("(prefers-reduced-motion: reduce)").matches&&matchMedia("(min-width: 900px)").matches){p="play";sessionStorage.setItem("${INTRO_PLAYED_KEY}","1")}}catch(e){}d.setAttribute("${INTRO_ATTR}",p)})()`

export function LoginHeroScript() {
  return <script dangerouslySetInnerHTML={{ __html: script }} />
}
