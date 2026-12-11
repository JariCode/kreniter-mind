import { useEffect } from 'react'
import {
  TASK_CATEGORIES,
  TASK_CATEGORY_DESCRIPTIONS,
  taskCategoryLabel,
} from '../../utils/taskCategories'
import { MAX_COLUMNS_PER_BOARD } from './columnSetup'
import './BoardColumns.css'

// The board's column settings: one section per group (Not started, In
// progress, Completed) listing that group's columns in board order, each
// with a button to its own settings, and "+ Add column" under every group
// -- a column added there belongs to that group.
function BoardColumnsManager({
  boardColumns,
  onClose,
  onAddColumn,
  onOpenColumn,
}) {
  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        onClose()
      }
    }

    window.addEventListener('keydown', handleKeyDown)

    return () => {
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [onClose])

  const canAddColumn =
    boardColumns.length < MAX_COLUMNS_PER_BOARD

  return (
    <div className="delete-dialog-overlay" onClick={onClose}>
      <div
        className="delete-dialog board-column-dialog board-columns-manager"
        role="dialog"
        aria-modal="true"
        aria-labelledby="board-columns-manager-title"
        onClick={(event) => event.stopPropagation()}
      >
        <span className="delete-dialog-kicker board-column-dialog-kicker">
          TASK BOARD
        </span>

        <h3 id="board-columns-manager-title">
          Manage columns
        </h3>

        <p>
          Each column has a status. Its status tells whether
          the tasks in it are not started, in progress or
          completed.
        </p>

        {TASK_CATEGORIES.map((category) => {
          const groupColumns = boardColumns.filter(
            (column) => column.category === category
          )

          return (
            <section
              key={category}
              className="board-column-group"
              data-group={category}
            >
              <h4 className="board-column-group-title">
                {taskCategoryLabel(category)}
              </h4>

              <p className="board-column-group-description">
                {TASK_CATEGORY_DESCRIPTIONS[category]}
              </p>

              {groupColumns.length === 0 && (
                <span className="board-column-group-empty">
                  No columns
                </span>
              )}

              {groupColumns.map((column) => (
                <button
                  key={column._id}
                  type="button"
                  className="board-column-group-item"
                  onClick={() => onOpenColumn(column)}
                  aria-label={`Settings for column ${column.name}`}
                >
                  <span
                    className="board-column-group-swatch"
                    style={{ backgroundColor: column.color }}
                  />
                  {column.name}
                </button>
              ))}

              {canAddColumn && (
                <button
                  type="button"
                  className="board-column-setup-add"
                  onClick={() => onAddColumn(category)}
                  aria-label={`Add column to ${taskCategoryLabel(
                    category
                  )} status`}
                >
                  + Add column
                </button>
              )}
            </section>
          )
        })}

        <div className="delete-dialog-actions">
          <button type="button" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  )
}

export default BoardColumnsManager
