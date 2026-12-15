import { useContext } from 'react'
import { TimeTrackerContext } from './timeTrackerContext'

export function useTimeTracker() {
  const context = useContext(TimeTrackerContext)

  if (!context) {
    throw new Error(
      'useTimeTracker must be used inside TimeTrackerProvider'
    )
  }

  return context
}
