import { createContext } from 'react'

// Holds the active timer. Provided by TimeTrackerProvider and read through
// useTimeTracker.
export const TimeTrackerContext = createContext(null)
