import { useCallback, useEffect, useRef, useState } from 'react'
import { isApiIdle } from '../../api/api'
import { APP_URL, getLegalPage, legalPageUrl } from './legal'

// The view under a page opened from its address is ready when it has loaded
// its data and nothing new has started for QUIET_MS. A slow server does not
// keep the page away for longer than MAX_WAIT_MS.
const CHECK_INTERVAL_MS = 50
const QUIET_MS = 150
const MAX_WAIT_MS = 3000

// The legal page that is open ('privacy', 'terms' or null). It comes from
// the address, so opening the address directly, reloading and the browser's
// back and forward buttons all work. viewShown tells that the view under it
// (the landing page or the app) is on the screen: a page opened from its
// address waits for that view to be ready, so the view is not seen changing
// behind it. Opened in the app, it is shown at once.
export function useLegalPage(viewShown) {
  const [legalPage, setLegalPage] = useState(() =>
    getLegalPage(window.location.pathname)
  )
  const goingBackRef = useRef(false)
  const [viewReady, setViewReady] = useState(legalPage === null)

  useEffect(() => {
    if (!viewShown || viewReady) {
      return
    }

    let waited = 0
    let quiet = 0

    const interval = setInterval(() => {
      waited += CHECK_INTERVAL_MS
      quiet = isApiIdle() ? quiet + CHECK_INTERVAL_MS : 0

      if (quiet >= QUIET_MS || waited >= MAX_WAIT_MS) {
        setViewReady(true)
      }
    }, CHECK_INTERVAL_MS)

    return () => clearInterval(interval)
  }, [viewShown, viewReady])

  useEffect(() => {
    function handlePopState() {
      goingBackRef.current = false
      setLegalPage(getLegalPage(window.location.pathname))
    }

    window.addEventListener('popstate', handlePopState)

    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  const openLegalPage = useCallback((page) => {
    const { history, location } = window
    // Clerk keeps the step of its form in the hash and an invitation in the
    // query, and follows the address: without them the form would start over
    const url = legalPageUrl(page) + location.search + location.hash

    if (getLegalPage(location.pathname)) {
      // From one legal page to the other: closing still returns to the view
      history.replaceState(history.state, '', url)
    } else {
      history.pushState(
        { ...history.state, legalOpenedInApp: true },
        '',
        url
      )
    }

    setViewReady(true)
    setLegalPage(page)
  }, [])

  const closeLegalPage = useCallback(() => {
    const { history, location } = window

    // Already on the way back to the previous address
    if (goingBackRef.current) {
      return
    }

    if (history.state?.legalOpenedInApp) {
      goingBackRef.current = true
      history.back()
      return
    }

    // Opened from its address: there is no earlier view to return to
    history.replaceState(
      history.state,
      '',
      APP_URL + location.search + location.hash
    )
    setLegalPage(null)
  }, [])

  return {
    legalPage: viewReady ? legalPage : null,
    openLegalPage,
    closeLegalPage,
  }
}
