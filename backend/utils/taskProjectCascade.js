const mongoose = require('mongoose')
const Task = require('../models/Task')
const {
  findBoardColumns,
  findColumnsById,
  categoryOfTask,
  pickColumnForCategory,
  taskFieldsForColumn,
} = require('./boardColumns')

// Moves every descendant of taskId (its subtasks, and their subtasks, and
// so on) into newProjectId, scoped to the given user, so a task's own
// project change can never leave part of its subtree behind in the old
// project. Each subtask lands in the target board's first column with the
// same category as its current column, or else the board's first column,
// and gets the dates that column implies. targetColumns must be the
// target board's columns, in order, and must not be empty -- callers place
// the parent task first, which already fails when the board has none.
//
// visited mirrors taskParentCycle.js's loop guard: each task is moved at
// most once, even if the existing data already has a parentTaskId cycle.
async function cascadeProjectToSubtasks(
  userId,
  taskId,
  newProjectId,
  targetColumns,
  today,
  session = null
) {
  if (targetColumns.length === 0) {
    throw new Error('Target board has no columns')
  }

  const visited = new Set([String(taskId)])
  let frontierIds = [taskId]

  while (frontierIds.length > 0) {
    const children = await Task.find({
      userId,
      parentTaskId: { $in: frontierIds },
    }).session(session)

    const nextChildren = []

    for (const child of children) {
      const childId = String(child._id)

      if (visited.has(childId)) {
        continue
      }

      visited.add(childId)
      nextChildren.push(child)
    }

    if (nextChildren.length === 0) {
      break
    }

    // Each subtask's category comes from the column it is in now.
    const currentColumnsById = await findColumnsById(
      userId,
      nextChildren.map((child) => child.columnId),
      session
    )

    await Task.bulkWrite(
      nextChildren.map((child) => {
        const column = pickColumnForCategory(
          targetColumns,
          categoryOfTask(child, currentColumnsById)
        )

        return {
          updateOne: {
            filter: { _id: child._id, userId },
            update: {
              $set: {
                projectId: newProjectId || null,
                ...taskFieldsForColumn(column, child, today),
              },
            },
          },
        }
      }),
      { session }
    )

    frontierIds = nextChildren.map((child) => child._id)
  }
}

// Saves a task document and, if its project changed from
// previousProjectId, moves its whole subtree along with it -- all in one
// transaction, so a failure partway through leaves nothing changed.
//
// Used by both taskRoutes.js (PATCH /:id) and the AI Assistant's
// update_task tool (confirm-time execution), so the cascade can never
// drift between the two.
async function saveTaskAndCascadeProject(
  userId,
  task,
  previousProjectId,
  today
) {
  const session = await mongoose.startSession()

  try {
    await session.withTransaction(async () => {
      await task.save({ session })

      if (
        String(task.projectId || '') !==
        String(previousProjectId || '')
      ) {
        const targetColumns = await findBoardColumns(
          userId,
          task.projectId,
          session
        )

        await cascadeProjectToSubtasks(
          userId,
          task._id,
          task.projectId,
          targetColumns,
          today,
          session
        )
      }
    })
  } finally {
    await session.endSession()
  }
}

module.exports = {
  cascadeProjectToSubtasks,
  saveTaskAndCascadeProject,
}
