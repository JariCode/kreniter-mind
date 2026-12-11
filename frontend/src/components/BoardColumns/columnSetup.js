// Helpers for the board column choice made when a project is created
// (ColumnSetupFields).

const COLUMN_COLOR_BY_GROUP = {
  todo: '#7f8b98',
  'in-progress': '#1688ff',
  completed: '#8fbfa5',
}

// Must match DEFAULT_COLUMNS in backend/utils/boardColumns.js. The names
// differ from the group names on purpose.
export const DEFAULT_COLUMN_NAMES = ['To Do', 'Doing', 'Done']

export const MAX_COLUMNS_PER_BOARD = 20

export function defaultColorForGroup(category) {
  return COLUMN_COLOR_BY_GROUP[category] || '#1688ff'
}

export function createEmptySetupColumn(category) {
  return {
    name: '',
    color: defaultColorForGroup(category),
    category,
  }
}

export function createInitialColumnSetup() {
  return {
    mode: 'default',
    columns: [],
  }
}

// Turns the setup into the value POST /api/projects expects for columns.
// Each custom column keeps the group it was added under.
export function columnSetupToRequest(setup) {
  if (setup.mode === 'default') {
    return 'default'
  }

  if (setup.mode === 'custom') {
    return setup.columns.map((column) => ({
      name: column.name.trim(),
      color: column.color,
      category: column.category,
    }))
  }

  return []
}
