import { useEffect, useState } from 'react'
import './BoardColumns.css'

// Confirms deleting a column. Its tasks move to another column the user
// picks; with tasks and no other column the delete is not possible. Warns
// when the board would be left without a Completed column.
function ColumnDeleteDialog({
  column,
  otherColumns,
  taskCount,
  deleting,
  onCancel,
  onConfirm,
}) {
  const [moveTo, setMoveTo] = useState(
    otherColumns[0]?._id || ''
  )

  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === 'Escape' && !deleting) {
        onCancel()
      }
    }

    window.addEventListener('keydown', handleKeyDown)

    return () => {
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [deleting, onCancel])

  const blocked = taskCount > 0 && otherColumns.length === 0

  const leavesNoCompleted = !otherColumns.some(
    (item) => item.category === 'completed'
  )

  return (
    <div
      className="delete-dialog-overlay"
      onClick={() => {
        if (!deleting) {
          onCancel()
        }
      }}
    >
      <div
        className="delete-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="board-column-delete-dialog-title"
        onClick={(event) => event.stopPropagation()}
      >
        <span className="delete-dialog-kicker">
          CONFIRM ACTION
        </span>

        <h3 id="board-column-delete-dialog-title">
          Delete column?
        </h3>

        {blocked ? (
          <p>
            <strong>{column.name}</strong> has {taskCount}{' '}
            {taskCount === 1 ? 'task' : 'tasks'} and there is
            no other column to move{' '}
            {taskCount === 1 ? 'it' : 'them'} to. Create
            another column first.
          </p>
        ) : (
          <>
            <p>
              Are you sure you want to delete{' '}
              <strong>{column.name}</strong>?
            </p>

            {taskCount > 0 && (
              <label className="board-column-delete-target">
                <span>
                  Move its {taskCount}{' '}
                  {taskCount === 1 ? 'task' : 'tasks'} to
                </span>

                <select
                  id="board-column-delete-target"
                  value={moveTo}
                  onChange={(event) =>
                    setMoveTo(event.target.value)
                  }
                  disabled={deleting}
                >
                  {otherColumns.map((item) => (
                    <option key={item._id} value={item._id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {leavesNoCompleted && (
              <p className="board-column-warning">
                After this the board has no column in the
                Completed status, so tasks on it can&apos;t be
                marked completed.
              </p>
            )}
          </>
        )}

        <div className="delete-dialog-actions">
          <button
            type="button"
            onClick={onCancel}
            disabled={deleting}
          >
            Cancel
          </button>

          {!blocked && (
            <button
              className="delete-dialog-confirm"
              type="button"
              onClick={() =>
                onConfirm(taskCount > 0 ? moveTo : null)
              }
              disabled={deleting}
            >
              {deleting ? 'Deleting...' : 'Delete column'}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

export default ColumnDeleteDialog
