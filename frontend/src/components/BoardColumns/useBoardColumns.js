import { useContext } from 'react'
import { BoardColumnsContext } from './boardColumnsContext'

// The one way components read and change board columns, so the task board,
// the task form's column menu and each card's column menu always show the
// same list.
export function useBoardColumns() {
  const context = useContext(BoardColumnsContext)

  if (!context) {
    throw new Error(
      'useBoardColumns must be used inside BoardColumnsProvider'
    )
  }

  return context
}
