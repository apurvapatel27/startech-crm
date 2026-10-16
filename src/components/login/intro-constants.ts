// Plain module (no "use client") so the server-rendered script gets real strings.

/** sessionStorage: the login intro has played in this browser session. */
export const INTRO_PLAYED_KEY = "crm.login.introPlayed"
/** On <html>: "play" or "still", decided before first paint so return visits never flash the intro's first frame. */
export const INTRO_ATTR = "data-login-intro"
