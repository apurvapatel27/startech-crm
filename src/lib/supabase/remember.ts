import type { CookieOptions } from "@supabase/ssr"

// "Remember me" on the login page. Unticked, sign-in sets this marker as a session cookie, and
// the Supabase auth cookies are written without an expiry too (at sign-in and on every refresh in
// the proxy), so the browser drops them all when it closes. No marker = remembered, which is also
// how sessions from before this setting behave.
export const REMEMBER_COOKIE = "crm-remember"
export const FORGET = "0"

export const isRemembered = (cookies: { get(name: string): { value: string } | undefined }) =>
  cookies.get(REMEMBER_COOKIE)?.value !== FORGET

/** Cookie options for an auth cookie: unchanged when remembered, without an expiry otherwise. Deletions keep their maxAge 0. */
export const authCookieOptions = (options: CookieOptions, remember: boolean): CookieOptions =>
  remember || options.maxAge === 0 ? options : { ...options, maxAge: undefined, expires: undefined }
