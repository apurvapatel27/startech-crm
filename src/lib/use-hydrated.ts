"use client"

import { useSyncExternalStore } from "react"

const noop = () => () => {}

/** False in the server HTML and during hydration, true once this component is interactive. */
export function useHydrated() {
  return useSyncExternalStore(
    noop,
    () => true,
    () => false,
  )
}
