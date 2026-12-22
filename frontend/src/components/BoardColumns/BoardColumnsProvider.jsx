import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  createBoardColumn,
  createDefaultBoardColumns,
  deleteBoardColumn,
  getBoardColumns,
  saveBoardColumnOrder,
  updateBoardColumn,
} from '../../api/boardColumns'
import {
  BoardColumnsContext,
  toBoardProjectId,
} from './boardColumnsContext'

function sortByOrder(columns) {
  return [...columns].sort((a, b) => a.order - b.order)
}

function isOnBoard(column, boardProjectId) {
  return (
    String(column.projectId || '') === String(boardProjectId || '')
  )
}

// Fetches every board column once (GET /api/board-columns) and shares the
// list with the whole app. Every change goes through the actions below,
// which update this one list, so no view can show stale or hardcoded
// columns.
function BoardColumnsProvider({ children }) {
  const [columns, setColumns] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  // Grows at the start of every read and every column change. A read only
  // shows its result when nothing newer has started meanwhile, so a stale
  // read cannot undo a newer read or the user's change.
  const changeCountRef = useRef(0)
  // Grows at the start of every read. Loading ends when the latest read
  // has finished or failed, also when a column change made its result
  // stale, so a skipped read cannot end loading before the latest one.
  const readCountRef = useRef(0)
  // The number of updates asked for each column, by column id
  const columnUpdatesRef = useRef(new Map())

  const refreshColumns = useCallback(async () => {
    const readCount = ++changeCountRef.current
    const read = ++readCountRef.current

    try {
      const data = await getBoardColumns()

      if (changeCountRef.current === readCount) {
        setColumns(data)
        setError('')
      }

      return data
    } catch (refreshError) {
      if (changeCountRef.current === readCount) {
        setError(refreshError.message)
      }

      throw refreshError
    } finally {
      if (readCountRef.current === read) {
        setLoading(false)
      }
    }
  }, [])

  // Initial load. State is only set from the promise callbacks, and not at
  // all once the provider has unmounted.
  useEffect(() => {
    let cancelled = false
    const readCount = ++changeCountRef.current
    const read = ++readCountRef.current

    getBoardColumns()
      .then((data) => {
        if (!cancelled && changeCountRef.current === readCount) {
          setColumns(data)
          setError('')
        }
      })
      .catch((loadError) => {
        console.error('Failed to load board columns:', loadError)

        if (!cancelled && changeCountRef.current === readCount) {
          setError(loadError.message)
        }
      })
      .finally(() => {
        if (!cancelled && readCountRef.current === read) {
          setLoading(false)
        }
      })

    return () => {
      cancelled = true
    }
  }, [])

  // The columns of one board, in display order. projectId may be a
  // project id, or ''/null/'no-project' for the no-project board.
  const getColumnsForProject = useCallback(
    (projectId) => {
      const boardProjectId = toBoardProjectId(projectId)

      return sortByOrder(
        columns.filter((column) =>
          isOnBoard(column, boardProjectId)
        )
      )
    },
    [columns]
  )

  const columnsById = useMemo(
    () =>
      new Map(
        columns.map((column) => [String(column._id), column])
      ),
    [columns]
  )

  // A task's status is its column; null when the column is missing.
  const getTaskColumn = useCallback(
    (task) =>
      task?.columnId
        ? columnsById.get(String(task.columnId)) || null
        : null,
    [columnsById]
  )

  // Whether a task is not started, in progress or completed, read from
  // its column's category -- tasks have no status field of their own.
  // A task whose column is missing counts as not started.
  const getTaskCategory = useCallback(
    (task) => getTaskColumn(task)?.category || 'todo',
    [getTaskColumn]
  )

  const createColumn = useCallback(
    async ({ projectId, name, color, category }) => {
      changeCountRef.current += 1

      await createBoardColumn({
        projectId: toBoardProjectId(projectId),
        name,
        color,
        category,
      })

      // A new column is placed after its group's last column, which
      // shifts the columns after it, so the whole list is re-read rather
      // than patched locally.
      return refreshColumns()
    },
    [refreshColumns]
  )

  const createDefaultColumns = useCallback(
    async (projectId) => {
      changeCountRef.current += 1

      await createDefaultBoardColumns(toBoardProjectId(projectId))

      return refreshColumns()
    },
    [refreshColumns]
  )

  const updateColumn = useCallback(async (id, fields) => {
    changeCountRef.current += 1
    // Only the latest update of a column is shown: two quick updates may
    // be answered in the other order
    const update = (columnUpdatesRef.current.get(String(id)) || 0) + 1
    columnUpdatesRef.current.set(String(id), update)

    const updated = await updateBoardColumn(id, fields)

    if (columnUpdatesRef.current.get(String(id)) !== update) {
      return updated
    }

    setColumns((current) =>
      current.map((column) =>
        column._id === updated._id ? updated : column
      )
    )

    return updated
  }, [])

  // Saves a new order for one board. Applied locally first so a drag
  // feels immediate; on failure the list is re-read from the server.
  const reorderColumns = useCallback(
    async (projectId, columnIds) => {
      changeCountRef.current += 1

      const boardProjectId = toBoardProjectId(projectId)
      const orderById = new Map(
        columnIds.map((id, index) => [String(id), index])
      )

      setColumns((current) =>
        current.map((column) =>
          isOnBoard(column, boardProjectId) &&
          orderById.has(String(column._id))
            ? { ...column, order: orderById.get(String(column._id)) }
            : column
        )
      )

      try {
        await saveBoardColumnOrder(boardProjectId, columnIds)
      } catch (reorderError) {
        await refreshColumns().catch(() => {})
        throw reorderError
      }
    },
    [refreshColumns]
  )

  const deleteColumn = useCallback(
    async (id, moveTo) => {
      changeCountRef.current += 1

      const result = await deleteBoardColumn(id, moveTo)

      await refreshColumns()

      return result
    },
    [refreshColumns]
  )

  const value = useMemo(
    () => ({
      columns,
      loading,
      error,
      refreshColumns,
      getColumnsForProject,
      getTaskColumn,
      getTaskCategory,
      createColumn,
      createDefaultColumns,
      updateColumn,
      reorderColumns,
      deleteColumn,
    }),
    [
      columns,
      loading,
      error,
      refreshColumns,
      getColumnsForProject,
      getTaskColumn,
      getTaskCategory,
      createColumn,
      createDefaultColumns,
      updateColumn,
      reorderColumns,
      deleteColumn,
    ]
  )

  return (
    <BoardColumnsContext.Provider value={value}>
      {children}
    </BoardColumnsContext.Provider>
  )
}

export default BoardColumnsProvider
