import { useEffect, useRef, useState } from 'react'
import {
  createTask,
  deleteTask,
  getTaskDeletePreview,
  getTasks,
  updateTask,
} from '../../api/tasks'
import { getProjects } from '../../api/projects'
import {
  getTasksView,
  saveTasksView,
} from '../../api/tasksView'
import { getTimeEntries } from '../../api/timeEntries'
import { useTimeTracker } from '../../components/TimeTracker/useTimeTracker'
import { useBoardColumns } from '../../components/BoardColumns/useBoardColumns'
import ColumnSettingsDialog from '../../components/BoardColumns/ColumnSettingsDialog'
import ColumnDeleteDialog from '../../components/BoardColumns/ColumnDeleteDialog'
import BoardColumnsManager from '../../components/BoardColumns/BoardColumnsManager'
import ColumnsLoadError from '../../components/BoardColumns/ColumnsLoadError'
import { formatTimerTime } from '../../utils/formatTimerTime'
import { resolveTaskStatusDates } from '../../utils/taskStatusDates'
import { taskCategoryLabel } from '../../utils/taskCategories'
import './Task.css'

const NO_PROJECT = 'no-project'

// Task cards and board columns are both dragged with HTML5 drag and drop
// on the same board; each sets its own data type, so a drop target can tell
// them apart and never mixes the two.
const TASK_DRAG_TYPE = 'application/x-kreniter-task'
const COLUMN_DRAG_TYPE = 'application/x-kreniter-column'

function hasDragType(event, type) {
  return Array.from(event.dataTransfer.types || []).includes(type)
}

// Reads the data of the Tasks page and picks the project to show. Never
// throws: a failure is returned as { ok: false, error }.
async function fetchTaskData() {
  try {
    const [
      tasksData,
      projectsData,
      timeEntriesData,
      tasksViewData,
    ] = await Promise.all([
      getTasks(),
      getProjects(),
      getTimeEntries(),
      getTasksView(),
    ])

    const validProjectIds = new Set(
      projectsData.map((project) =>
        String(project._id)
      )
    )

    const filteredTasks = tasksData.filter((task) => {
      if (!task.projectId) {
        return true
      }

      const taskProjectId =
        typeof task.projectId === 'object'
          ? task.projectId?._id
          : task.projectId

      return validProjectIds.has(
        String(taskProjectId)
      )
    })

    const savedProjectId =
      tasksViewData?.selectedProjectId

    const projectExists = projectsData.some(
      (project) =>
        String(project._id) ===
        String(savedProjectId)
    )

    let selectedProjectId

    if (savedProjectId === NO_PROJECT) {
      selectedProjectId = NO_PROJECT
    } else if (savedProjectId && projectExists) {
      selectedProjectId = String(savedProjectId)
    } else if (projectsData.length > 0) {
      selectedProjectId = String(projectsData[0]._id)
    } else {
      selectedProjectId = NO_PROJECT
    }

    return {
      ok: true,
      tasks: filteredTasks,
      projects: projectsData,
      timeEntries: timeEntriesData,
      selectedProjectId,
    }
  } catch (error) {
    return { ok: false, error }
  }
}

function Task() {
  const {
    activeTimer,
    elapsedSeconds,
    startTimer,
    pauseTimer,
    resumeTimer,
    stopTimer,
    refreshActiveTimer,
    isSaving: timerSaving,
    error: timerError,
    timeEntriesVersion,
  } = useTimeTracker()

  const {
    getColumnsForProject,
    getTaskCategory,
    refreshColumns,
    createColumn,
    createDefaultColumns,
    updateColumn,
    reorderColumns,
    deleteColumn,
    loading: columnsLoading,
    error: columnsError,
  } = useBoardColumns()

  const [tasks, setTasks] = useState([])
  const [projects, setProjects] = useState([])
  const [selectedProjectId, setSelectedProjectId] =
    useState('')
  const [tasksViewLoaded, setTasksViewLoaded] =
    useState(false)
  const [timeEntries, setTimeEntries] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editingTask, setEditingTask] = useState(null)
  const [taskToDelete, setTaskToDelete] = useState(null)
  const [deletePreview, setDeletePreview] = useState(null)
  const [deletePreviewLoading, setDeletePreviewLoading] =
    useState(false)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [projectId, setProjectId] = useState('')
  const [parentTaskId, setParentTaskId] = useState('')
  const [estimatedHours, setEstimatedHours] = useState('')
  const [columnId, setColumnId] = useState('')
  const [priority, setPriority] = useState('medium')
  const [startDate, setStartDate] = useState('')
  const [completedDate, setCompletedDate] = useState('')
  const [dueDate, setDueDate] = useState('')
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [draggedTask, setDraggedTask] = useState(null)
  const [dragOverColumnId, setDragOverColumnId] =
    useState(null)
  const [draggedColumnId, setDraggedColumnId] =
    useState(null)
  const [columnDialog, setColumnDialog] = useState(null)
  const [columnsManagerOpen, setColumnsManagerOpen] =
    useState(false)
  const [deleteReturnsToManager, setDeleteReturnsToManager] =
    useState(false)
  const [columnToDelete, setColumnToDelete] = useState(null)
  const [columnSaving, setColumnSaving] = useState(false)
  const [columnNotice, setColumnNotice] = useState('')

  // Grows with every load of the page's data; only the latest is shown
  const taskLoadRef = useRef(0)
  // Grows whenever the user chooses a project, so a load that started
  // before cannot bring back the project chosen then
  const projectChangeRef = useRef(0)
  // The card moves still on their way, by task id
  const pendingMovesRef = useRef(new Map())
  const [movingTaskIds, setMovingTaskIds] = useState(() => new Set())
  // Grows with every delete dialog opened; only its own preview is shown
  const deletePreviewRef = useRef(0)

  function showTaskData(result, keepProjectChoice = false) {
    if (result.ok) {
      setTasks(result.tasks)
      setProjects(result.projects)
      setTimeEntries(result.timeEntries)

      if (!keepProjectChoice) {
        setSelectedProjectId(result.selectedProjectId)
      }

      setTasksViewLoaded(true)
    } else {
      setError(result.error.message)
    }

    setLoading(false)
  }

  function handleProjectChange(event) {
    projectChangeRef.current += 1
    setSelectedProjectId(event.target.value)
  }

  async function loadData() {
    const request = ++taskLoadRef.current
    const projectChanges = projectChangeRef.current

    setError('')

    // A card move still on its way would otherwise be read back from
    // before it was saved
    await Promise.allSettled(pendingMovesRef.current.values())

    const result = await fetchTaskData()

    if (taskLoadRef.current !== request) {
      return
    }

    showTaskData(
      result,
      projectChangeRef.current !== projectChanges
    )
  }

  // The first load. The error is still empty then, so there is nothing to
  // clear before loading. Only the latest load is shown, so a stale answer
  // cannot bring back an old project choice that then gets saved.
  useEffect(() => {
    let ignore = false
    const request = ++taskLoadRef.current

    fetchTaskData().then((result) => {
      if (!ignore && taskLoadRef.current === request) {
        showTaskData(result)
      }
    })

    return () => {
      ignore = true
    }
  }, [])

  // Columns are re-read whenever the Tasks view opens, since another view
  // (or the AI Assistant) may have created or changed them.
  useEffect(() => {
    refreshColumns().catch((refreshError) => {
      setError(refreshError.message)
    })
  }, [refreshColumns])

  useEffect(() => {
    if (!tasksViewLoaded || !selectedProjectId) {
      return
    }

    saveTasksView(selectedProjectId).catch((error) => {
      setError(error.message)
    })
  }, [selectedProjectId, tasksViewLoaded])

  useEffect(() => {
    if (timeEntriesVersion === 0) {
      return
    }

    // Only the latest refresh is shown, so an older answer cannot replace
    // newer time entries
    let ignore = false

    async function refreshTimeEntries() {
      try {
        const data = await getTimeEntries()

        if (!ignore) {
          setTimeEntries(data)
        }
      } catch (error) {
        console.error(
          'Failed to refresh time entries:',
          error
        )
      }
    }

    refreshTimeEntries()

    return () => {
      ignore = true
    }
  }, [timeEntriesVersion])

  // Close the delete dialog on Escape, following the same condition as the overlay click.
  useEffect(() => {
    if (!taskToDelete) {
      return
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape' && !deleting) {
        setTaskToDelete(null)
      }
    }

    window.addEventListener('keydown', handleKeyDown)

    return () => {
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [taskToDelete, deleting])

  // Close the edit modal on Escape, following the same condition as the Cancel button.
  useEffect(() => {
    if (!editingTask) {
      return
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape' && !saving) {
        resetForm()
      }
    }

    window.addEventListener('keydown', handleKeyDown)

    return () => {
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [editingTask, saving])

  function resetForm() {
    setTitle('')
    setDescription('')
    setProjectId('')
    setParentTaskId('')
    setEstimatedHours('')
    setColumnId('')
    setPriority('medium')
    setStartDate('')
    setCompletedDate('')
    setDueDate('')
    setEditingTask(null)
    setShowForm(false)
  }

  // Same rule as the backend (pickColumnForCategory): the first column
  // with the given category, or else the board's first column.
  function pickColumnForCategory(columns, category) {
    return (
      columns.find((column) => column.category === category) ||
      columns[0] ||
      null
    )
  }

  function startCreate() {
    resetForm()

    const nextProjectId =
      selectedProjectId === NO_PROJECT
        ? ''
        : selectedProjectId

    setProjectId(nextProjectId)
    setColumnId(
      getColumnsForProject(nextProjectId)[0]?._id || ''
    )
    setShowForm(true)
  }

  function formatDateInput(date) {
    return date
      ? new Date(date).toISOString().split('T')[0]
      : ''
  }

  function getTodayDate() {
    return new Date().toISOString().split('T')[0]
  }

  function startEdit(task) {
    setTitle(task.title || '')
    setDescription(task.description || '')
    setProjectId(task.projectId || '')
    setParentTaskId(task.parentTaskId || '')

    setEstimatedHours(
      task.estimatedMinutes !== undefined &&
        task.estimatedMinutes !== null
        ? String(
            Number(
              (
                task.estimatedMinutes / 60
              ).toFixed(2)
            )
          )
        : ''
    )

    const taskColumns = getColumnsForProject(
      getTaskProjectId(task)
    )

    setColumnId(
      taskColumns.some(
        (column) =>
          String(column._id) === String(task.columnId)
      )
        ? String(task.columnId)
        : pickColumnForCategory(
            taskColumns,
            getTaskCategory(task)
          )
            ?._id || ''
    )
    setPriority(task.priority || 'medium')

    setStartDate(formatDateInput(task.startDate))
    setCompletedDate(formatDateInput(task.completedDate))

    setDueDate(
      task.dueDate
        ? new Date(task.dueDate)
            .toISOString()
            .split('T')[0]
        : ''
    )

    setEditingTask(task)
    setShowForm(true)
  }

  async function handleSubmit(event) {
    event.preventDefault()

    if (!title.trim()) {
      return
    }

    const normalizedHours = estimatedHours
      .trim()
      .replace(',', '.')

    if (
      normalizedHours &&
      (!Number.isFinite(
        Number(normalizedHours)
      ) ||
        Number(normalizedHours) < 0)
    ) {
      setError(
        'Estimated time must be a valid positive number.'
      )
      return
    }

    const selectedColumn = formColumns.find(
      (column) => String(column._id) === String(columnId)
    )

    if (!selectedColumn) {
      setError(
        "Choose a column. If the project has no columns, create them on the project's task board first."
      )
      return
    }

    try {
      setSaving(true)
      setError('')

      // The column is the task's status. The backend derives the dates
      // from the column's category; they are resolved here too only so
      // the request already matches what will be saved.
      const resolvedDates = resolveTaskStatusDates(
        {
          status: selectedColumn.category,
          startDate,
          completedDate,
        },
        getTodayDate()
      )

      const task = {
        title: title.trim(),
        description: description.trim(),
        projectId: projectId || null,
        parentTaskId: parentTaskId || null,
        columnId: selectedColumn._id,
        estimatedMinutes: normalizedHours
          ? Math.round(
              Number(normalizedHours) * 60
            )
          : 0,
        priority,
        startDate: resolvedDates.startDate,
        completedDate: resolvedDates.completedDate,
        dueDate: dueDate || null,
      }

      if (editingTask) {
        await updateTask(
          editingTask._id,
          task
        )
      } else {
        await createTask(task)
      }

      await loadData()
      resetForm()
    } catch (error) {
      setError(error.message)
    } finally {
      setSaving(false)
    }
  }

  // The completed date only exists for tasks in a completed-category
  // column, so choosing any other column clears it (the backend would
  // clear it anyway) and the field stays disabled until a completed
  // column is chosen again.
  function handleFormColumnChange(nextColumnId, columns = formColumns) {
    setColumnId(nextColumnId)

    const nextColumn = columns.find(
      (column) => String(column._id) === String(nextColumnId)
    )

    if (nextColumn?.category !== 'completed') {
      setCompletedDate('')
    }
  }

  function handleDelete(task) {
    // Only this dialog's preview is shown, not one asked for an earlier
    // dialog that was closed meanwhile
    const request = ++deletePreviewRef.current

    setTaskToDelete(task)
    setDeletePreview(null)
    setDeletePreviewLoading(true)

    getTaskDeletePreview(task._id)
      .then((preview) => {
        if (deletePreviewRef.current === request) {
          setDeletePreview(preview)
        }
      })
      .catch((error) => {
        if (deletePreviewRef.current === request) {
          setError(error.message)
        }
      })
      .finally(() => {
        if (deletePreviewRef.current === request) {
          setDeletePreviewLoading(false)
        }
      })
  }

  async function confirmDelete() {
    if (!taskToDelete) {
      return
    }

    try {
      setDeleting(true)
      setError('')

      // The backend detaches direct subtasks and cancels any active timer
      // that belongs to this task as part of the same delete, so the
      // task list, time entries and timer all need a fresh fetch rather
      // than an optimistic local filter.
      await deleteTask(taskToDelete._id)

      // A card move still on its way would otherwise be read back from
      // before it was saved
      await Promise.allSettled(pendingMovesRef.current.values())

      const [tasksData, timeEntriesData] = await Promise.all([
        getTasks(),
        getTimeEntries(),
      ])

      setTasks(tasksData)
      setTimeEntries(timeEntriesData)
      refreshActiveTimer()

      setTaskToDelete(null)
      setDeletePreview(null)
    } catch (error) {
      setError(error.message)
    } finally {
      setDeleting(false)
    }
  }

  // Moves a task to another column of its own board (card menu or drag and
  // drop). The column is the task's status; its dates follow the new
  // column's category.
  // One move per card at a time, and none while a task is being saved or
  // deleted (their reload would undo it): otherwise answers could arrive in
  // another order than the moves were made, and the card would end up in
  // another column than on the server.
  async function handleColumnChange(
    task,
    newColumnId
  ) {
    const newColumn = getColumnsForProject(
      getTaskProjectId(task)
    ).find(
      (column) => String(column._id) === String(newColumnId)
    )

    if (
      !newColumn ||
      saving ||
      deleting ||
      pendingMovesRef.current.has(task._id)
    ) {
      return
    }

    const move = moveTask(task, newColumn)

    pendingMovesRef.current.set(task._id, move)
    setMovingTaskIds(new Set(pendingMovesRef.current.keys()))

    try {
      await move
    } finally {
      pendingMovesRef.current.delete(task._id)
      setMovingTaskIds(new Set(pendingMovesRef.current.keys()))
    }
  }

  async function moveTask(task, newColumn) {
    try {
      setError('')

      const resolvedDates = resolveTaskStatusDates(
        {
          status: newColumn.category,
          startDate: task.startDate,
          completedDate: task.completedDate,
        },
        getTodayDate()
      )

      const updatedTask = await updateTask(
        task._id,
        {
          title: task.title,
          description: task.description || '',
          projectId: task.projectId || null,
          parentTaskId:
            task.parentTaskId || null,
          columnId: newColumn._id,
          estimatedMinutes:
            task.estimatedMinutes || 0,
          priority: task.priority || 'medium',
          startDate: resolvedDates.startDate,
          completedDate: resolvedDates.completedDate,
          dueDate: task.dueDate || null,
        }
      )

      setTasks((currentTasks) =>
        currentTasks.map((item) =>
          item._id === updatedTask._id
            ? updatedTask
            : item
        )
      )
    } catch (error) {
      setError(error.message)
    }
  }

  function handleTaskDragStart(event, task) {
    setDraggedTask(task)
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData(TASK_DRAG_TYPE, task._id)
  }

  function handleTaskDragEnd() {
    setDraggedTask(null)
    setDragOverColumnId(null)
  }

  // Column reordering, the same HTML5 drag and drop as the dashboard's
  // widgets (moveWidget): dragging starts from the column header, and
  // dropping on another column puts the dragged one in its place.
  function handleColumnDragStart(event, column) {
    setDraggedColumnId(String(column._id))
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData(COLUMN_DRAG_TYPE, column._id)
  }

  function handleColumnDragEnd() {
    setDraggedColumnId(null)
    setDragOverColumnId(null)
  }

  function handleColumnAreaDragOver(event, column) {
    const isTask = hasDragType(event, TASK_DRAG_TYPE)
    const isColumn = hasDragType(event, COLUMN_DRAG_TYPE)

    if (!isTask && !isColumn) {
      return
    }

    event.preventDefault()
    event.dataTransfer.dropEffect = 'move'
    setDragOverColumnId(String(column._id))
  }

  async function saveColumnOrder(columnIds) {
    try {
      setError('')
      await reorderColumns(boardProjectId, columnIds)
    } catch (reorderError) {
      setError(reorderError.message)
    }
  }

  function moveColumnTo(draggedId, targetId) {
    const ids = boardColumns.map((column) => String(column._id))
    const draggedIndex = ids.indexOf(String(draggedId))
    const targetIndex = ids.indexOf(String(targetId))

    if (
      draggedIndex === -1 ||
      targetIndex === -1 ||
      draggedIndex === targetIndex
    ) {
      return
    }

    const [moved] = ids.splice(draggedIndex, 1)
    ids.splice(targetIndex, 0, moved)

    saveColumnOrder(ids)
  }

  // Move left / Move right in the column settings, for keyboard use.
  function moveColumnBy(column, offset) {
    const ids = boardColumns.map((item) => String(item._id))
    const index = ids.indexOf(String(column._id))
    const targetIndex = index + offset

    if (
      index === -1 ||
      targetIndex < 0 ||
      targetIndex >= ids.length
    ) {
      return
    }

    moveColumnTo(ids[index], ids[targetIndex])
  }

  async function handleColumnAreaDrop(event, column) {
    if (hasDragType(event, COLUMN_DRAG_TYPE)) {
      event.preventDefault()
      setDragOverColumnId(null)

      const draggedId = event.dataTransfer.getData(
        COLUMN_DRAG_TYPE
      )

      setDraggedColumnId(null)

      if (draggedId) {
        moveColumnTo(draggedId, column._id)
      }

      return
    }

    if (!hasDragType(event, TASK_DRAG_TYPE)) {
      return
    }

    event.preventDefault()
    setDragOverColumnId(null)

    if (
      !draggedTask ||
      String(draggedTask.columnId) === String(column._id)
    ) {
      setDraggedTask(null)
      return
    }

    await handleColumnChange(draggedTask, column._id)
    setDraggedTask(null)
  }

  const projectTasks = tasks.filter((task) => {
    if (selectedProjectId === NO_PROJECT) {
      return !task.projectId
    }

    const taskProjectId =
      typeof task.projectId === 'object'
        ? task.projectId?._id
        : task.projectId

    return (
      String(taskProjectId) ===
      String(selectedProjectId)
    )
  })

  // The board shown is the selected project's (or the no-project board);
  // the form's column menu lists the columns of the project chosen in the
  // form, which can differ while a task is being moved.
  const boardProjectId =
    selectedProjectId === NO_PROJECT ? null : selectedProjectId
  const boardColumns = getColumnsForProject(boardProjectId)
  const formColumns = getColumnsForProject(projectId)
  const formColumn = formColumns.find(
    (column) => String(column._id) === String(columnId)
  )

  // Column dialogs opened from Manage columns return to it when they
  // close, so several columns can be set up in one go.
  function openColumnsManager() {
    setColumnNotice('')
    setColumnsManagerOpen(true)
  }

  function openCreateColumn(category) {
    setColumnNotice('')
    setColumnsManagerOpen(false)
    setColumnDialog({
      mode: 'create',
      category,
      fromManager: true,
    })
  }

  function openColumnSettings(column, fromManager = false) {
    setColumnNotice('')
    setColumnsManagerOpen(false)
    setColumnDialog({
      mode: 'edit',
      columnId: column._id,
      fromManager,
    })
  }

  function closeColumnsManager() {
    setColumnsManagerOpen(false)
  }

  function openDeleteColumn(column) {
    setDeleteReturnsToManager(Boolean(columnDialog?.fromManager))
    setColumnDialog(null)
    setColumnToDelete(column)
  }

  function closeDeleteColumn() {
    if (deleteReturnsToManager) {
      setColumnsManagerOpen(true)
    }

    setDeleteReturnsToManager(false)
    setColumnToDelete(null)
  }

  function closeColumnDialog() {
    if (columnDialog?.fromManager) {
      setColumnsManagerOpen(true)
    }

    setColumnDialog(null)
  }

  async function handleUseDefaultColumns() {
    try {
      setColumnSaving(true)
      setError('')
      await createDefaultColumns(boardProjectId)
    } catch (columnError) {
      setError(columnError.message)
    } finally {
      setColumnSaving(false)
    }
  }

  async function handleSaveColumn(fields) {
    try {
      setColumnSaving(true)
      setError('')

      if (columnDialog.mode === 'create') {
        await createColumn({
          projectId: boardProjectId,
          ...fields,
        })
      } else {
        const column = boardColumns.find(
          (item) => item._id === columnDialog.columnId
        )

        await updateColumn(columnDialog.columnId, fields)

        // A group change updates the dates of every task in the column
        // on the server, so the tasks are re-read.
        if (column && column.category !== fields.category) {
          setTasks(await getTasks())
        }
      }

      closeColumnDialog()
    } catch (columnError) {
      setError(columnError.message)
    } finally {
      setColumnSaving(false)
    }
  }

  function getColumnTaskCount(column) {
    return tasks.filter(
      (task) => String(task.columnId) === String(column._id)
    ).length
  }

  async function handleConfirmDeleteColumn(moveTo) {
    if (!columnToDelete) {
      return
    }

    try {
      setColumnSaving(true)
      setError('')

      const result = await deleteColumn(
        columnToDelete._id,
        moveTo
      )

      if (result.movedTaskCount > 0) {
        setTasks(await getTasks())
      }

      setColumnNotice(
        result.hasCompletedColumn === false
          ? "This board has no column in the Completed status, so its tasks can't be marked completed. Add one in Manage columns or move a column to the Completed status in its settings."
          : ''
      )
      closeDeleteColumn()
    } catch (columnError) {
      setError(columnError.message)
    } finally {
      setColumnSaving(false)
    }
  }

  const columnDialogColumn =
    columnDialog?.mode === 'edit'
      ? boardColumns.find(
          (column) => column._id === columnDialog.columnId
        )
      : null

  function getProjectName(projectId) {
    const project = projects.find(
      (item) =>
        String(item._id) ===
        String(projectId)
    )

    return project
      ? project.name
      : 'No project'
  }

  function getParentTaskName(parentTaskId) {
    const parentTask = tasks.find(
      (task) =>
        String(task._id) ===
        String(parentTaskId)
    )

    return parentTask
      ? parentTask.title
      : 'Unknown task'
  }

  function isDescendant(
    taskId,
    candidateParentId
  ) {
    let currentTask = tasks.find(
      (task) =>
        String(task._id) ===
        String(candidateParentId)
    )

    const visited = new Set()

    while (
      currentTask &&
      currentTask.parentTaskId
    ) {
      const parentId = String(
        currentTask.parentTaskId
      )

      if (
        parentId === String(taskId)
      ) {
        return true
      }

      if (visited.has(parentId)) {
        return false
      }

      visited.add(parentId)

      currentTask = tasks.find(
        (task) =>
          String(task._id) === parentId
      )
    }

    return false
  }

  // task.projectId can be a populated object or a plain id string,
  // depending on how the task was fetched -- same handling as projectTasks.
  function getTaskProjectId(task) {
    return typeof task.projectId === 'object'
      ? task.projectId?._id
      : task.projectId
  }

  function getAvailableParentTasks() {
    return tasks.filter((task) => {
      if (
        editingTask &&
        String(task._id) ===
          String(editingTask._id)
      ) {
        return false
      }

      if (
        editingTask &&
        isDescendant(
          editingTask._id,
          task._id
        )
      ) {
        return false
      }

      // Only tasks in the form's currently selected project (or, if none
      // is selected, only tasks that also have no project) can be a parent.
      if (!projectId) {
        return !getTaskProjectId(task)
      }

      return (
        String(getTaskProjectId(task)) ===
        String(projectId)
      )
    })
  }

  function getChildTasks(parentId) {
    return tasks.filter(
      (task) =>
        String(task.parentTaskId) ===
        String(parentId)
    )
  }

  function getTotalEstimatedMinutes(
    taskId,
    visited = new Set()
  ) {
    const task = tasks.find(
      (item) =>
        String(item._id) ===
        String(taskId)
    )

    if (
      !task ||
      visited.has(String(taskId))
    ) {
      return 0
    }

    const nextVisited = new Set(visited)
    nextVisited.add(String(taskId))

    const ownMinutes =
      Number(task.estimatedMinutes) || 0

    const childMinutes =
      getChildTasks(taskId).reduce(
        (total, childTask) =>
          total +
          getTotalEstimatedMinutes(
            childTask._id,
            nextVisited
          ),
        0
      )

    return ownMinutes + childMinutes
  }

  function getOwnTrackedMinutes(taskId) {
    const savedMinutes = timeEntries
      .filter(
        (entry) =>
          String(entry.taskId) ===
          String(taskId)
      )
      .reduce(
        (total, entry) =>
          total +
          (Number(entry.duration) || 0),
        0
      )

    const activeMinutes =
      activeTimer &&
      String(activeTimer.taskId) ===
        String(taskId)
        ? elapsedSeconds / 60
        : 0

    return savedMinutes + activeMinutes
  }

  function getTotalTrackedMinutes(
    taskId,
    visited = new Set()
  ) {
    if (visited.has(String(taskId))) {
      return 0
    }

    const nextVisited = new Set(visited)
    nextVisited.add(String(taskId))

    const ownMinutes =
      getOwnTrackedMinutes(taskId)

    const childMinutes =
      getChildTasks(taskId).reduce(
        (total, childTask) =>
          total +
          getTotalTrackedMinutes(
            childTask._id,
            nextVisited
          ),
        0
      )

    return ownMinutes + childMinutes
  }

  function formatDuration(minutes) {
    if (!minutes || minutes <= 0) {
      return '0 min'
    }

    const roundedMinutes =
      Math.floor(minutes)

    const hours = Math.floor(
      roundedMinutes / 60
    )

    const remainingMinutes =
      roundedMinutes % 60

    if (hours === 0) {
      return `${remainingMinutes} min`
    }

    if (remainingMinutes === 0) {
      return `${hours} h`
    }

    return `${hours} h ${remainingMinutes} min`
  }

  function isTaskBeingTracked(task) {
    return (
      activeTimer &&
      String(activeTimer.taskId) ===
        String(task._id)
    )
  }

  function handleStartTimer(task) {
    if (activeTimer) {
      return
    }

    startTimer({
      taskId: task._id,
      projectId: task.projectId || null,
      description: task.title || '',
    })
  }

  function renderTask(task) {
    const childTasks =
      getChildTasks(task._id)

    const totalEstimatedMinutes =
      getTotalEstimatedMinutes(task._id)

    const totalTrackedMinutes =
      getTotalTrackedMinutes(task._id)

    const isActive =
      isTaskBeingTracked(task)

    const taskColumns = getColumnsForProject(
      getTaskProjectId(task)
    )

    const taskColumn = taskColumns.find(
      (column) =>
        String(column._id) === String(task.columnId)
    )

    const taskCategory = getTaskCategory(task)

    return (
      <article
        key={task._id}
        className={`task-item status-${taskCategory}`}
        // Not while its previous move or a task save is on its way
        draggable={!movingTaskIds.has(task._id) && !saving}
        onDragStart={(event) =>
          handleTaskDragStart(event, task)
        }
        onDragEnd={handleTaskDragEnd}
      >
        <div className="task-info">
          <div className="task-name-row">
            <h3>{task.title}</h3>

            <span
              className={`task-status ${taskCategory}`}
            >
              {taskColumn
                ? taskColumn.name
                : taskCategoryLabel(taskCategory)}
            </span>

            <span
              className={`task-priority ${task.priority}`}
            >
              {task.priority}
            </span>

            {isActive && (
              <span className="task-timer-active">
                {activeTimer.status === 'paused'
                  ? 'Paused'
                  : 'Tracking'}{' '}
                {formatTimerTime(elapsedSeconds)}
              </span>
            )}
          </div>

          {task.description && (
            <p className="task-description">
              {task.description}
            </p>
          )}

          <div className="task-meta">
            <span>
              Project: {getProjectName(task.projectId)}
            </span>

            {task.parentTaskId && (
              <span>
                Parent: {getParentTaskName(task.parentTaskId)}
              </span>
            )}

            {childTasks.length > 0 && (
              <span>
                {childTasks.length}{' '}
                {childTasks.length === 1
                  ? 'subtask'
                  : 'subtasks'}
              </span>
            )}

            {totalEstimatedMinutes > 0 && (
              <span>
                Estimated: {formatDuration(totalEstimatedMinutes)}
              </span>
            )}

            {totalTrackedMinutes > 0 && (
              <span>
                Tracked: {formatDuration(totalTrackedMinutes)}
              </span>
            )}

            {task.startDate && (
              <span>
                Started:{' '}
                {new Date(task.startDate).toLocaleDateString('fi-FI')}
              </span>
            )}

            {task.completedDate && (
              <span>
                Completed:{' '}
                {new Date(task.completedDate).toLocaleDateString('fi-FI')}
              </span>
            )}

            {task.dueDate && (
              <span>
                Due:{' '}
                {new Date(task.dueDate).toLocaleDateString('fi-FI')}
              </span>
            )}
          </div>
        </div>

        <div className="task-actions">
          <select
            className="task-column-select"
            value={taskColumn ? String(taskColumn._id) : ''}
            onChange={(event) =>
              handleColumnChange(task, event.target.value)
            }
            disabled={movingTaskIds.has(task._id) || saving}
            aria-label={`Change status for ${task.title}`}
          >
            {!taskColumn && (
              <option value="" disabled>
                Choose column
              </option>
            )}

            {taskColumns.map((column) => (
              <option
                key={column._id}
                value={column._id}
              >
                {column.name}
              </option>
            ))}
          </select>

          {!activeTimer && (
            <button
              type="button"
              onClick={() => handleStartTimer(task)}
            >
              Start
            </button>
          )}

          {isActive &&
            activeTimer.status === 'running' && (
              <button
                type="button"
                onClick={pauseTimer}
                disabled={timerSaving}
              >
                Pause
              </button>
            )}

          {isActive &&
            activeTimer.status === 'paused' && (
              <button
                type="button"
                onClick={resumeTimer}
                disabled={timerSaving}
              >
                Resume
              </button>
            )}

          {isActive && (
            <button
              type="button"
              onClick={stopTimer}
              disabled={timerSaving}
            >
              {timerSaving ? 'Saving...' : 'Stop'}
            </button>
          )}

          <button
            type="button"
            onClick={() => startEdit(task)}
          >
            Edit
          </button>

          <button
            type="button"
            onClick={() => handleDelete(task)}
          >
            Delete
          </button>
        </div>
      </article>
    )
  }

  if (loading) {
    return (
      <main className="tasks-page">
        <div className="tasks-loading">
          Loading tasks...
        </div>
      </main>
    )
  }

  return (
    <main className="tasks-page">
      <div className="tasks-intro">
        <div>
          <span className="tasks-kicker">
            Workspace
          </span>

          <h1>Tasks</h1>

          <p>
            Manage your work and track task progress.
          </p>
        </div>

        <div className="tasks-project-select">
          <label htmlFor="tasks-project">
            Project
          </label>

          <select
            id="tasks-project"
            value={selectedProjectId}
            onChange={handleProjectChange}
          >
            <option value={NO_PROJECT}>
              No project
            </option>

            {projects.map((project) => (
              <option
                key={project._id}
                value={project._id}
              >
                {project.name}
              </option>
            ))}
          </select>
        </div>

        <button
          className="tasks-create-button"
          type="button"
          onClick={startCreate}
          disabled={boardColumns.length === 0}
          title={
            boardColumns.length === 0
              ? 'Create board columns first'
              : undefined
          }
        >
          + New task
        </button>
      </div>

      {error && (
        <div className="tasks-error">
          {error}
        </div>
      )}

      {timerError && (
        <div className="tasks-error">
          {timerError}
        </div>
      )}

      {showForm && (
        <div
          className={
            editingTask
              ? 'task-edit-modal-overlay'
              : 'task-form-wrapper'
          }
        >
          <section
            className="task-form-panel"
            role={editingTask ? 'dialog' : undefined}
            aria-modal={editingTask ? 'true' : undefined}
            aria-labelledby={
              editingTask ? 'task-edit-dialog-title' : undefined
            }
          >
          <div className="task-form-header">
            <h3 id="task-edit-dialog-title">
              {editingTask
                ? 'Edit task'
                : 'New task'}
            </h3>
          </div>

          <form onSubmit={handleSubmit}>
            <div className="task-form-grid">
              <label className="task-form-full">
                <span>Title</span>

                <input
                  type="text"
                  value={title}
                  onChange={(event) =>
                    setTitle(
                      event.target.value
                    )
                  }
                  placeholder="Task title"
                  maxLength={200}
                  required
                />
              </label>

              <label>
                <span>Project</span>

                <select
                  value={projectId}
                  onChange={(event) => {
                    const nextProjectId =
                      event.target.value

                    setProjectId(nextProjectId)

                    // The selected parent only stays valid if it still
                    // belongs to the project just chosen.
                    const parentTask = tasks.find(
                      (task) =>
                        String(task._id) ===
                        String(parentTaskId)
                    )

                    if (parentTask) {
                      const parentProjectId =
                        getTaskProjectId(parentTask)

                      const parentStillMatches =
                        nextProjectId
                          ? String(
                              parentProjectId
                            ) ===
                            String(nextProjectId)
                          : !parentProjectId

                      if (!parentStillMatches) {
                        setParentTaskId('')
                      }
                    }

                    // Preselect the column the backend would pick for a
                    // move (the first one with the same category, or the
                    // first column); the user can still choose another.
                    const nextColumns =
                      getColumnsForProject(nextProjectId)

                    const nextColumn = pickColumnForCategory(
                      nextColumns,
                      formColumn
                        ? formColumn.category
                        : editingTask
                          ? getTaskCategory(editingTask)
                          : 'todo'
                    )

                    handleFormColumnChange(
                      nextColumn ? nextColumn._id : '',
                      nextColumns
                    )
                  }}
                >
                  <option value="">
                    No project
                  </option>

                  {projects.map(
                    (project) => (
                      <option
                        key={project._id}
                        value={
                          project._id
                        }
                      >
                        {project.name}
                      </option>
                    )
                  )}
                </select>
              </label>

              <label>
                <span>Parent task</span>

                <select
                  value={parentTaskId}
                  onChange={(event) =>
                    setParentTaskId(
                      event.target.value
                    )
                  }
                >
                  <option value="">
                    No parent task
                  </option>

                  {getAvailableParentTasks().map(
                    (task) => (
                      <option
                        key={task._id}
                        value={task._id}
                      >
                        {task.title}
                      </option>
                    )
                  )}
                </select>
              </label>

              <label>
                <span>
                  Estimated time (hours)
                </span>

                <input
                  className="task-estimated-input"
                  type="text"
                  inputMode="decimal"
                  value={estimatedHours}
                  onChange={(event) =>
                    setEstimatedHours(
                      event.target.value
                    )
                  }
                  placeholder="e.g. 1.5"
                />
              </label>

              <label>
                <span>Status</span>

                <select
                  id="task-form-status"
                  value={columnId}
                  onChange={(event) =>
                    handleFormColumnChange(
                      event.target.value
                    )
                  }
                  disabled={formColumns.length === 0}
                  required
                >
                  {formColumns.length === 0 && (
                    <option value="">
                      No columns
                    </option>
                  )}

                  {formColumns.map((column) => (
                    <option
                      key={column._id}
                      value={column._id}
                    >
                      {column.name}
                    </option>
                  ))}
                </select>

                {formColumns.length === 0 && (
                  <small className="task-form-hint">
                    This project has no board columns. Create
                    them on its task board first.
                  </small>
                )}
              </label>

              <label>
                <span>Priority</span>

                <select
                  value={priority}
                  onChange={(event) =>
                    setPriority(
                      event.target.value
                    )
                  }
                >
                  <option value="low">
                    Low
                  </option>

                  <option value="medium">
                    Medium
                  </option>

                  <option value="high">
                    High
                  </option>
                </select>
              </label>

              <label>
                <span>Start date</span>

                <input
                  className="task-date-input"
                  type="date"
                  value={startDate}
                  onChange={(event) =>
                    setStartDate(
                      event.target.value
                    )
                  }
                />
              </label>

              <label>
                <span>Completed date</span>

                <input
                  className="task-date-input"
                  type="date"
                  value={completedDate}
                  onChange={(event) =>
                    setCompletedDate(
                      event.target.value
                    )
                  }
                  disabled={
                    formColumn?.category !== 'completed'
                  }
                  title={
                    formColumn?.category !== 'completed'
                      ? 'Only tasks in a Completed column have a completed date'
                      : undefined
                  }
                />
              </label>

              <label>
                <span>Due date</span>

                <input
                  className="task-date-input"
                  type="date"
                  value={dueDate}
                  onChange={(event) =>
                    setDueDate(
                      event.target.value
                    )
                  }
                />
              </label>

              <label className="task-form-full">
                <span>Description</span>

                <textarea
                  value={description}
                  onChange={(event) =>
                    setDescription(
                      event.target.value
                    )
                  }
                  placeholder="Task description"
                  maxLength={2000}
                />
              </label>
            </div>

            <div className="task-form-actions">
              <button
                type="button"
                onClick={resetForm}
                disabled={saving}
              >
                Cancel
              </button>

              <button
                className="task-save-button"
                type="submit"
                disabled={saving || !formColumn}
              >
                {saving
                  ? 'Saving...'
                  : editingTask
                    ? 'Save changes'
                    : 'Create task'}
              </button>
            </div>
          </form>
          </section>
        </div>
      )}

      <section className="tasks-list">
        <div className="tasks-list-header">
          <span>
            {projectTasks.length}{' '}
            {projectTasks.length === 1
              ? 'TASK'
              : 'TASKS'}
          </span>

          {boardColumns.length > 0 && (
            <button
              className="task-board-manage-columns"
              type="button"
              onClick={openColumnsManager}
              disabled={columnSaving}
            >
              Manage columns
            </button>
          )}
        </div>

        {columnNotice && (
          <div className="tasks-board-notice">
            {columnNotice}
          </div>
        )}

        {/* Until the columns have loaded, the board's emptiness is not
            known yet: no "No columns yet" or default columns offer.
            Neither when loading them failed: then an error and a retry */}
        {columnsLoading ? (
          <div className="tasks-loading">
            Loading tasks...
          </div>
        ) : boardColumns.length === 0 && columnsError ? (
          <ColumnsLoadError className="tasks-error" />
        ) : boardColumns.length === 0 ? (
          <div className="tasks-empty tasks-board-empty">
            <h3>No columns yet</h3>

            <p>
              This board has no columns. Create columns before
              adding tasks.
            </p>

            <div className="tasks-board-empty-actions">
              <button
                className="tasks-default-columns-button"
                type="button"
                onClick={handleUseDefaultColumns}
                disabled={columnSaving}
              >
                Use default columns
              </button>

              <button
                className="tasks-add-column-button"
                type="button"
                onClick={openColumnsManager}
                disabled={columnSaving}
              >
                Set up columns
              </button>
            </div>
          </div>
        ) : (
          <div
            className="task-board"
            style={{
              '--task-board-columns': boardColumns.length,
            }}
          >
            {boardColumns.map((column) => {
              const columnTasks = projectTasks.filter(
                (task) =>
                  String(task.columnId) ===
                  String(column._id)
              )

              return (
                <section
                  key={column._id}
                  data-column-id={column._id}
                  data-column-category={column.category}
                  className={`task-column ${
                    dragOverColumnId === String(column._id)
                      ? 'task-column-drag-over'
                      : ''
                  } ${
                    draggedColumnId === String(column._id)
                      ? 'task-column-dragging'
                      : ''
                  }`}
                  style={{
                    '--task-column-color': column.color,
                  }}
                  onDragOver={(event) =>
                    handleColumnAreaDragOver(event, column)
                  }
                  onDrop={(event) =>
                    handleColumnAreaDrop(event, column)
                  }
                  onDragLeave={(event) => {
                    if (
                      event.currentTarget ===
                      event.target
                    ) {
                      setDragOverColumnId(null)
                    }
                  }}
                >
                  <div
                    className="task-column-header"
                    draggable
                    onDragStart={(event) =>
                      handleColumnDragStart(event, column)
                    }
                    onDragEnd={handleColumnDragEnd}
                    title="Drag to reorder columns"
                  >
                    <div>
                      <h3>{column.name}</h3>
                    </div>

                    <span className="task-column-count">
                      {columnTasks.length}
                    </span>

                    <button
                      className="task-column-settings-button"
                      type="button"
                      onClick={() =>
                        openColumnSettings(column)
                      }
                      aria-label={`Settings for column ${column.name}`}
                    >
                      ⋯
                    </button>
                  </div>

                  <div className="task-column-list">
                    {columnTasks.length === 0 ? (
                      <div className="task-column-empty">
                        No tasks
                      </div>
                    ) : (
                      columnTasks.map((task) =>
                        renderTask(task)
                      )
                    )}
                  </div>
                </section>
              )
            })}
          </div>
        )}
      </section>

      {columnsManagerOpen && (
        <BoardColumnsManager
          boardColumns={boardColumns}
          onClose={closeColumnsManager}
          onAddColumn={openCreateColumn}
          onOpenColumn={(column) =>
            openColumnSettings(column, true)
          }
        />
      )}

      {columnDialog &&
        (columnDialog.mode === 'create' ||
          columnDialogColumn) && (
          <ColumnSettingsDialog
            key={columnDialog.columnId || 'create'}
            mode={columnDialog.mode}
            column={columnDialogColumn}
            category={columnDialog.category}
            boardColumns={boardColumns}
            saving={columnSaving}
            onCancel={closeColumnDialog}
            onSave={handleSaveColumn}
            onMove={(offset) =>
              moveColumnBy(columnDialogColumn, offset)
            }
            onDelete={() =>
              openDeleteColumn(columnDialogColumn)
            }
          />
        )}

      {columnToDelete && (
        <ColumnDeleteDialog
          column={columnToDelete}
          otherColumns={boardColumns.filter(
            (column) => column._id !== columnToDelete._id
          )}
          taskCount={getColumnTaskCount(columnToDelete)}
          deleting={columnSaving}
          onCancel={closeDeleteColumn}
          onConfirm={handleConfirmDeleteColumn}
        />
      )}

      {taskToDelete && (
        <div
          className="delete-dialog-overlay"
          onClick={() => {
            if (!deleting) {
              setTaskToDelete(null)
            }
          }}
        >
          <div
            className="delete-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="task-delete-dialog-title"
            onClick={(event) =>
              event.stopPropagation()
            }
          >
            <span className="delete-dialog-kicker">
              CONFIRM ACTION
            </span>

            <h3 id="task-delete-dialog-title">
              Delete task?
            </h3>

            <p>
              Are you sure you want to delete{' '}
              <strong>
                {taskToDelete.title}
              </strong>
              ? This action cannot be undone.
            </p>

            {deletePreview &&
              deletePreview.trackedMinutes > 0 && (
                <p>
                  {`This task has ${formatDuration(
                    deletePreview.trackedMinutes
                  )} of tracked time. It will be deleted.`}
                </p>
              )}

            {deletePreview &&
              deletePreview.subtasks.length > 0 && (
                <p>
                  {`This task has ${
                    deletePreview.subtasks.length
                  } subtask${
                    deletePreview.subtasks.length === 1
                      ? ''
                      : 's'
                  }: ${deletePreview.subtasks
                    .map((subtask) => subtask.title)
                    .join(', ')}. ${
                    deletePreview.subtasks.length === 1
                      ? 'It will become a task without a parent.'
                      : 'They will become tasks without a parent.'
                  }`}
                </p>
              )}

            <div className="delete-dialog-actions">
              <button
                type="button"
                onClick={() =>
                  setTaskToDelete(null)
                }
                disabled={deleting}
              >
                Cancel
              </button>

              <button
                className="delete-dialog-confirm"
                type="button"
                onClick={confirmDelete}
                disabled={
                  deleting || deletePreviewLoading
                }
              >
                {deleting
                  ? 'Deleting...'
                  : 'Delete task'}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  )
}

export default Task