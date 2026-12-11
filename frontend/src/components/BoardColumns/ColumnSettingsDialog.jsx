import { useEffect, useState } from 'react'
import {
  TASK_CATEGORIES,
  taskCategoryLabel,
} from '../../utils/taskCategories'
import { defaultColorForGroup } from './columnSetup'
import './BoardColumns.css'

// Creates a column in the group it was added under, or edits one (name,
// color, group). A column is a status; its group (stored as category) says
// whether the tasks in it are not started, in progress or completed. In
// edit mode it also offers Move left / Move right, for reordering without
// drag and drop, and a way to delete the column.
function ColumnSettingsDialog({
  mode,
  column,
  category: newColumnCategory,
  boardColumns,
  saving,
  onCancel,
  onSave,
  onMove,
  onDelete,
}) {
  const isEdit = mode === 'edit'
  const [name, setName] = useState(isEdit ? column.name : '')
  const [color, setColor] = useState(
    isEdit
      ? column.color
      : defaultColorForGroup(newColumnCategory)
  )
  const [category, setCategory] = useState(
    isEdit ? column.category : newColumnCategory
  )

  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === 'Escape' && !saving) {
        onCancel()
      }
    }

    window.addEventListener('keydown', handleKeyDown)

    return () => {
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [saving, onCancel])

  const columnIndex = isEdit
    ? boardColumns.findIndex((item) => item._id === column._id)
    : -1

  // Changing the board's only completed column to another category leaves
  // the board without a place for completed tasks.
  const removesLastCompleted =
    isEdit &&
    column.category === 'completed' &&
    category !== 'completed' &&
    !boardColumns.some(
      (item) =>
        item._id !== column._id && item.category === 'completed'
    )

  function handleSubmit(event) {
    event.preventDefault()

    if (!name.trim()) {
      return
    }

    onSave({ name: name.trim(), color, category })
  }

  return (
    <div
      className="delete-dialog-overlay"
      onClick={() => {
        if (!saving) {
          onCancel()
        }
      }}
    >
      <div
        className="delete-dialog board-column-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="board-column-dialog-title"
        onClick={(event) => event.stopPropagation()}
      >
        <span className="delete-dialog-kicker board-column-dialog-kicker">
          TASK BOARD
        </span>

        <h3 id="board-column-dialog-title">
          {isEdit ? 'Column settings' : 'New column'}
        </h3>

        <form onSubmit={handleSubmit}>
          <div className="board-column-dialog-fields">
            <label>
              <span>Name</span>

              <input
                id="board-column-name"
                type="text"
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={50}
                required
                autoFocus
              />
            </label>

            <label>
              <span>Color</span>

              <input
                id="board-column-color"
                className="board-column-color-input"
                type="color"
                value={color}
                onChange={(event) => setColor(event.target.value)}
              />
            </label>

            {isEdit ? (
              <label>
                <span>Status</span>

                <select
                  id="board-column-group"
                  value={category}
                  onChange={(event) =>
                    setCategory(event.target.value)
                  }
                >
                  {TASK_CATEGORIES.map((item) => (
                    <option key={item} value={item}>
                      {taskCategoryLabel(item)}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <p className="board-column-dialog-hint">
                Status:{' '}
                <strong>{taskCategoryLabel(category)}</strong>
              </p>
            )}
          </div>

          {isEdit && category !== column.category && (
            <p>
              The tasks in this column will count as{' '}
              <strong>{taskCategoryLabel(category)}</strong>,
              and their start and completed dates are updated
              to match.
            </p>
          )}

          {removesLastCompleted && (
            <p className="board-column-warning">
              After this change the board has no column in the
              Completed status, so tasks on it can&apos;t be
              marked completed.
            </p>
          )}

          {isEdit && (
            <div className="board-column-dialog-move">
              <button
                type="button"
                onClick={() => onMove(-1)}
                disabled={saving || columnIndex <= 0}
              >
                Move left
              </button>

              <button
                type="button"
                onClick={() => onMove(1)}
                disabled={
                  saving ||
                  columnIndex === -1 ||
                  columnIndex >= boardColumns.length - 1
                }
              >
                Move right
              </button>

              <button
                className="board-column-dialog-delete"
                type="button"
                onClick={onDelete}
                disabled={saving}
              >
                Delete column
              </button>
            </div>
          )}

          <div className="delete-dialog-actions">
            <button
              type="button"
              onClick={onCancel}
              disabled={saving}
            >
              Cancel
            </button>

            <button
              className="board-column-dialog-save"
              type="submit"
              disabled={saving}
            >
              {saving
                ? 'Saving...'
                : isEdit
                  ? 'Save changes'
                  : 'Create column'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default ColumnSettingsDialog
