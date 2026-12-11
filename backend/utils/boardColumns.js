const mongoose = require('mongoose')
const BoardColumn = require('../models/BoardColumn')
const Project = require('../models/Project')
const Task = require('../models/Task')
const { resolveTaskStatusDates } = require('./taskStatusDates')

// Single source of truth for task board columns: the default set, where a
// new column goes on its board, which column a task lands in when it moves
// between boards, and how a column's category (group) is applied to a task.
// Used by the board column, task and project routes and by the AI
// Assistant's tools, so none of them can drift apart.

const NO_PROJECT = 'no-project'
const MAX_COLUMNS_PER_BOARD = 20
const MAX_COLUMN_NAME_LENGTH = 50
const COLUMN_CATEGORIES = ['todo', 'in-progress', 'completed']
const COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/

// The default columns, one per status, with the colors the board had
// before columns became editable. Their names deliberately differ from the
// status names, so a column is never mistaken for its status. The user can
// change these colors like any other column's.
const DEFAULT_COLUMNS = [
  { name: 'To Do', color: '#8b96a3', category: 'todo' },
  { name: 'Doing', color: '#1688ff', category: 'in-progress' },
  { name: 'Done', color: '#8fbfa5', category: 'completed' },
]

// Error returned whenever a task would need a column on a board that has
// none -- creating a task there, or moving a task (and its subtasks) there.
const NO_COLUMNS_ERROR = 'Create board columns first'
const TARGET_HAS_NO_COLUMNS_ERROR =
  'The target project has no board columns. Create columns there first.'

// Every column belongs to one of three fixed groups (stored as category):
// Not started (todo), In progress or Completed. The group is always chosen
// by the user -- never derived from the column's position -- and a column's
// position never changes its group.
function compareCategories(a, b) {
  return (
    COLUMN_CATEGORIES.indexOf(a) - COLUMN_CATEGORIES.indexOf(b)
  )
}

// Where a new column of the given group goes on a board: right after the
// last column of the same group, or (if the group is still empty) after
// the last column of an earlier group, or else first.
function insertIndexForCategory(columns, category) {
  let insertIndex = 0

  columns.forEach((column, index) => {
    if (compareCategories(column.category, category) <= 0) {
      insertIndex = index + 1
    }
  })

  return insertIndex
}

// Validates one column's name and color as given by the client. Returns
// { error } or { name, color } with the name trimmed.
function validateColumnFields({ name, color }) {
  if (typeof name !== 'string' || !name.trim()) {
    return { error: 'Column name is required' }
  }

  if (name.trim().length > MAX_COLUMN_NAME_LENGTH) {
    return {
      error: `Column name must be at most ${MAX_COLUMN_NAME_LENGTH} characters`,
    }
  }

  if (typeof color !== 'string' || !COLOR_PATTERN.test(color)) {
    return { error: 'Invalid color' }
  }

  return { name: name.trim(), color }
}

// Validates a list of columns ({ name, color, category }) for a new board.
// Used by POST /api/projects (the project form) and by the AI Assistant's
// create_project.
//
// category and color are optional. A missing category is that of the
// default column with the same name (To Do, Doing, Done), so a full list
// such as To Do, Doing, Review, Done keeps Doing in progress and Done
// completed. Otherwise it is inferred from the position, by the same rule
// as a single new column (inferCategoryFromPosition): the group of the
// column before it, or Not started for the first column. A missing color
// is the group's default.
//
// order 'group' (the project form, whose columns are added under group
// sections) sorts the result by group, keeping the given order within a
// group; order 'given' (a list in board order, as the AI Assistant sends
// it) keeps the order exactly as given.
//
// Returns { error } or { columns }.
function validateNewBoardColumns(rawColumns, { order = 'group' } = {}) {
  if (!Array.isArray(rawColumns)) {
    return { error: 'Invalid columns' }
  }

  if (rawColumns.length > MAX_COLUMNS_PER_BOARD) {
    return {
      error: `A board can have at most ${MAX_COLUMNS_PER_BOARD} columns`,
    }
  }

  const columns = []

  for (const rawColumn of rawColumns) {
    if (typeof rawColumn !== 'object' || rawColumn === null) {
      return { error: 'Invalid columns' }
    }

    const hasCategory =
      rawColumn.category !== undefined && rawColumn.category !== null

    if (hasCategory && !COLUMN_CATEGORIES.includes(rawColumn.category)) {
      return { error: 'Invalid category' }
    }

    const category = hasCategory
      ? rawColumn.category
      : defaultCategoryForName(rawColumn.name) ||
        inferCategoryFromPosition(
          columns,
          columns.length > 0 ? columns[columns.length - 1]._id : null
        )

    const validated = validateColumnFields({
      name: rawColumn.name,
      color:
        rawColumn.color === undefined || rawColumn.color === null
          ? defaultColorForCategory(category)
          : rawColumn.color,
    })

    if (validated.error) {
      return { error: validated.error }
    }

    columns.push({
      // A temporary key, only so inferCategoryFromPosition can find the
      // previous column; removed below.
      _id: columns.length,
      name: validated.name,
      color: validated.color,
      category,
    })
  }

  const result = columns.map(({ name, color, category }) => ({
    name,
    color,
    category,
  }))

  if (order === 'group') {
    // Array.prototype.sort is stable, so columns keep the given order
    // within their group.
    result.sort((a, b) => compareCategories(a.category, b.category))
  }

  return { columns: result }
}

// Normalizes a board's projectId as sent by a client: missing, empty and
// "no-project" all mean the user's own board for tasks without a project.
// Checks that the user owns the project. Returns { projectId } (null for
// the no-project board) or { error, status }.
async function resolveBoardProject(userId, rawProjectId, session = null) {
  if (
    rawProjectId === undefined ||
    rawProjectId === null ||
    rawProjectId === '' ||
    rawProjectId === NO_PROJECT
  ) {
    return { projectId: null }
  }

  if (
    typeof rawProjectId !== 'string' ||
    !mongoose.Types.ObjectId.isValid(rawProjectId)
  ) {
    return { error: 'Invalid ID', status: 400 }
  }

  const project = await Project.findOne({
    _id: rawProjectId,
    userId,
  }).session(session)

  if (!project) {
    return { error: 'Project not found', status: 404 }
  }

  return { projectId: project._id }
}

// The columns of one board (a project's, or the no-project board when
// projectId is null), in display order. Always scoped to the user.
function findBoardColumns(userId, projectId, session = null) {
  return BoardColumn.find({
    userId,
    projectId: projectId || null,
  })
    .sort({ order: 1, createdAt: 1 })
    .session(session)
}

// Creates the given columns ({ name, color, category }) on an empty board,
// in the given order.
async function createBoardColumns(
  userId,
  projectId,
  columns,
  session = null
) {
  if (columns.length === 0) {
    return []
  }

  return BoardColumn.insertMany(
    columns.map((column, index) => ({
      userId,
      projectId: projectId || null,
      name: column.name,
      color: column.color,
      category: column.category,
      order: index,
    })),
    { session }
  )
}

function createDefaultBoardColumns(userId, projectId, session = null) {
  return createBoardColumns(userId, projectId, DEFAULT_COLUMNS, session)
}

// Rewrites the order field as 0..n-1 in the given sequence.
async function writeColumnOrder(userId, columns, session = null) {
  if (columns.length === 0) {
    return
  }

  await BoardColumn.bulkWrite(
    columns.map((column, index) => ({
      updateOne: {
        filter: { _id: column._id, userId },
        update: { $set: { order: index } },
      },
    })),
    { session }
  )
}

const POSITION_COLUMN_MISSING_ERROR =
  'The column the new column was to be placed after no longer exists on this board'

// Where a new column goes when its position is given explicitly: null puts
// it first on the board, a column id right after that column. The column
// must be on the same board (the given list). Position and group are
// independent: any position is allowed for any group. Returns { index } or
// { error, status }.
function insertIndexAfterColumn(columns, afterColumnId) {
  if (afterColumnId === null) {
    return { index: 0 }
  }

  const afterIndex = columns.findIndex(
    (column) => String(column._id) === String(afterColumnId)
  )

  if (afterIndex === -1) {
    return { error: POSITION_COLUMN_MISSING_ERROR, status: 409 }
  }

  return { index: afterIndex + 1 }
}

// The category of the default column whose name matches (case and extra
// spaces ignored), or null when the name is not a default column's.
function defaultCategoryForName(name) {
  if (typeof name !== 'string') {
    return null
  }

  const normalized = name.trim().replace(/\s+/g, ' ').toLowerCase()
  const match = DEFAULT_COLUMNS.find(
    (column) => column.name.toLowerCase() === normalized
  )

  return match ? match.category : null
}

// The default column color of a group (that of its default column).
function defaultColorForCategory(category) {
  return DEFAULT_COLUMNS.find((column) => column.category === category)
    .color
}

// The group a new column gets when none is given, read from where it goes:
// the group of the column it is placed after, or Not started (todo) at the
// start of the board. afterColumnId must already be checked to be on the
// board (insertIndexAfterColumn); an unknown id also falls back to todo.
function inferCategoryFromPosition(columns, afterColumnId) {
  if (afterColumnId === null || afterColumnId === undefined) {
    return 'todo'
  }

  const afterColumn = columns.find(
    (column) => String(column._id) === String(afterColumnId)
  )

  return afterColumn ? afterColumn.category : 'todo'
}

// Adds one already-validated column ({ name, color, category }) to a board
// and renumbers the board. Run it inside a transaction. Used by
// POST /api/board-columns and by the AI Assistant's create_board_column
// action.
//
// afterColumnId sets the position: undefined (not given) places the column
// after the last column of its group, as "+ Add column" under a group does;
// null places it first; a column id places it right after that column,
// which must be on the same board. A column is always its own status on
// the board, never nested in another column.
//
// category may be null when a position is given: the column then gets the
// group of the column it goes after, or Not started at the start of the
// board (inferCategoryFromPosition). The color, when null, is the group's
// default color.
//
// Returns { column }, or { error, status } when the board is full, the
// position column is not on the board, or neither a group nor a position
// was given.
async function insertBoardColumn(
  userId,
  projectId,
  { name, color, category, afterColumnId },
  session = null
) {
  if (
    (category === null || category === undefined) &&
    afterColumnId === undefined
  ) {
    return {
      error: 'Give the column a status or a position',
      status: 400,
    }
  }

  const columns = await findBoardColumns(userId, projectId, session)

  if (columns.length >= MAX_COLUMNS_PER_BOARD) {
    return {
      error: `A board can have at most ${MAX_COLUMNS_PER_BOARD} columns`,
      status: 400,
    }
  }

  let insertIndex

  if (afterColumnId === undefined) {
    insertIndex = insertIndexForCategory(columns, category)
  } else {
    const position = insertIndexAfterColumn(columns, afterColumnId)

    if (position.error) {
      return position
    }

    insertIndex = position.index
  }

  const resolvedCategory =
    category === null || category === undefined
      ? inferCategoryFromPosition(columns, afterColumnId)
      : category

  const [column] = await BoardColumn.create(
    [
      {
        userId,
        projectId: projectId || null,
        name,
        color: color || defaultColorForCategory(resolvedCategory),
        category: resolvedCategory,
        order: insertIndex,
      },
    ],
    { session }
  )

  const ordered = [...columns]
  ordered.splice(insertIndex, 0, column)

  await writeColumnOrder(userId, ordered, session)

  column.order = insertIndex

  return { column }
}

// Resolves a columnId given for a task. The column must belong to the user
// (404 otherwise, never revealing another user's column) and to the task's
// board (400 otherwise). Returns { column } or { error, status }.
async function resolveTaskColumn(
  userId,
  columnId,
  projectId,
  session = null
) {
  if (
    typeof columnId !== 'string' &&
    !(columnId instanceof mongoose.Types.ObjectId)
  ) {
    return { error: 'Invalid column ID', status: 400 }
  }

  if (!mongoose.Types.ObjectId.isValid(columnId)) {
    return { error: 'Invalid column ID', status: 400 }
  }

  const column = await BoardColumn.findOne({
    _id: columnId,
    userId,
  }).session(session)

  if (!column) {
    return { error: 'Column not found', status: 404 }
  }

  if (String(column.projectId || '') !== String(projectId || '')) {
    return {
      error: 'Column must belong to the same project as the task',
      status: 400,
    }
  }

  return { column }
}

// The column a task lands in when it moves to a board without an explicit
// column choice: the first column with the same category as the task's
// current status, or else the board's first column. null when the board
// has no columns at all.
function pickColumnForCategory(columns, category) {
  if (columns.length === 0) {
    return null
  }

  return (
    columns.find((column) => column.category === category) ||
    columns[0]
  )
}

// The columnId/startDate/completedDate a task gets in the given column. A
// task has no status of its own: its column is its status, and the dates
// follow resolveTaskStatusDates with the column's category exactly as they
// did before columns existed.
function taskFieldsForColumn(column, { startDate, completedDate }, today) {
  const resolvedDates = resolveTaskStatusDates(
    {
      status: column.category,
      startDate,
      completedDate,
    },
    today
  )

  return {
    columnId: column._id,
    startDate: resolvedDates.startDate,
    completedDate: resolvedDates.completedDate,
  }
}

// The user's columns by id (string), for reading tasks' categories.
async function findColumnsById(userId, columnIds, session = null) {
  const ids = [
    ...new Set(
      columnIds.filter(Boolean).map((id) => String(id))
    ),
  ].filter((id) => mongoose.Types.ObjectId.isValid(id))

  if (ids.length === 0) {
    return new Map()
  }

  const columns = await BoardColumn.find({
    userId,
    _id: { $in: ids },
  }).session(session)

  return new Map(
    columns.map((column) => [String(column._id), column])
  )
}

// Whether a task is not started, in progress or completed, read from its
// column. A task whose column is missing counts as not started.
function categoryOfTask(task, columnsById) {
  const column = task.columnId
    ? columnsById.get(String(task.columnId))
    : null

  return column ? column.category : 'todo'
}

// Adds the derived category and the column's name and color to plain task
// objects (lean results), for read-only consumers such as the calendar and
// the AI Assistant. Scoped to the user's own columns.
async function withTaskCategories(userId, tasks) {
  const columnsById = await findColumnsById(
    userId,
    tasks.map((task) => task.columnId)
  )

  return tasks.map((task) => {
    const column = task.columnId
      ? columnsById.get(String(task.columnId))
      : null

    return {
      ...task,
      category: column ? column.category : 'todo',
      columnName: column ? column.name : null,
      columnColor: column ? column.color : null,
    }
  })
}

// The ids of the user's columns in the given category, for filtering tasks
// by category (todo/in-progress/completed) across every board.
async function findColumnIdsByCategory(userId, category) {
  const columns = await BoardColumn.find(
    { userId, category },
    '_id'
  )

  return columns.map((column) => column._id)
}

// Decides which column a task being created or updated ends up in:
// - an explicitly requested column always wins, after checking it belongs
//   to the user and to the task's (new) board;
// - otherwise a task staying on its board keeps its current column;
// - otherwise (a new task, or one moving to another board) it goes to the
//   first column with the same category as its current column, or the
//   board's first column (for a new task: simply the first column).
// Returns { column } or { error, status } -- 409 when the board has no
// columns at all, so the task cannot be placed anywhere.
async function resolveColumnForTaskWrite(
  userId,
  { requestedColumnId, projectId, currentTask = null },
  session = null
) {
  if (
    requestedColumnId !== undefined &&
    requestedColumnId !== null &&
    requestedColumnId !== ''
  ) {
    return resolveTaskColumn(
      userId,
      requestedColumnId,
      projectId,
      session
    )
  }

  const movingBoards =
    currentTask &&
    String(currentTask.projectId || '') !== String(projectId || '')

  const currentColumn =
    currentTask && currentTask.columnId
      ? await BoardColumn.findOne({
          _id: currentTask.columnId,
          userId,
        }).session(session)
      : null

  if (
    currentColumn &&
    !movingBoards &&
    String(currentColumn.projectId || '') === String(projectId || '')
  ) {
    return { column: currentColumn }
  }

  const columns = await findBoardColumns(userId, projectId, session)

  const column = currentTask
    ? pickColumnForCategory(
        columns,
        currentColumn ? currentColumn.category : 'todo'
      )
    : columns[0] || null

  if (!column) {
    return {
      error: movingBoards
        ? TARGET_HAS_NO_COLUMNS_ERROR
        : NO_COLUMNS_ERROR,
      status: 409,
    }
  }

  return { column }
}

// Puts every task matching the filter into the given column, giving each
// one the dates the column's category implies. Used when a
// column's category changes and when a deleted column's tasks move to
// another column. Returns the number of tasks changed.
async function moveTasksToColumn(
  userId,
  filter,
  column,
  today,
  session = null
) {
  const tasks = await Task.find(
    { ...filter, userId },
    '_id startDate completedDate'
  ).session(session)

  if (tasks.length === 0) {
    return 0
  }

  await Task.bulkWrite(
    tasks.map((task) => ({
      updateOne: {
        filter: { _id: task._id, userId },
        update: {
          $set: taskFieldsForColumn(column, task, today),
        },
      },
    })),
    { session }
  )

  return tasks.length
}

// Finds one of the user's columns. Returns { column } or { error, status }
// (400 for a malformed id, 404 for a missing or another user's column).
async function findOwnedColumn(userId, columnId, session = null) {
  if (
    (typeof columnId !== 'string' &&
      !(columnId instanceof mongoose.Types.ObjectId)) ||
    !mongoose.Types.ObjectId.isValid(columnId)
  ) {
    return { error: 'Invalid ID', status: 400 }
  }

  const column = await BoardColumn.findOne({
    _id: columnId,
    userId,
  }).session(session)

  if (!column) {
    return { error: 'Column not found', status: 404 }
  }

  return { column }
}

// Updates a column's name, color and/or category (null/undefined keeps the
// current value). A category change gives every task in the column the
// dates the new category implies. Run it inside a transaction. Used by
// PATCH /api/board-columns/:id and the AI Assistant's update_board_column.
// Returns { column, categoryChanged } or { error, status }.
async function updateBoardColumnFields(
  userId,
  columnId,
  { name, color, category },
  today,
  session = null
) {
  const found = await findOwnedColumn(userId, columnId, session)

  if (found.error) {
    return found
  }

  const { column } = found

  const validated = validateColumnFields({
    name: name !== undefined && name !== null ? name : column.name,
    color: color !== undefined && color !== null ? color : column.color,
  })

  if (validated.error) {
    return { error: validated.error, status: 400 }
  }

  const nextCategory =
    category !== undefined && category !== null
      ? category
      : column.category

  if (!COLUMN_CATEGORIES.includes(nextCategory)) {
    return { error: 'Invalid category', status: 400 }
  }

  const categoryChanged = column.category !== nextCategory

  column.name = validated.name
  column.color = validated.color
  column.category = nextCategory

  await column.save({ session })

  if (categoryChanged) {
    await moveTasksToColumn(
      userId,
      { columnId: column._id },
      column,
      today,
      session
    )
  }

  return { column, categoryChanged }
}

// What deleting a column would involve, without changing anything: its
// task count, the board's other columns, and whether a Completed-group
// column would remain. Shared by the delete itself and by the AI
// Assistant's proposal so both apply the same rules.
async function getColumnDeletePlan(userId, column, session = null) {
  const boardColumns = await findBoardColumns(
    userId,
    column.projectId,
    session
  )

  const otherColumns = boardColumns.filter(
    (item) => String(item._id) !== String(column._id)
  )

  const taskCount = await Task.countDocuments({
    userId,
    columnId: column._id,
  }).session(session)

  return {
    otherColumns,
    taskCount,
    hasCompletedColumn: otherColumns.some(
      (item) => item.category === 'completed'
    ),
  }
}

// Checks a delete target: required when the column has tasks, refused when
// it has tasks and the board has no other column, and it must be another
// column on the same board. Returns { target } (null when no tasks move)
// or { error, status }.
function resolveDeleteTarget(column, plan, moveTo) {
  if (plan.taskCount === 0) {
    return { target: null }
  }

  if (plan.otherColumns.length === 0) {
    return {
      error:
        'This column has tasks and there is no other column to move them to',
      status: 409,
    }
  }

  if (!moveTo) {
    return { error: 'Choose a column to move the tasks to', status: 400 }
  }

  const target = plan.otherColumns.find(
    (item) => String(item._id) === String(moveTo)
  )

  if (!target) {
    return {
      error: 'Target column must be another column on the same board',
      status: 400,
    }
  }

  return { target }
}

// Deletes a column, first moving its tasks to moveTo (another column on the
// same board), and renumbers the board. Run it inside a transaction. Used
// by DELETE /api/board-columns/:id and the AI Assistant's
// delete_board_column. Returns { movedTaskCount, hasCompletedColumn } or
// { error, status }.
async function deleteBoardColumnAndMoveTasks(
  userId,
  columnId,
  moveTo,
  today,
  session = null
) {
  if (
    moveTo !== undefined &&
    moveTo !== null &&
    (typeof moveTo !== 'string' ||
      !mongoose.Types.ObjectId.isValid(moveTo))
  ) {
    return { error: 'Invalid target column ID', status: 400 }
  }

  const found = await findOwnedColumn(userId, columnId, session)

  if (found.error) {
    return found
  }

  const { column } = found
  const plan = await getColumnDeletePlan(userId, column, session)
  const resolved = resolveDeleteTarget(column, plan, moveTo)

  if (resolved.error) {
    return resolved
  }

  const movedTaskCount = resolved.target
    ? await moveTasksToColumn(
        userId,
        { columnId: column._id },
        resolved.target,
        today,
        session
      )
    : 0

  await BoardColumn.deleteOne(
    { _id: column._id, userId },
    { session }
  )

  await writeColumnOrder(userId, plan.otherColumns, session)

  return {
    movedTaskCount,
    hasCompletedColumn: plan.hasCompletedColumn,
  }
}

// Checks a new order for one board: columnIds must list exactly the
// board's columns, each once. Returns { ordered } (the columns in the new
// order) or { error, status }.
async function resolveColumnOrder(
  userId,
  projectId,
  columnIds,
  session = null
) {
  if (
    !Array.isArray(columnIds) ||
    columnIds.some(
      (id) =>
        typeof id !== 'string' || !mongoose.Types.ObjectId.isValid(id)
    )
  ) {
    return { error: 'Invalid column IDs', status: 400 }
  }

  const columns = await findBoardColumns(userId, projectId, session)

  const byId = new Map(
    columns.map((column) => [String(column._id), column])
  )

  if (
    new Set(columnIds).size !== columnIds.length ||
    columnIds.length !== columns.length ||
    columnIds.some((id) => !byId.has(id))
  ) {
    return {
      error: 'Column IDs must match the board columns',
      status: 400,
    }
  }

  return { ordered: columnIds.map((id) => byId.get(id)) }
}

// Saves a new order for one board. A column's group never changes here.
// Run it inside a transaction. Used by PUT /api/board-columns/order and the
// AI Assistant's reorder_board_columns. Returns { columns } or
// { error, status }.
async function reorderBoardColumns(
  userId,
  projectId,
  columnIds,
  session = null
) {
  const resolved = await resolveColumnOrder(
    userId,
    projectId,
    columnIds,
    session
  )

  if (resolved.error) {
    return resolved
  }

  await writeColumnOrder(userId, resolved.ordered, session)

  return {
    columns: resolved.ordered.map((column, index) => {
      column.order = index
      return column
    }),
  }
}

module.exports = {
  NO_PROJECT,
  MAX_COLUMNS_PER_BOARD,
  MAX_COLUMN_NAME_LENGTH,
  COLUMN_CATEGORIES,
  DEFAULT_COLUMNS,
  NO_COLUMNS_ERROR,
  TARGET_HAS_NO_COLUMNS_ERROR,
  validateColumnFields,
  validateNewBoardColumns,
  insertIndexForCategory,
  resolveBoardProject,
  findBoardColumns,
  createBoardColumns,
  createDefaultBoardColumns,
  writeColumnOrder,
  POSITION_COLUMN_MISSING_ERROR,
  insertIndexAfterColumn,
  defaultColorForCategory,
  inferCategoryFromPosition,
  insertBoardColumn,
  resolveTaskColumn,
  pickColumnForCategory,
  taskFieldsForColumn,
  findColumnsById,
  categoryOfTask,
  withTaskCategories,
  findColumnIdsByCategory,
  resolveColumnForTaskWrite,
  moveTasksToColumn,
  findOwnedColumn,
  updateBoardColumnFields,
  getColumnDeletePlan,
  resolveDeleteTarget,
  deleteBoardColumnAndMoveTasks,
  resolveColumnOrder,
  reorderBoardColumns,
}
