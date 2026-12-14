import { useEffect, useLayoutEffect, useState } from 'react'
import { useAuth, useUser } from '@clerk/react'

import LandingPage from './pages/LandingPage/LandingPage'
import Dashboard from './pages/Dashboard/Dashboard'
import { getCurrentUser } from './api/userApi'
import { setAuthTokenGetter } from './api/api'
import {
  TimeTrackerProvider,
} from './components/TimeTracker/TimeTracker'
import BoardColumnsProvider from './components/BoardColumns/BoardColumnsProvider'
import SettingsProvider from './components/Settings/SettingsProvider'
import { applyTheme, resetTheme } from './utils/theme'

function App() {
  const { isLoaded, isSignedIn } = useUser()
  const { getToken } = useAuth()

  const [authInitialized, setAuthInitialized] =
    useState(false)

  // The landing page is always dark. A layout effect, so that signing out
  // does not show it in the light theme first.
  useLayoutEffect(() => {
    if (isLoaded && !isSignedIn) {
      resetTheme()
    }
  }, [isLoaded, isSignedIn])

  useEffect(() => {
    if (!isLoaded) {
      return
    }

    if (!isSignedIn) {
      setAuthInitialized(false)

      window.history.replaceState({}, '')

      return
    }

    let cancelled = false

    async function initializeAuth() {
      try {
        setAuthTokenGetter(getToken)

        const { user } = await getCurrentUser(getToken)

        if (!cancelled) {
          // Before the app is shown, so it never appears in the wrong theme
          applyTheme(user?.settings?.appearance?.theme)
          setAuthInitialized(true)
        }
      } catch (error) {
        if (!cancelled) {
          console.error(
            'Failed to initialize authentication:',
            error
          )
        }
      }
    }

    initializeAuth()

    return () => {
      cancelled = true
    }
  }, [isLoaded, isSignedIn, getToken])

  if (!isLoaded) {
    return null
  }

  if (!isSignedIn) {
    return <LandingPage />
  }

  if (!authInitialized) {
    return null
  }

  return (
    <SettingsProvider>
      <TimeTrackerProvider>
        <BoardColumnsProvider>
          <Dashboard />
        </BoardColumnsProvider>
      </TimeTrackerProvider>
    </SettingsProvider>
  )
}

export default App