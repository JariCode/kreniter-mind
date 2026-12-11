// The three fixed groups every board column belongs to (stored as the
// column's category). A task's status is shown as its column's name; these
// names are used wherever a group itself is shown, such as the group
// sections of the column settings, so a group reads the same everywhere.
export const TASK_CATEGORIES = ['todo', 'in-progress', 'completed']

export const TASK_CATEGORY_LABELS = {
  todo: 'Not started',
  'in-progress': 'In progress',
  completed: 'Completed',
}

// One-line explanation of each group, shown under its title in Manage
// columns.
export const TASK_CATEGORY_DESCRIPTIONS = {
  todo: 'Columns for work not yet begun',
  'in-progress': 'Columns for ongoing work',
  completed: 'Columns for finished work',
}

export function taskCategoryLabel(category) {
  return (
    TASK_CATEGORY_LABELS[category] || TASK_CATEGORY_LABELS.todo
  )
}

// AI Assistant actions that change board columns. Once one is executed the
// shared column list is re-read so every view shows the change.
export const COLUMN_ACTION_TYPES = [
  'create_board_column',
  'update_board_column',
  'delete_board_column',
  'reorder_board_columns',
  'create_project',
]
