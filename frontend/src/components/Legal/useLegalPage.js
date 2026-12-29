import { useCallback, useEffect, useRef, useState } from 'react'
import { APP_URL, getLegalPage, legalPageUrl } from './legal'

// The legal page that is open ('privacy', 'terms' or null). It comes from
// the address, so opening the address directly, reloading and the browser's
// back and forward buttons all work.
export function useLegalPage() {
  const [legalPage, setLegalPage] = useState(() =>
    getLegalPage(window.location.pathname)
  )
  const goingBackRef = useRef(false)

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

    if (getLegalPage(location.pathname)) {
      // From one legal page to the other: closing still returns to the view
      history.replaceState(history.state, '', legalPageUrl(page))
    } else {
      history.pushState(
        { ...history.state, legalOpenedInApp: true },
        '',
        legalPageUrl(page)
      )
    }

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
    history.replaceState(history.state, '', APP_URL + location.hash)
    setLegalPage(null)
  }, [])

  return { legalPage, openLegalPage, closeLegalPage }
}
