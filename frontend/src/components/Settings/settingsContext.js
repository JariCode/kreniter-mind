import { createContext } from 'react'

// Holds the signed-in user's settings. Provided by SettingsProvider and
// read through useSettings.
export const SettingsContext = createContext(null)
