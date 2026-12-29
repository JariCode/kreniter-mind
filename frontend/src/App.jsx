import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
} from 'react'
import { useAuth, useUser } from '@clerk/react'

import LandingPage from './pages/LandingPage/LandingPage'
import AuthPage from './pages/Auth/AuthPage'
import { useAuthPage } from './pages/Auth/useAuthPage'
import Dashboard from './pages/Dashboard/Dashboard'
import LegalModal from './components/Legal/LegalModal'
import { useLegalPage } from './components/Legal/useLegalPage'
import { useClerkLegalLinks } from './components/Legal/useClerkLegalLinks'
import { getCurrentUser } from './api/userApi'
import { setAuthTokenGetter } from './api/api'
import {
  TimeTrackerProvider,
} from './components/TimeTracker/TimeTracker'
import BoardColumnsProvider from './components/BoardColumns/BoardColumnsProvider'
import SettingsProvider from './components/Settings/SettingsProvider'
import NotificationsProvider from './components/Notifications/NotificationsProvider'
import { resetTheme, showTheme } from './utils/theme'
import { AppSessionContext } from './appSession'

function App() {
  const { isLoaded, isSignedIn } = useUser()
  const { getToken, sessionId } = useAuth()

  // Both belong to one Clerk session. Every sign-in has a new session, so
  // after signing out and in again the app is loaded again from the start,
  // without resetting anything on sign-out.
  const [initializedSessionId, setInitializedSessionId] =
    useState(null)
  const [authFailure, setAuthFailure] = useState(null)
  const [authAttempt, setAuthAttempt] = useState(0)
  // A new value mounts the whole signed-in app again (restartApp)
  const [sessionKey, setSessionKey] = useState(0)
  // The user's saved settings, kept up to date by SettingsProvider so that
  // a restart starts from the latest ones
  const [userSettings, setUserSettings] = useState(null)

  // After the app data is deleted: open the Dashboard and let every
  // provider and view load its now empty data again, without a reload
  const restartApp = useCallback(() => {
    window.history.replaceState(
      { ...window.history.state, activeView: 'dashboard' },
      ''
    )
    setSessionKey((current) => current + 1)
  }, [])

  const authInitialized =
    Boolean(sessionId) && initializedSessionId === sessionId
  const authError =
    authFailure && authFailure.sessionId === sessionId
      ? authFailure.message
      : ''

  const viewShown =
    isLoaded && (!isSignedIn || authInitialized || Boolean(authError))
  const { legalPage, openLegalPage, closeLegalPage } =
    useLegalPage(viewShown)

  useClerkLegalLinks(openLegalPage)

  const { authPage, leaveAuthPage } = useAuthPage()

  // Before the Dashboard, which reads its view from the hash of the address
  useLayoutEffect(() => {
    if (isSignedIn && authPage) {
      leaveAuthPage()
    }
  }, [isSignedIn, authPage, leaveAuthPage])

  const appSession = useMemo(
    () => ({ restartApp, openLegalPage }),
    [restartApp, openLegalPage]
  )

  function retryAuth() {
    setAuthFailure(null)
    setAuthAttempt((current) => current + 1)
  }

  // The landing page is always dark. A layout effect, so that signing out
  // does not show it in the user's theme first.
  useLayoutEffect(() => {
    if (isLoaded && !isSignedIn) {
      resetTheme()
    }
  }, [isLoaded, isSignedIn])

  useEffect(() => {
    if (!isLoaded) {
      return
    }

    if (!isSignedIn || !sessionId) {
      window.history.replaceState({}, '')

      return
    }

    let cancelled = false
    const currentSessionId = sessionId

    async function initializeAuth() {
      try {
        setAuthTokenGetter(getToken)

        let result

        try {
          result = await getCurrentUser(getToken)
        } catch (error) {
          // Right after sign-in the first token is sometimes rejected.
          // Try once more with a fresh token before showing the error.
          if (error?.status !== 401 || cancelled) {
            throw error
          }

          result = await getCurrentUser(getToken, { skipCache: true })
        }

        const { user } = result

        if (!cancelled) {
          // Before the app is shown, so it never appears in the wrong theme
          showTheme(user?.settings?.appearance?.theme)
          setUserSettings(user?.settings || null)
          setInitializedSessionId(currentSessionId)
        }
      } catch (error) {
        if (!cancelled) {
          console.error(
            'Failed to initialize authentication:',
            error
          )

          // Shown instead of an empty page, with a way to try again
          setAuthFailure({
            sessionId: currentSessionId,
            message:
              error.message || 'Kreniter Mind could not be loaded.',
          })
        }
      }
    }

    initializeAuth()

    return () => {
      cancelled = true
    }
  }, [isLoaded, isSignedIn, sessionId, getToken, authAttempt])

  if (!isLoaded) {
    return authPage && <AuthPage page={authPage} clerkLoaded={false} />
  }

  // On top of whatever is shown, also without signing in: Clerk's sign-in
  // form links to these.
  const legalModal = legalPage && (
    <LegalModal
      page={legalPage}
      onOpenPage={openLegalPage}
      onClose={closeLegalPage}
    />
  )

  if (!isSignedIn) {
    return (
      <>
        {authPage ? <AuthPage page={authPage} clerkLoaded /> : <LandingPage />}
        {legalModal}
      </>
    )
  }

  if (authError) {
    return (
      <>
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
        {legalModal}
      </>
    )
  }

  if (!authInitialized) {
    return null
  }

  return (
    <AppSessionContext.Provider value={appSession}>
      <SettingsProvider
        key={sessionKey}
        initialSettings={userSettings}
        onSettingsSaved={setUserSettings}
      >
        <NotificationsProvider>
          <TimeTrackerProvider>
            <BoardColumnsProvider>
              <Dashboard />
            </BoardColumnsProvider>
          </TimeTrackerProvider>
        </NotificationsProvider>
      </SettingsProvider>
      {legalModal}
    </AppSessionContext.Provider>
  )
}

export default App