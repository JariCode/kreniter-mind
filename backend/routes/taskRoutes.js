const express = require('express')
const mongoose = require('mongoose')
const Task = require('../models/Task')
const Project = require('../models/Project')
const validateStringFields = require('../middleware/validateStringFields')
const { wouldCreateParentCycle } = require('../utils/taskParentCycle')
const {
  saveTaskAndCascadeProject,
} = require('../utils/taskProjectCascade')
const {
  getTaskDeletePreview,
  deleteTask,
} = require('../utils/deleteActions')
const {
  resolveColumnForTaskWrite,
  taskFieldsForColumn,
} = require('../utils/boardColumns')
const { getTodayDateOnly } = require('../utils/currentDateTime')

const router = express.Router()

// Get all tasks for current user
router.get('/', async (req, res, next) => {
  try {
    const tasks = await Task.find({
      userId: req.user._id,
    }).sort({ createdAt: -1 })

    res.json(tasks)
  } catch (error) {
    next(error)
  }
})

// Get one task for current user
router.get('/:id', async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({
        error: 'Invalid ID',
      })
    }

    const task = await Task.findOne({
      _id: req.params.id,
      userId: req.user._id,
    })

    if (!task) {
      return res.status(404).json({
        error: 'Task not found',
      })
    }

    res.json(task)
  } catch (error) {
    next(error)
  }
})

// Create task
router.post(
  '/',
  validateStringFields('title', 'description'),
  async (req, res, next) => {
    try {
      if (req.body.projectId) {
        const project = await Project.findOne({
          _id: req.body.projectId,
          userId: req.user._id,
        })

        if (!project) {
          return res.status(404).json({
            error: 'Project not found',
          })
        }
      }

      if (req.body.parentTaskId) {
        const parentTask = await Task.findOne({
          _id: req.body.parentTaskId,
          userId: req.user._id,
        })

        if (!parentTask) {
          return res.status(404).json({
            error: 'Parent task not found',
          })
        }

        // Compared unconditionally, including when neither task has a
        // project: null and null match, but a project and null don't.
        if (
          String(parentTask.projectId || '') !==
          String(req.body.projectId || '')
        ) {
          return res.status(400).json({
            error: 'Parent task must belong to the same project',
          })
        }
      }

      // A task's status is its column (there is no separate status field;
      // the dates follow the column's category). Without a requested column the task goes
      // to the board's first column, and with no columns at all it can't
      // be created (409).
      const placement = await resolveColumnForTaskWrite(
        req.user._id,
        {
          requestedColumnId: req.body.columnId,
          projectId: req.body.projectId || null,
        }
      )

      if (placement.error) {
        return res.status(placement.status).json({
          error: placement.error,
        })
      }

      const columnFields = taskFieldsForColumn(
        placement.column,
        {
          startDate: req.body.startDate,
          completedDate: req.body.completedDate,
        },
        getTodayDateOnly()
      )

      const task = await Task.create({
        userId: req.user._id,
        projectId: req.body.projectId,
        parentTaskId: req.body.parentTaskId,
        columnId: columnFields.columnId,
        title: req.body.title,
        description: req.body.description,
        priority: req.body.priority,
        startDate: columnFields.startDate,
        completedDate: columnFields.completedDate,
        dueDate: req.body.dueDate,
        estimatedMinutes: req.body.estimatedMinutes,
      })

      res.status(201).json(task)
    } catch (error) {
      next(error)
    }
  }
)

// Update task
router.patch(
  '/:id',
  validateStringFields('title', 'description'),
  async (req, res, next) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(400).json({
          error: 'Invalid ID',
        })
      }

      const task = await Task.findOne({
        _id: req.params.id,
        userId: req.user._id,
      })

      if (!task) {
        return res.status(404).json({
          error: 'Task not found',
        })
      }

      if (req.body.projectId) {
        const project = await Project.findOne({
          _id: req.body.projectId,
          userId: req.user._id,
        })

        if (!project) {
          return res.status(404).json({
            error: 'Project not found',
          })
        }
      }

      if (req.body.parentTaskId) {
        if (String(req.body.parentTaskId) === String(task._id)) {
          return res.status(400).json({
            error: 'Task cannot be its own parent',
          })
        }

        const parentTask = await Task.findOne({
          _id: req.body.parentTaskId,
          userId: req.user._id,
        })

        if (!parentTask) {
          return res.status(404).json({
            error: 'Parent task not found',
          })
        }

        // Compared unconditionally, including when neither task has a
        // project: null and null match, but a project and null don't.
        if (
          String(parentTask.projectId || '') !==
          String(req.body.projectId || '')
        ) {
          return res.status(400).json({
            error: 'Parent task must belong to the same project',
          })
        }

        const hasCycle = await wouldCreateParentCycle(
          req.user._id,
          task._id,
          parentTask
        )

        if (hasCycle) {
          return res.status(400).json({
            error: 'Invalid parent task',
          })
        }
      }

      // A column chosen by the user always wins; otherwise the task keeps
      // its column, or (moving to another project) lands in the target
      // board's first column of the same category. Moving to a project
      // without columns is refused (409) before anything is written.
      const placement = await resolveColumnForTaskWrite(
        req.user._id,
        {
          requestedColumnId: req.body.columnId,
          projectId: req.body.projectId || null,
          currentTask: task,
        }
      )

      if (placement.error) {
        return res.status(placement.status).json({
          error: placement.error,
        })
      }

      const today = getTodayDateOnly()

      const columnFields = taskFieldsForColumn(
        placement.column,
        {
          startDate: req.body.startDate,
          completedDate: req.body.completedDate,
        },
        today
      )

      const previousProjectId = task.projectId

      task.projectId = req.body.projectId
      task.parentTaskId = req.body.parentTaskId
      task.columnId = columnFields.columnId
      task.title = req.body.title
      task.description = req.body.description
      task.priority = req.body.priority
      task.startDate = columnFields.startDate
      task.completedDate = columnFields.completedDate
      task.dueDate = req.body.dueDate
      task.estimatedMinutes = req.body.estimatedMinutes

      // Keeps the whole subtree in one project: a task's own project
      // change would otherwise leave its subtasks behind in the old one.
      await saveTaskAndCascadeProject(
        req.user._id,
        task,
        previousProjectId,
        today
      )

      res.json(task)
    } catch (error) {
      next(error)
    }
  }
)

// Preview the consequences of deleting a task: tracked time that will be
// removed with it, and direct subtasks that will become parent-less.
router.get('/:id/delete-preview', async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({
        error: 'Invalid ID',
      })
    }

    const preview = await getTaskDeletePreview(
      req.user._id,
      req.params.id
    )

    if (preview.error) {
      return res.status(404).json({
        error: 'Task not found',
      })
    }

    res.json({
      trackedMinutes: preview.trackedMinutes,
      subtasks: preview.subtasks,
    })
  } catch (error) {
    next(error)
  }
})

// Delete task, without leaving orphan rows: its own TimeEntries and
// active timer (if any) go with it, and its direct subtasks are detached
// (parentTaskId -> null) rather than deleted.
router.delete('/:id', async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({
        error: 'Invalid ID',
      })
    }

    const result = await deleteTask(
      req.user._id,
      req.params.id
    )

    if (result.error) {
      return res.status(404).json({
        error: 'Task not found',
      })
    }

    res.json({
      message: 'Task deleted',
    })
  } catch (error) {
    next(error)
  }
})

module.exports = router
