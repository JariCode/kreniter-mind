import {
  TASK_CATEGORIES,
  taskCategoryLabel,
} from '../../utils/taskCategories'
import {
  DEFAULT_COLUMN_NAMES,
  MAX_COLUMNS_PER_BOARD,
  createEmptySetupColumn,
} from './columnSetup'
import './BoardColumns.css'

// Board column choice when creating a project: the default columns, the
// user's own columns (added under one of the three groups), or an empty
// board to set up later on the Tasks page.
// Controlled: value is { mode: 'default' | 'custom' | 'none', columns },
// where each column is { name, color, category }.
function ColumnSetupFields({ value, onChange, disabled }) {
  function setMode(mode) {
    onChange({ ...value, mode })
  }

  function updateColumn(index, fields) {
    onChange({
      ...value,
      columns: value.columns.map((column, columnIndex) =>
        columnIndex === index ? { ...column, ...fields } : column
      ),
    })
  }

  function addColumn(category) {
    onChange({
      ...value,
      columns: [
        ...value.columns,
        createEmptySetupColumn(category),
      ],
    })
  }

  function removeColumn(index) {
    onChange({
      ...value,
      columns: value.columns.filter(
        (_, columnIndex) => columnIndex !== index
      ),
    })
  }

  const canAddColumn =
    value.columns.length < MAX_COLUMNS_PER_BOARD

  return (
    <fieldset
      className="board-column-setup"
      disabled={disabled}
    >
      <legend>Task board columns</legend>

      <label className="board-column-setup-option">
        <input
          type="radio"
          name="board-column-setup"
          value="default"
          checked={value.mode === 'default'}
          onChange={() => setMode('default')}
        />
        <span>
          Default columns ({DEFAULT_COLUMN_NAMES.join(', ')})
        </span>
      </label>

      <label className="board-column-setup-option">
        <input
          type="radio"
          name="board-column-setup"
          value="custom"
          checked={value.mode === 'custom'}
          onChange={() => setMode('custom')}
        />
        <span>Custom columns</span>
      </label>

      <label className="board-column-setup-option">
        <input
          type="radio"
          name="board-column-setup"
          value="none"
          checked={value.mode === 'none'}
          onChange={() => setMode('none')}
        />
        <span>No columns yet (set up later on the Tasks page)</span>
      </label>

      {value.mode === 'custom' && (
        <div className="board-column-setup-list">
          {TASK_CATEGORIES.map((category) => (
            <section
              key={category}
              className="board-column-group"
              data-group={category}
            >
              <h4 className="board-column-group-title">
                {taskCategoryLabel(category)}
              </h4>

              {value.columns.map((column, index) =>
                column.category !== category ? null : (
                  <div
                    className="board-column-setup-row"
                    key={index}
                  >
                    <input
                      type="text"
                      value={column.name}
                      onChange={(event) =>
                        updateColumn(index, {
                          name: event.target.value,
                        })
                      }
                      placeholder="Column name"
                      aria-label={`${taskCategoryLabel(
                        category
                      )} column name`}
                      maxLength={50}
                      required
                    />

                    <input
                      className="board-column-color-input"
                      type="color"
                      value={column.color}
                      onChange={(event) =>
                        updateColumn(index, {
                          color: event.target.value,
                        })
                      }
                      aria-label={`${taskCategoryLabel(
                        category
                      )} column color`}
                    />

                    <button
                      type="button"
                      onClick={() => removeColumn(index)}
                      aria-label={`Remove column ${
                        column.name || ''
                      }`.trim()}
                    >
                      Remove
                    </button>
                  </div>
                )
              )}

              {canAddColumn && (
                <button
                  className="board-column-setup-add"
                  type="button"
                  onClick={() => addColumn(category)}
                >
                  + Add column
                </button>
              )}
            </section>
          ))}

          <p className="board-column-setup-hint">
            Each column has a status. Its status tells whether
            the tasks in it are not started, in progress or
            completed.
          </p>
        </div>
      )}
    </fieldset>
  )
}

export default ColumnSetupFields
