import { useSyncExternalStore } from 'react'

// one place that knows if a newer build is waiting
let waiting = false
let apply: (() => void) | null = null
const subs = new Set<() => void>()
const emit = () => subs.forEach((f) => f())

export const setWaiting = (v: boolean, fn?: () => void) => {
  waiting = v
  if (fn) apply = fn
  emit()
}
export const useWaiting = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f)
      return () => subs.delete(f)
    },
    () => waiting,
  )
export const applyUpdate = () => apply?.()

// asks the server for a newer build, true when one is waiting
export const checkNow = async () => {
  const reg = await navigator.serviceWorker?.getRegistration()
  if (!reg) return false
  await reg.update().catch(() => {})
  const sw = reg.installing
  if (sw)
    await new Promise<void>((r) => {
      const done = () => sw.state !== 'installing' && r()
      sw.addEventListener('statechange', done)
      setTimeout(r, 8000)
    })
  return waiting || !!reg.waiting
}

export const BUILD = { sha: __BUILD_SHA__, at: __BUILD_TIME__, version: __APP_VERSION__ }
