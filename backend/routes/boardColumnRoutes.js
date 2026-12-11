const express = require('express')
const mongoose = require('mongoose')
const BoardColumn = require('../models/BoardColumn')
const validateStringFields = require('../middleware/validateStringFields')
const {
  COLUMN_CATEGORIES,
  validateColumnFields,
  resolveBoardProject,
  createDefaultBoardColumns,
  insertBoardColumn,
  updateBoardColumnFields,
  deleteBoardColumnAndMoveTasks,
  reorderBoardColumns,
} = require('../utils/boardColumns')
const { getTodayDateOnly } = require('../utils/currentDateTime')

// The column logic itself lives in utils/boardColumns.js, shared with the
// AI Assistant's column actions; these routes only parse the request and
// map results to responses.

const router = express.Router()

// A request without a JSON body leaves req.body undefined (Express 5), and
// every route below reads fields from it. An empty object lets them reject
// the request with 400 (e.g. an invalid ID or a missing name) instead of
// crashing with 500.
router.use((req, res, next) => {
  if (req.body === undefined) {
    req.body = {}
  }

  next()
})

// Runs fn(session) in one transaction and returns whatever it returns, so
// every multi-document change below either happens completely or not at all.
async function runInTransaction(fn) {
  const session = await mongoose.startSession()

  let result = null

  try {
    await session.withTransaction(async () => {
      result = await fn(session)
    })
  } finally {
    await session.endSession()
  }

  return result
}

// Get every board column of the current user, for every board at once.
// The frontend fetches columns only from here and groups them by projectId.
router.get('/', async (req, res, next) => {
  try {
    const columns = await BoardColumn.find({
      userId: req.user._id,
    }).sort({ projectId: 1, order: 1, createdAt: 1 })

    res.json(columns)
  } catch (error) {
    next(error)
  }
})

// Create the default columns (To Do, Doing, Done; one per group) on an
// empty board. Refuses (409) if the board already has columns.
router.post('/defaults', async (req, res, next) => {
  try {
    const board = await resolveBoardProject(
      req.user._id,
      req.body.projectId
    )

    if (board.error) {
      return res.status(board.status).json({ error: board.error })
    }

    const result = await runInTransaction(async (session) => {
      const existing = await BoardColumn.countDocuments({
        userId: req.user._id,
        projectId: board.projectId,
      }).session(session)

      if (existing > 0) {
        return { conflict: true }
      }

      const columns = await createDefaultBoardColumns(
        req.user._id,
        board.projectId,
        session
      )

      return { columns }
    })

    if (result.conflict) {
      return res.status(409).json({
        error: 'This board already has columns',
      })
    }

    res.status(201).json(result.columns)
  } catch (error) {
    next(error)
  }
})

// Create one column in the group (category) it was added under. By default
// it goes right after the group's last column on the board; afterColumnId
// can place it elsewhere. Its position never decides or changes its group.
router.post(
  '/',
  validateStringFields('name', 'color', 'category'),
  async (req, res, next) => {
    try {
      const validated = validateColumnFields(req.body)

      if (validated.error) {
        return res.status(400).json({ error: validated.error })
      }

      // Optional position: left out, the column goes after its group's
      // last column; null puts it first; a column id right after that
      // column on the same board.
      const hasPosition = Object.prototype.hasOwnProperty.call(
        req.body,
        'afterColumnId'
      )
      const afterColumnId = hasPosition ? req.body.afterColumnId : undefined

      // The group is required, except with a position: then a missing
      // group is inferred from the position by insertBoardColumn.
      const category =
        req.body.category === undefined ? null : req.body.category

      if (
        !(hasPosition && category === null) &&
        !COLUMN_CATEGORIES.includes(category)
      ) {
        return res.status(400).json({ error: 'Invalid category' })
      }

      if (
        hasPosition &&
        afterColumnId !== null &&
        (typeof afterColumnId !== 'string' ||
          !mongoose.Types.ObjectId.isValid(afterColumnId))
      ) {
        return res.status(400).json({ error: 'Invalid afterColumnId' })
      }

      const board = await resolveBoardProject(
        req.user._id,
        req.body.projectId
      )

      if (board.error) {
        return res.status(board.status).json({ error: board.error })
      }

      const result = await runInTransaction((session) =>
        insertBoardColumn(
          req.user._id,
          board.projectId,
          {
            name: validated.name,
            color: validated.color,
            category,
            afterColumnId,
          },
          session
        )
      )

      if (result.error) {
        return res.status(result.status).json({ error: result.error })
      }

      res.status(201).json(result.column)
    } catch (error) {
      next(error)
    }
  }
)

// Save a board's column order. columnIds must list exactly the board's
// columns, each once. A column's group (category) never changes here.
router.put('/order', async (req, res, next) => {
  try {
    const board = await resolveBoardProject(
      req.user._id,
      req.body.projectId
    )

    if (board.error) {
      return res.status(board.status).json({ error: board.error })
    }

    const result = await runInTransaction((session) =>
      reorderBoardColumns(
        req.user._id,
        board.projectId,
        req.body.columnIds,
        session
      )
    )

    if (result.error) {
      return res.status(result.status).json({ error: result.error })
    }

    res.json(result.columns)
  } catch (error) {
    next(error)
  }
})

// Update a column's name, color and/or category. A category change updates
// the start/completed dates of every task in the column to what the new
// category implies, in the same transaction.
router.patch(
  '/:id',
  validateStringFields('name', 'color', 'category'),
  async (req, res, next) => {
    try {
      const result = await runInTransaction((session) =>
        updateBoardColumnFields(
          req.user._id,
          req.params.id,
          {
            name: req.body.name,
            color: req.body.color,
            category: req.body.category,
          },
          getTodayDateOnly(),
          session
        )
      )

      if (result.error) {
        return res.status(result.status).json({ error: result.error })
      }

      res.json(result.column)
    } catch (error) {
      next(error)
    }
  }
)

// Delete a column. Its tasks move to the column given as ?moveTo= (another
// column on the same board) in the same transaction. Refuses (409) if the
// column has tasks and the board has no other column, and (400) if it has
// tasks but no target was given. The response says whether the board
// still has a completed-category column, so the client can warn if not.
router.delete('/:id', async (req, res, next) => {
  try {
    const result = await runInTransaction((session) =>
      deleteBoardColumnAndMoveTasks(
        req.user._id,
        req.params.id,
        req.query.moveTo,
        getTodayDateOnly(),
        session
      )
    )

    if (result.error) {
      return res.status(result.status).json({ error: result.error })
    }

    res.json({
      message: 'Column deleted',
      movedTaskCount: result.movedTaskCount,
      hasCompletedColumn: result.hasCompletedColumn,
    })
  } catch (error) {
    next(error)
  }
})

module.exports = router
