import { useSyncExternalStore } from 'react'

// The theme is saved in the user's settings (PUT /api/settings). The browser
// only keeps a copy, which public/theme-init.js reads before the first paint.
export const THEME_STORAGE_KEY = 'kreniter-theme'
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

// Shows a theme and remembers it for the next page load
export function applyTheme(theme) {
  showTheme(theme)

  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, getTheme())
  } catch {
    // Not remembered: the theme still comes from the user's settings
  }
}

// Back to the default theme for the landing page, so the next user of the
// browser does not start with the previous user's theme
export function resetTheme() {
  showTheme(DEFAULT_THEME)

  try {
    window.localStorage.removeItem(THEME_STORAGE_KEY)
  } catch {
    // Nothing was stored
  }
}

export function useTheme() {
  return useSyncExternalStore(subscribe, getTheme)
}
