'use client'

import { useSyncExternalStore } from 'react'

const storageKey = 'lifeos.demo-mode'
const changeEvent = 'lifeos:demo-mode-changed'
let lastMode = false

export function getDemoMode() {
  try {
    lastMode = window.sessionStorage.getItem(storageKey) === 'true'
  } catch {
    // Keep demo writes isolated if session storage becomes unavailable mid-session.
  }
  return lastMode
}

function subscribe(notify: () => void) {
  window.addEventListener(changeEvent, notify)
  return () => window.removeEventListener(changeEvent, notify)
}

export function useDemoMode() {
  return useSyncExternalStore(subscribe, getDemoMode, () => false)
}

export function setDemoMode(active: boolean) {
  try {
    if (active) window.sessionStorage.setItem(storageKey, 'true')
    else window.sessionStorage.removeItem(storageKey)
  } catch {
    return false
  }

  lastMode = active
  window.dispatchEvent(new Event(changeEvent))
  return true
}
