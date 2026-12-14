import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { saveSettings } from '../../api/settings'
import {
  applyTheme,
  getTheme,
  showTheme,
  THEME_STORAGE_KEY,
  THEMES,
  useTheme,
} from '../../utils/theme'
import { SettingsContext } from './settingsContext'

// App applies the user's saved theme before this is rendered, so the theme
// on the page is the saved one when the provider starts.
function SettingsProvider({ children }) {
  const theme = useTheme()
  const [themeError, setThemeError] = useState('')
  const savedThemeRef = useRef(null)
  const requestedThemeRef = useRef(null)
  const saveQueueRef = useRef(Promise.resolve())

  useEffect(() => {
    savedThemeRef.current = getTheme()

    // Another tab changed the theme. It also saved it, so only show it here.
    function handleStorage(event) {
      if (
        event.key === THEME_STORAGE_KEY &&
        THEMES.includes(event.newValue)
      ) {
        savedThemeRef.current = event.newValue
        showTheme(event.newValue)
      }
    }

    window.addEventListener('storage', handleStorage)

    return () => {
      window.removeEventListener('storage', handleStorage)

      // Signed out: an unfinished save must not change the theme anymore
      requestedThemeRef.current = null
    }
  }, [])

  // Shown at once and saved in the background. Saves run one at a time, so
  // the last choice is also the last one saved. If saving it fails, the page
  // returns to the theme that is saved.
  const changeTheme = useCallback((nextTheme) => {
    const request = { theme: nextTheme }

    requestedThemeRef.current = request
    applyTheme(nextTheme)
    setThemeError('')

    saveQueueRef.current = saveQueueRef.current.then(async () => {
      // A newer choice is already waiting
      if (requestedThemeRef.current !== request) {
        return
      }

      try {
        await saveSettings({ appearance: { theme: nextTheme } })
        savedThemeRef.current = nextTheme
      } catch (error) {
        console.error('Failed to save the theme:', error)

        if (requestedThemeRef.current === request) {
          applyTheme(savedThemeRef.current)
          setThemeError('The theme could not be saved. Please try again.')
        }
      }
    })
  }, [])

  const value = useMemo(
    () => ({ theme, themeError, changeTheme }),
    [theme, themeError, changeTheme]
  )

  return (
    <SettingsContext.Provider value={value}>
      {children}
    </SettingsContext.Provider>
  )
}

export default SettingsProvider
