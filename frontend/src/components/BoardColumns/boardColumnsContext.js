import { createContext } from 'react'

// Holds every board column of the signed-in user. Provided by
// BoardColumnsProvider and read through useBoardColumns.
export const BoardColumnsContext = createContext(null)

// "No project" boards are stored with projectId null; the Tasks view and
// the task form use '' or the 'no-project' sentinel for the same board.
export function toBoardProjectId(projectId) {
  if (!projectId || projectId === 'no-project') {
    return null
  }

  return typeof projectId === 'object'
    ? String(projectId._id)
    : String(projectId)
}
