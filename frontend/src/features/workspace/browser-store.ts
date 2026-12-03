'use client'

import { useMemo, useSyncExternalStore } from 'react'

import { getDemoMode, useDemoMode } from './demo-mode'

export function createBrowserStore<T>(key: string, empty: T, parse: (stored: unknown) => T, demoValue?: () => T) {
  const changeEvent = `${key}:changed`

  function decode(raw: string | null, demo: boolean) {
    if (raw === null) return demo && demoValue ? demoValue() : empty

    try {
      return parse(JSON.parse(raw))
    } catch {
      return empty
    }
  }

  function storageForMode(demo: boolean) {
    return demo ? window.sessionStorage : window.localStorage
  }

  function read(demo: boolean) {
    try {
      return storageForMode(demo).getItem(key)
    } catch {
      return null
    }
  }

  function subscribe(notify: () => void) {
    function onStorage(event: StorageEvent) {
      if (event.key === key || event.key === null) notify()
    }

    window.addEventListener('storage', onStorage)
    window.addEventListener(changeEvent, notify)
    return () => {
      window.removeEventListener('storage', onStorage)
      window.removeEventListener(changeEvent, notify)
    }
  }

  function useValue() {
    const demo = useDemoMode()
    const raw = useSyncExternalStore(subscribe, () => read(demo), () => null)
    return useMemo(() => decode(raw, demo), [raw, demo])
  }

  function update(mutate: (current: T) => T) {
    try {
      const demo = getDemoMode()
      const storage = storageForMode(demo)
      const current = decode(storage.getItem(key), demo)
      const next = mutate(current)
      if (next === current) return true
      storage.setItem(key, JSON.stringify(next))
    } catch {
      return false
    }

    // Browsers dispatch the storage event only in other tabs.
    window.dispatchEvent(new Event(changeEvent))
    return true
  }

  return { useValue, update }
}
