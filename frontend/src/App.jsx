import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
} from 'react'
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
import { resetTheme, showTheme } from './utils/theme'
import { AppSessionContext } from './appSession'

function App() {
  const { isLoaded, isSignedIn } = useUser()
  const { getToken } = useAuth()

  const [authInitialized, setAuthInitialized] =
    useState(false)
  const [authError, setAuthError] = useState('')
  const [authAttempt, setAuthAttempt] = useState(0)
  // A new value mounts the whole signed-in app again (restartApp)
  const [sessionKey, setSessionKey] = useState(0)

  // After the app data is deleted: open the Dashboard and let every
  // provider and view load its now empty data again, without a reload
  const restartApp = useCallback(() => {
    window.history.replaceState(
      { ...window.history.state, activeView: 'dashboard' },
      ''
    )
    setSessionKey((current) => current + 1)
  }, [])

  const appSession = useMemo(() => ({ restartApp }), [restartApp])

  function retryAuth() {
    setAuthError('')
    setAuthAttempt((current) => current + 1)
  }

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
          showTheme(user?.settings?.appearance?.theme)
          setAuthInitialized(true)
        }
      } catch (error) {
        if (!cancelled) {
          console.error(
            'Failed to initialize authentication:',
            error
          )

          // Shown instead of an empty page, with a way to try again
          setAuthError(
            error.message || 'Kreniter Mind could not be loaded.'
          )
        }
      }
    }

    initializeAuth()

    return () => {
      cancelled = true
    }
  }, [isLoaded, isSignedIn, getToken, authAttempt])

  if (!isLoaded) {
    return null
  }

  if (!isSignedIn) {
    return <LandingPage />
  }

  if (authError) {
    return (
      <main className="app-load-error" role="alert">
        <h1>Kreniter Mind could not be loaded</h1>
        <p>{authError}</p>
        <button
          id="app-load-retry"
          type="button"
          onClick={retryAuth}
        >
          Try again
        </button>
      </main>
    )
  }

  if (!authInitialized) {
    return null
  }

  return (
    <AppSessionContext.Provider value={appSession}>
      <SettingsProvider key={sessionKey}>
        <TimeTrackerProvider>
          <BoardColumnsProvider>
            <Dashboard />
          </BoardColumnsProvider>
        </TimeTrackerProvider>
      </SettingsProvider>
    </AppSessionContext.Provider>
  )
}

export default App