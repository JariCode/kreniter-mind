// The date shown at the top of both legal pages. Change it here when either
// text changes.
export const LEGAL_LAST_UPDATED = '29 December 2026'

// Who to contact. From an environment variable, so the address is never in
// the code. Empty when it is not set.
export const LEGAL_CONTACT_EMAIL = (
  import.meta.env.VITE_LEGAL_CONTACT_EMAIL || ''
).trim()

// The app's own address: '/' locally, its folder in production
export const APP_URL = import.meta.env.BASE_URL

// The legal pages have addresses of their own, because Clerk links to them.
// The value is both the path under the app's address and the name of the
// view in the signed-in app.
const LEGAL_PAGES = ['privacy', 'terms']

export function isLegalPage(view) {
  return LEGAL_PAGES.includes(view)
}

export function legalPageUrl(page) {
  return `${APP_URL}${page}`
}

// The legal page a path belongs to ('privacy' or 'terms'), or null. With or
// without a slash at the end.
export function getLegalPage(pathname) {
  const path = pathname.replace(/\/+$/, '')

  return LEGAL_PAGES.find((page) => path === legalPageUrl(page)) || null
}
