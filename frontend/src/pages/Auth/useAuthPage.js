import { useCallback, useEffect, useState } from 'react'
import { APP_URL, getLegalPage } from '../../components/Legal/legal'

// The app's own sign-in and sign-up pages. Clerk is told about these in
// ThemedClerkProvider, so it never sends anyone to its Account Portal.
export const SIGN_IN_URL = `${APP_URL}sign-in`
export const SIGN_UP_URL = `${APP_URL}sign-up`

// Which page an address belongs to: 'sign-in', 'sign-up' or null. Clerk's
// invitation links work at any address of the app: it adds the ticket, and
// tells whether the invited person already has an account.
function getAuthPage({ pathname, search }) {
  const params = new URLSearchParams(search)

  if (params.has('__clerk_ticket') || params.has('__clerk_invitation_token')) {
    return params.get('__clerk_status') === 'sign_in' ? 'sign-in' : 'sign-up'
  }

  const path = pathname.replace(/\/+$/, '')

  if (path === SIGN_IN_URL) {
    return 'sign-in'
  }

  return path === SIGN_UP_URL ? 'sign-up' : null
}

export function useAuthPage() {
  const [authPage, setAuthPage] = useState(() => getAuthPage(window.location))

  useEffect(() => {
    function handlePopState() {
      // A legal page is on top of the form, which stays as it is
      if (!getLegalPage(window.location.pathname)) {
        setAuthPage(getAuthPage(window.location))
      }
    }

    window.addEventListener('popstate', handlePopState)

    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  // After signing in: the app's own address, without Clerk's step or ticket
  const leaveAuthPage = useCallback(() => {
    window.history.replaceState(window.history.state, '', APP_URL)
    setAuthPage(null)
  }, [])

  return { authPage, leaveAuthPage }
}
