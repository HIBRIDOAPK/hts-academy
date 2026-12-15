'use client'
import { useSyncExternalStore, type ReactNode } from 'react'

const subscribe = () => () => {}
const browser = () => true
const server = () => false

// Keep the private Worker's render and hydration pass identical. Only the
// browser can evaluate the compiled MDX module in the existing client.
export function MdxBoundary({ defer, children }: { defer: boolean; children: ReactNode }) {
  const hydrated = useSyncExternalStore(subscribe, browser, server)
  if (defer && !hydrated) return <div aria-busy="true" data-lesson-pending="" />
  return <>{children}</>
}
