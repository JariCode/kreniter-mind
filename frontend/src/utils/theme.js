import { useSyncExternalStore } from 'react'

// The theme is saved in the user's settings (PUT /api/settings) and arrives
// with /users/me. Until then, and on the landing page, the page is dark.
export const DEFAULT_THEME = 'dark'

// The token values of each theme are in index.css, and the backend has the
// same values in utils/settingsValidation.js. The mode is for the rules that
// all light themes share.
export const THEMES = [
  { value: 'light', label: 'Light', mode: 'light' },
  { value: 'rose-gold', label: 'Rose Gold', mode: 'light' },
  { value: 'nordic', label: 'Nordic', mode: 'light' },
  { value: 'sage', label: 'Sage', mode: 'light' },
  { value: 'dark', label: 'Dark', mode: 'dark' },
  { value: 'midnight', label: 'Midnight', mode: 'dark' },
  { value: 'forest', label: 'Forest', mode: 'dark' },
  { value: 'sunset', label: 'Sunset', mode: 'dark' },
]

const listeners = new Set()

// An unknown or removed theme becomes the default one
function findTheme(value) {
  return (
    THEMES.find((theme) => theme.value === value) ||
    THEMES.find((theme) => theme.value === DEFAULT_THEME)
  )
}

export function getTheme() {
  return findTheme(document.documentElement.getAttribute('data-theme')).value
}

function subscribe(listener) {
  listeners.add(listener)

  return () => listeners.delete(listener)
}

// Shows a theme on the page. The token values in index.css do the rest.
export function showTheme(theme) {
  const { value, mode } = findTheme(theme)

  document.documentElement.setAttribute('data-theme', value)
  document.documentElement.setAttribute('data-theme-mode', mode)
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
