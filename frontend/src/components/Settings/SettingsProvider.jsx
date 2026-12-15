import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { saveSettings } from '../../api/settings'
import { getTheme, showTheme, useTheme } from '../../utils/theme'
import { SettingsContext } from './settingsContext'

// What the AI Assistant may do, as in the backend. Each is on unless the
// user has turned it off.
const ASSISTANT_CAPABILITIES = ['calendar', 'timer', 'imageGeneration']

const DEFAULT_ASSISTANT_VOICE = 'cedar'

function readAssistantVoice(settings) {
  return settings?.ai?.assistant?.voice || DEFAULT_ASSISTANT_VOICE
}

function readAssistantCapabilities(settings) {
  const saved = settings?.ai?.assistant?.capabilities

  return Object.fromEntries(
    ASSISTANT_CAPABILITIES.map((capability) => [
      capability,
      saved?.[capability] !== false,
    ])
  )
}

// App applies the user's saved theme before this is rendered, so the theme
// on the page is the saved one when the provider starts. initialSettings
// are the user's saved settings, and onSettingsSaved gets the settings the
// server returns after each save.
function SettingsProvider({
  children,
  initialSettings = null,
  onSettingsSaved,
}) {
  const theme = useTheme()
  const [themeError, setThemeError] = useState('')
  const savedThemeRef = useRef(null)
  const requestedThemeRef = useRef(null)

  const [assistantCapabilities, setAssistantCapabilities] = useState(() =>
    readAssistantCapabilities(initialSettings)
  )
  const [assistantError, setAssistantError] = useState('')
  const savedCapabilitiesRef = useRef(assistantCapabilities)
  // The latest change asked for each capability
  const requestedCapabilitiesRef = useRef({})

  const [assistantVoice, setAssistantVoice] = useState(() =>
    readAssistantVoice(initialSettings)
  )
  const [voiceError, setVoiceError] = useState('')
  const savedVoiceRef = useRef(assistantVoice)
  const requestedVoiceRef = useRef(null)

  // One queue for every save, so saves run one at a time and the last
  // choice is also the last one saved
  const saveQueueRef = useRef(Promise.resolve())
  const onSettingsSavedRef = useRef(onSettingsSaved)

  useEffect(() => {
    onSettingsSavedRef.current = onSettingsSaved
  }, [onSettingsSaved])

  useEffect(() => {
    savedThemeRef.current = getTheme()

    return () => {
      // Signed out: an unfinished save must not change the settings anymore
      requestedThemeRef.current = null
      requestedCapabilitiesRef.current = {}
      requestedVoiceRef.current = null
    }
  }, [])

  const reportSaved = useCallback((savedSettings) => {
    savedCapabilitiesRef.current =
      readAssistantCapabilities(savedSettings)
    savedVoiceRef.current = readAssistantVoice(savedSettings)
    onSettingsSavedRef.current?.(savedSettings)
  }, [])

  // Shown at once and saved in the background. If saving it fails, the page
  // returns to the theme that is saved.
  const changeTheme = useCallback(
    (nextTheme) => {
      const request = { theme: nextTheme }

      requestedThemeRef.current = request
      showTheme(nextTheme)
      setThemeError('')

      saveQueueRef.current = saveQueueRef.current.then(async () => {
        // A newer choice is already waiting
        if (requestedThemeRef.current !== request) {
          return
        }

        try {
          const savedSettings = await saveSettings({
            appearance: { theme: nextTheme },
          })
          savedThemeRef.current = nextTheme
          reportSaved(savedSettings)
        } catch (error) {
          console.error('Failed to save the theme:', error)

          if (requestedThemeRef.current === request) {
            showTheme(savedThemeRef.current)
            setThemeError('The theme could not be saved. Please try again.')
          }
        }
      })
    },
    [reportSaved]
  )

  // Turns one AI Assistant feature on or off. Shown at once and saved in
  // the background; if saving fails, the switch returns to the saved value.
  const changeAssistantCapability = useCallback(
    (capability, enabled) => {
      const request = { enabled }

      requestedCapabilitiesRef.current[capability] = request
      setAssistantCapabilities((current) => ({
        ...current,
        [capability]: enabled,
      }))
      setAssistantError('')

      saveQueueRef.current = saveQueueRef.current.then(async () => {
        // A newer choice for the same feature is already waiting
        if (requestedCapabilitiesRef.current[capability] !== request) {
          return
        }

        try {
          const savedSettings = await saveSettings({
            ai: { assistant: { capabilities: { [capability]: enabled } } },
          })
          reportSaved(savedSettings)
        } catch (error) {
          console.error('Failed to save the AI setting:', error)

          if (requestedCapabilitiesRef.current[capability] === request) {
            setAssistantCapabilities((current) => ({
              ...current,
              [capability]: savedCapabilitiesRef.current[capability],
            }))
            setAssistantError(
              'The AI setting could not be saved. Please try again.'
            )
          }
        }
      })
    },
    [reportSaved]
  )

  // The voice answers are read aloud with. Shown at once and saved in the
  // background; if saving fails, the choice returns to the saved voice.
  const changeAssistantVoice = useCallback(
    (nextVoice) => {
      const request = { voice: nextVoice }

      requestedVoiceRef.current = request
      setAssistantVoice(nextVoice)
      setVoiceError('')

      saveQueueRef.current = saveQueueRef.current.then(async () => {
        // A newer choice is already waiting
        if (requestedVoiceRef.current !== request) {
          return
        }

        try {
          const savedSettings = await saveSettings({
            ai: { assistant: { voice: nextVoice } },
          })
          reportSaved(savedSettings)
        } catch (error) {
          console.error('Failed to save the voice:', error)

          if (requestedVoiceRef.current === request) {
            setAssistantVoice(savedVoiceRef.current)
            setVoiceError('The voice could not be saved. Please try again.')
          }
        }
      })
    },
    [reportSaved]
  )

  const value = useMemo(
    () => ({
      theme,
      themeError,
      changeTheme,
      assistantCapabilities,
      assistantError,
      changeAssistantCapability,
      assistantVoice,
      voiceError,
      changeAssistantVoice,
    }),
    [
      theme,
      themeError,
      changeTheme,
      assistantCapabilities,
      assistantError,
      changeAssistantCapability,
      assistantVoice,
      voiceError,
      changeAssistantVoice,
    ]
  )

  return (
    <SettingsContext.Provider value={value}>
      {children}
    </SettingsContext.Provider>
  )
}

export default SettingsProvider
