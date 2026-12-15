import { useSyncExternalStore } from 'react'

// The theme is saved in the user's settings (PUT /api/settings) and arrives
// with /users/me. Until then, and on the landing page, the page is dark.
export const DEFAULT_THEME = 'dark'
export const THEMES = ['dark', 'light']

const listeners = new Set()

export function getTheme() {
  return document.documentElement.getAttribute('data-theme') === 'light'
    ? 'light'
    : DEFAULT_THEME
}

function subscribe(listener) {
  listeners.add(listener)

  return () => listeners.delete(listener)
}

// Shows a theme on the page. The token values in index.css do the rest.
export function showTheme(theme) {
  const nextTheme = THEMES.includes(theme) ? theme : DEFAULT_THEME

  document.documentElement.setAttribute('data-theme', nextTheme)
  listeners.forEach((listener) => listener())
}

// Back to the default theme for the landing page, so the next user of the
// browser does not start with the previous user's theme
export function resetTheme() {
  showTheme(DEFAULT_THEME)
}

export function useTheme() {
  return useSyncExternalStore(subscribe, getTheme)
}
