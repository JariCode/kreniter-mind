import { Fragment, useEffect, useRef, useState } from 'react'
import { getProjects } from '../../api/projects'
import { getTasks } from '../../api/tasks'
import { getTimeEntries } from '../../api/timeEntries'
import { getNotes } from '../../api/notes'
import { getTimeline } from '../../api/timeline'
import { getTimeView } from '../../api/timeView'
import {
  getDashboardLayout,
  saveDashboardLayout,
} from '../../api/dashboardLayoutApi'
import DashboardGrid from '../DashboardWidgets/DashboardGrid'
import WidgetLibrary from '../DashboardWidgets/WidgetLibrary'
import CalendarWidget from '../DashboardWidgets/CalendarWidget'
import Project from '../../pages/Projects/Project'
import Task from '../../pages/Tasks/Task'
import Note from '../../pages/Notes/Note'
import Timeline from '../../pages/Timeline/Timeline'
import Time from '../../pages/Time/Time'
import Calendar from '../../pages/Calendar/Calendar'
import Files from '../../pages/Files/Files'
import Assistant from '../../pages/AI/Assistant'
import CodingAI from '../../pages/CodingAI/CodingAI'
import Reports from '../../pages/Reports/Reports'
import Account from '../../pages/Account/Account'
import Settings from '../../pages/Settings/Settings'
import LegalPage from '../../pages/Legal/LegalPage'
import { isLegalPage } from '../../pages/Legal/legal'
import {
  createConversation,
  sendMessage,
} from '../../api/ai'
import { useTimeTracker } from '../TimeTracker/useTimeTracker'
import { formatTimerTime } from '../../utils/formatTimerTime'
import { TIMER_ACTION_TYPES } from '../../utils/timerActionTypes'
import { COLUMN_ACTION_TYPES } from '../../utils/taskCategories'
import AssistantMarkdown from '../AI/AssistantMarkdown'
import ActionConfirmCard from '../AI/ActionConfirmCard'
import { useBoardColumns } from '../BoardColumns/useBoardColumns'
import ColumnsLoadError from '../BoardColumns/ColumnsLoadError'
import './MainContent.css'
import '../TimeTracker/TimeTracker.css'

function MainContent({
  activeView,
  onViewChange,
}) {
  const {
    activeTimer,
    elapsedSeconds,
    elapsedMinutes,
    pauseTimer,
    resumeTimer,
    stopTimer,
    isSaving,
    error: timerError,
    timeEntriesVersion,
    refreshActiveTimer,
  } = useTimeTracker()

  // A task's status is its board column; whether it is open, in progress
  // or completed comes from the column's group.
  const {
    getTaskColumn,
    getTaskCategory,
    refreshColumns,
    loading: columnsLoading,
    error: columnsError,
    columns,
  } = useBoardColumns()

  const [projects, setProjects] = useState([])
  const [tasks, setTasks] = useState([])
  const [timeEntries, setTimeEntries] = useState([])
  const [notes, setNotes] = useState([])
  const [timelineProjectId, setTimelineProjectId] = useState('')
  const [timeProjectId, setTimeProjectId] = useState('')

  const [loading, setLoading] = useState(true)
  const [tasksLoading, setTasksLoading] = useState(true)
  const [timeEntriesLoading, setTimeEntriesLoading] = useState(true)
  const [notesLoading, setNotesLoading] = useState(true)

  const [error, setError] = useState('')
  const [tasksError, setTasksError] = useState('')
  const [timeEntriesError, setTimeEntriesError] = useState('')
  const [notesError, setNotesError] = useState('')
  // A task's status comes from its column, so the widgets that show it
  // wait for the columns too instead of showing every task without one
  const taskStatusLoading = tasksLoading || columnsLoading
  // Loading the columns failed and none are known: the widgets show an
  // error and a retry instead of every task without a column
  const columnsFailed = Boolean(columnsError) && columns.length === 0

  const [aiChatOpen, setAiChatOpen] = useState(false)
  const [aiConversation, setAiConversation] = useState(null)
  const [aiMessages, setAiMessages] = useState([])
  const [aiPendingActions, setAiPendingActions] = useState([])
  const [aiInput, setAiInput] = useState('')
  const [aiSending, setAiSending] = useState(false)
  const aiMessagesRef = useRef(null)
  const aiInputRef = useRef(null)

  useEffect(() => {
    if (!aiChatOpen) {
      return
    }

    const element = aiMessagesRef.current

    if (element) {
      element.scrollTop = element.scrollHeight
    }
  }, [aiMessages, aiSending, aiChatOpen])

  useEffect(() => {
    if (!aiChatOpen || aiSending) {
      return
    }

    requestAnimationFrame(() => {
      aiInputRef.current?.focus({
        preventScroll: true,
      })
    })
  }, [aiChatOpen, aiSending])

  const [widgets, setWidgets] = useState([
    {
      type: 'projects',
    },
    {
      type: 'tasks',
    },
    {
      type: 'tracked-time',
    },
    {
      type: 'recent-projects',
    },
    {
      type: 'notes',
    },
    {
      type: 'ai-assistant',
    },
  ])

  const [layoutLoaded, setLayoutLoaded] = useState(false)

  // Every read of the dashboard's data gets a number in the order it was
  // asked for. A result is only shown when no newer read of the same data
  // has been shown already, so a slow older read cannot replace it.
  const dataRequestRef = useRef(0)
  const shownRequestRef = useRef({
    projects: 0,
    tasks: 0,
    timeEntries: 0,
    notes: 0,
  })

  function isNewestRead(type, request) {
    return shownRequestRef.current[type] <= request
  }

  function markShown(type, request) {
    shownRequestRef.current[type] = request
  }

  useEffect(() => {
    let ignore = false
    const request = ++dataRequestRef.current

    function shouldShow(type) {
      return !ignore && isNewestRead(type, request)
    }

    async function loadProjects() {
      try {
        const data = await getProjects()

        if (shouldShow('projects')) {
          markShown('projects', request)
          setProjects(data)
        }
      } catch (error) {
        if (shouldShow('projects')) {
          setError(error.message)
        }
      } finally {
        setLoading(false)
      }
    }

    async function loadTasks() {
      try {
        const data = await getTasks()

        if (shouldShow('tasks')) {
          markShown('tasks', request)
          setTasks(data)
        }
      } catch (error) {
        if (shouldShow('tasks')) {
          setTasksError(error.message)
        }
      } finally {
        setTasksLoading(false)
      }
    }

    async function loadTimeEntries() {
      try {
        const data = await getTimeEntries()

        if (shouldShow('timeEntries')) {
          markShown('timeEntries', request)
          setTimeEntries(data)
        }
      } catch (error) {
        if (shouldShow('timeEntries')) {
          setTimeEntriesError(error.message)
        }
      } finally {
        setTimeEntriesLoading(false)
      }
    }

    async function loadNotes() {
      try {
        const data = await getNotes()

        if (shouldShow('notes')) {
          markShown('notes', request)
          setNotes(data)
        }
      } catch (error) {
        if (shouldShow('notes')) {
          setNotesError(error.message)
        }
      } finally {
        setNotesLoading(false)
      }
    }

    loadProjects()
    loadTasks()
    loadTimeEntries()
    loadNotes()

    return () => {
      ignore = true
    }
  }, [])

  useEffect(() => {
    if (activeView !== 'dashboard') {
      return
    }

    // Only the latest refresh is shown, so an answer from an earlier visit
    // cannot replace newer data
    let ignore = false
    const request = ++dataRequestRef.current

    async function refreshDashboardData() {
      try {
        const [
          projectsData,
          tasksData,
          timeEntriesData,
          notesData,
        ] = await Promise.all([
          getProjects(),
          getTasks(),
          getTimeEntries(),
          getNotes(),
        ])

        if (ignore) {
          return
        }

        // Each kind only when no newer read of it has been shown
        if (isNewestRead('projects', request)) {
          markShown('projects', request)
          setProjects(projectsData)
        }

        if (isNewestRead('tasks', request)) {
          markShown('tasks', request)
          setTasks(tasksData)
        }

        if (isNewestRead('timeEntries', request)) {
          markShown('timeEntries', request)
          setTimeEntries(timeEntriesData)
        }

        if (isNewestRead('notes', request)) {
          markShown('notes', request)
          setNotes(notesData)
        }

        setError('')
        setTasksError('')
        setTimeEntriesError('')
        setNotesError('')
      } catch (error) {
        console.error(
          'Failed to refresh dashboard data:',
          error
        )
      }
    }

    refreshDashboardData()

    return () => {
      ignore = true
    }
  }, [activeView])

  // Columns may have changed in another view (or through the AI
  // Assistant) since the app loaded them.
  useEffect(() => {
    if (activeView !== 'dashboard') {
      return
    }

    refreshColumns().catch((refreshError) => {
      console.error(
        'Failed to refresh board columns:',
        refreshError
      )
    })
  }, [activeView, refreshColumns])

  useEffect(() => {
    if (activeView !== 'dashboard') {
      return
    }

    // Only the latest load is shown, so an answer from an earlier visit
    // cannot bring back a project choice changed in the Timeline since
    let ignore = false

    async function loadTimelineSelection() {
      try {
        const data = await getTimeline()

        if (ignore) {
          return
        }

        setTimelineProjectId(
          data?.selectedProjectId
            ? String(data.selectedProjectId)
            : ''
        )
      } catch (error) {
        console.error(
          'Failed to load timeline selection:',
          error
        )
      }
    }

    loadTimelineSelection()

    return () => {
      ignore = true
    }
  }, [activeView])

  useEffect(() => {
    if (activeView !== 'dashboard') {
      return
    }

    // Only the latest load is shown, so an answer from an earlier visit
    // cannot bring back a project choice changed in Time since
    let ignore = false

    async function loadTimeSelection() {
      try {
        const data = await getTimeView()

        if (ignore) {
          return
        }

        setTimeProjectId(
          data?.selectedProjectId
            ? String(data.selectedProjectId)
            : ''
        )
      } catch (error) {
        console.error(
          'Failed to load time selection:',
          error
        )
      }
    }

    loadTimeSelection()

    return () => {
      ignore = true
    }
  }, [activeView])

  useEffect(() => {
    if (timeEntriesVersion === 0) {
      return
    }

    // Only the latest refresh is shown, and not when a newer read of the
    // time entries has been shown already
    let ignore = false
    const request = ++dataRequestRef.current

    async function refreshTimeEntries() {
      try {
        const data = await getTimeEntries()

        if (ignore || !isNewestRead('timeEntries', request)) {
          return
        }

        markShown('timeEntries', request)
        setTimeEntries(data)
        setTimeEntriesError('')
      } catch (error) {
        console.error(
          'Failed to refresh time entries:',
          error
        )

        if (!ignore) {
          setTimeEntriesError(error.message)
        }
      }
    }

    refreshTimeEntries()

    return () => {
      ignore = true
    }
  }, [timeEntriesVersion])

  // Only the latest load is used: StrictMode runs the effect twice in
  // development. layoutLoaded is set by that load too, so the save effect
  // below cannot store the default layout before the saved one arrives.
  useEffect(() => {
    let ignore = false

    async function loadDashboardLayout() {
      try {
        const data = await getDashboardLayout()

        if (ignore) {
          return
        }

        if (Array.isArray(data.widgets)) {
          setWidgets(
            data.widgets.map((type) => ({
              type,
            }))
          )
        }
      } catch (error) {
        console.error(
          'Failed to load dashboard layout:',
          error
        )
      } finally {
        if (!ignore) {
          setLayoutLoaded(true)
        }
      }
    }

    loadDashboardLayout()

    return () => {
      ignore = true
    }
  }, [])

  useEffect(() => {
    if (!layoutLoaded) {
      return
    }

    const widgetTypes = widgets.map(
      (widget) => widget.type
    )

    saveDashboardLayout(widgetTypes).catch(
      (error) => {
        console.error(
          'Failed to save dashboard layout:',
          error
        )
      }
    )
  }, [widgets, layoutLoaded])

  if (activeView === 'projects') {
    return <Project />
  }

  if (activeView === 'tasks') {
    return <Task />
  }

  if (activeView === 'notes') {
    return <Note />
  }

  if (activeView === 'timeline') {
    return <Timeline />
  }

  if (activeView === 'time') {
    return <Time />
  }

  if (activeView === 'calendar') {
    return <Calendar />
  }

  if (activeView === 'files') {
    return <Files />
  }

  if (activeView === 'reports') {
    return <Reports />
  }

  if (activeView === 'ai-assistant') {
    return <Assistant />
  }

  if (activeView === 'coding-ai') {
    return <CodingAI />
  }

  if (activeView === 'account') {
    return <Account />
  }

  if (activeView === 'settings') {
    return <Settings />
  }

  if (isLegalPage(activeView)) {
    return <LegalPage page={activeView} />
  }

  const openTasks = tasks.filter(
    (task) => getTaskCategory(task) !== 'completed'
  ).length

  const savedTrackedMinutes = timeEntries.reduce(
    (total, entry) =>
      total + (Number(entry.duration) || 0),
    0
  )

  const trackedMinutes =
    savedTrackedMinutes +
    (activeTimer ? elapsedMinutes : 0)

  const trackedHours = Math.floor(
    trackedMinutes / 60
  )

  const trackedRemainingMinutes = Math.floor(
    trackedMinutes % 60
  )

  const trackedTime = `${String(
    trackedHours
  ).padStart(2, '0')}:${String(
    trackedRemainingMinutes
  ).padStart(2, '0')}`

  function getActiveTask() {
    if (!activeTimer?.taskId) {
      return null
    }

    return tasks.find(
      (task) =>
        String(task._id) ===
        String(activeTimer.taskId)
    )
  }

  function getActiveProject() {
    if (!activeTimer?.projectId) {
      return null
    }

    return projects.find(
      (project) =>
        String(project._id) ===
        String(activeTimer.projectId)
    )
  }

  const activeTask = getActiveTask()
  const activeProject = getActiveProject()

  function formatProjectTime(minutes) {
    if (!minutes || minutes <= 0) {
      return '0 h'
    }

    const hours = Math.floor(minutes / 60)
    const remainingMinutes = minutes % 60

    if (hours === 0) {
      return `${remainingMinutes} min`
    }

    if (remainingMinutes === 0) {
      return `${hours} h`
    }

    return `${hours} h ${remainingMinutes} min`
  }

  function getProjectTotalMinutes(projectId) {
    const estimatedMinutes = tasks
      .filter(
        (task) =>
          String(task.projectId) ===
          String(projectId)
      )
      .reduce(
        (total, task) =>
          total +
          (Number(task.estimatedMinutes) || 0),
        0
      )

    const trackedMinutes = timeEntries
      .filter(
        (entry) =>
          String(
            typeof entry.projectId === 'object'
              ? entry.projectId?._id
              : entry.projectId
          ) === String(projectId)
      )
      .reduce(
        (total, entry) =>
          total +
          (Number(entry.duration) || 0),
        0
      )

    return estimatedMinutes + trackedMinutes
  }

  const totalProjectMinutes = projects.reduce(
    (total, project) =>
      total +
      getProjectTotalMinutes(project._id),
    0
  )

  const totalProjectTime = formatProjectTime(
    totalProjectMinutes
  )

  const recentProjects = [...projects]
    .sort((a, b) => {
      const dateA = new Date(a.createdAt).getTime()
      const dateB = new Date(b.createdAt).getTime()

      return dateB - dateA
    })
    .slice(0, 2)

  const recentNotes = [...notes]
    .sort((a, b) => {
      const dateA = new Date(a.createdAt).getTime()
      const dateB = new Date(b.createdAt).getTime()

      return dateB - dateA
    })
    .slice(0, 3)

  const activeTasks = tasks
    .filter((task) => getTaskCategory(task) !== 'completed')
    .slice(0, 2)

  const activeProjects = projects
    .filter(
      (project) =>
        String(project.status || '').toLowerCase() ===
        'active'
    )
    .slice(0, 2)

  const widgetDefinitions = [
    {
      type: 'projects',
      title: 'Projects',
      kicker: 'Projects',
      width: 4,
    },
    {
      type: 'tasks',
      title: 'Tasks',
      kicker: 'Tasks',
      width: 4,
    },
    {
      type: 'tracked-time',
      title: 'Tracked time',
      kicker: 'Tracked time',
      width: 4,
    },
    {
      type: 'recent-projects',
      title: 'Recent projects',
      kicker: 'Recent projects',
      width: 4,
    },
    {
      type: 'timeline',
      title: 'Timeline',
      kicker: 'Timeline',
      width: 4,
    },
    {
      type: 'time',
      title: 'Time',
      kicker: 'Time',
      width: 4,
    },
    {
      type: 'notes',
      title: 'Notes',
      kicker: 'Notes',
      width: 4,
    },
    {
      type: 'ai-assistant',
      title: 'AI Assistant',
      kicker: 'AI Assistant',
      width: 4,
    },
    {
      type: 'calendar',
      title: 'Calendar',
      kicker: 'Calendar',
      width: 4,
    },
  ]

  function removeWidget(widgetType) {
    setWidgets((currentWidgets) =>
      currentWidgets.filter(
        (widget) => widget.type !== widgetType
      )
    )
  }

  function addWidget(widgetType) {
    setWidgets((currentWidgets) => {
      if (
        currentWidgets.some(
          (widget) => widget.type === widgetType
        )
      ) {
        return currentWidgets
      }

      const definition =
        widgetDefinitions.find(
          (widget) =>
            widget.type === widgetType
        )

      if (!definition) {
        return currentWidgets
      }

      return [
        ...currentWidgets,
        {
          type: definition.type,
        },
      ]
    })
  }

  function moveWidget(
    draggedWidgetType,
    targetWidgetType
  ) {
    setWidgets((currentWidgets) => {
      const newWidgets = [...currentWidgets]

      const draggedIndex =
        newWidgets.findIndex(
          (widget) =>
            widget.type === draggedWidgetType
        )

      const targetIndex =
        newWidgets.findIndex(
          (widget) =>
            widget.type === targetWidgetType
        )

      if (
        draggedIndex === -1 ||
        targetIndex === -1
      ) {
        return currentWidgets
      }

      const [draggedWidget] =
        newWidgets.splice(draggedIndex, 1)

      newWidgets.splice(
        targetIndex,
        0,
        draggedWidget
      )

      return newWidgets
    })
  }

  function openAiChat() {
    setAiChatOpen(true)
  }

  function closeAiChat() {
    aiInputRef.current?.blur()
    setAiChatOpen(false)
  }

  async function handleAiChatSubmit(event) {
    event.preventDefault()

    const content = aiInput.trim()

    if (!content || aiSending) {
      return
    }

    try {
      setAiSending(true)

      let conversation = aiConversation

      if (!conversation) {
        conversation = await createConversation()
        setAiConversation(conversation)
      }

      const userMessage = {
        _id: `dashboard-user-${Date.now()}`,
        role: 'user',
        content,
      }

      setAiMessages((current) => [
        ...current,
        userMessage,
      ])

      setAiInput('')

      const data = await sendMessage(
        conversation._id,
        content
      )

      setAiMessages((current) => [
        ...current.filter(
          (message) =>
            message._id !== userMessage._id
        ),
        data.userMessage,
        data.assistantMessage,
      ])

      if (data.pendingActions?.length > 0) {
        setAiPendingActions((current) => [
          ...current,
          ...data.pendingActions,
        ])
      }
    } catch (error) {
      setAiMessages((current) => [
        ...current,
        {
          _id: `dashboard-error-${Date.now()}`,
          role: 'assistant',
          content:
            error.message ||
            'Something went wrong.',
        },
      ])
    } finally {
      setAiSending(false)
    }
  }

  function handleAiActionUpdate(updatedAction, message) {
    setAiPendingActions((current) =>
      current.map((action) =>
        action._id === updatedAction._id
          ? updatedAction
          : action
      )
    )

    // Added the same way a new message from sendMessage is: appending to
    // aiMessages already triggers the existing scroll-to-bottom effect.
    if (message) {
      setAiMessages((current) => [...current, message])
    }

    // Timer actions change state the TimeTracker context already holds, so
    // re-sync it immediately instead of waiting for a reload.
    if (
      TIMER_ACTION_TYPES.includes(updatedAction.type) &&
      updatedAction.status === 'executed'
    ) {
      refreshActiveTimer()
    }

    // Likewise for actions that add board columns, so every view shows
    // the new columns at once.
    if (
      COLUMN_ACTION_TYPES.includes(updatedAction.type) &&
      updatedAction.status === 'executed'
    ) {
      refreshColumns().catch((refreshError) => {
        console.error(
          'Failed to refresh board columns:',
          refreshError
        )
      })
    }
  }

  const availableWidgets =
    widgetDefinitions.filter(
      (widget) =>
        !widgets.some(
          (currentWidget) =>
            currentWidget.type === widget.type
        )
    )

  const dashboardWidgets = widgets
    .map((widget) => {
      const definition =
        widgetDefinitions.find(
          (item) => item.type === widget.type
        )

      if (!definition) {
        return null
      }

      let content = null

      if (widget.type === 'projects') {
        content = (
          <section className="dashboard-stats">
            <article className="dashboard-card">
              <div className="panel-header">
                <button
                  type="button"
                  onClick={() =>
                    onViewChange('projects')
                  }
                >
                  View all
                </button>
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-end',
                  gap: '24px',
                }}
              >
                <div>
                  <strong>
                    {loading
                      ? '...'
                      : projects.filter(
                          (project) =>
                            String(
                              project.status || ''
                            ).toLowerCase() ===
                            'active'
                        ).length}
                  </strong>

                  <p>
                    Active workspaces
                  </p>
                </div>

                <div
                  style={{
                    textAlign: 'right',
                  }}
                >
                  <strong>
                    {loading || tasksLoading
                      ? '...'
                      : totalProjectTime}
                  </strong>

                  <p>
                    Project hours
                  </p>
                </div>
              </div>

              <div className="project-list">
                {!loading &&
                  !error &&
                  activeProjects.map((project) => (
                    <div
                      className="project-item"
                      key={project._id}
                    >
                      <div className="project-marker">
                        <span />
                      </div>

                      <div className="project-info">
                        <strong>
                          {project.name}
                        </strong>
                      </div>

                      <span className="project-status">
                        {project.status}
                      </span>
                    </div>
                  ))}
              </div>
            </article>
          </section>
        )
      }

      if (widget.type === 'tasks') {
        content = (
          <section className="dashboard-stats">
            <article className="dashboard-card tasks-card">
              <div className="card-top">
                {activeTimer && (
                  <span className="time-tracker-status">
                    Tracking
                  </span>
                )}
              </div>

              <div className="panel-header">
                <button
                  type="button"
                  onClick={() =>
                    onViewChange('tasks')
                  }
                >
                  View all
                </button>
              </div>

              <div className="dashboard-task-summary">
                <div className="dashboard-task-count">
                  <strong>
                    {taskStatusLoading || columnsFailed
                      ? '...'
                      : openTasks}
                  </strong>

                  <p>
                    Open tasks
                  </p>
                </div>

                {activeTimer && (
                  <div className="time-tracker-active-task">
                    <span className="tracking-status">
                      <span className="tracking-status-dot" />
                      Tracking
                    </span>

                    <strong>
                      {activeTask?.title ||
                        activeTask?.name ||
                        'Untitled task'}
                    </strong>
                  </div>
                )}
              </div>

              <div className="project-list">
                {!taskStatusLoading && columnsFailed && (
                  <ColumnsLoadError className="time-tracker-error" />
                )}

                {!taskStatusLoading &&
                  !tasksError &&
                  !columnsFailed &&
                  activeTasks.map((task) => (
                    <div
                      className="project-item"
                      key={task._id}
                    >
                      <div className="project-marker">
                        <span />
                      </div>

                      <div className="project-info">
                        <strong>
                          {task.title ||
                            task.name ||
                            'Untitled task'}
                        </strong>

                        {task.description && (
                          <p>
                            {task.description}
                          </p>
                        )}
                      </div>

                      <span
                        className="project-status"
                        style={
                          getTaskColumn(task)
                            ? {
                                // Darkened in the light themes only
                                color: `color-mix(in srgb, ${
                                  getTaskColumn(task).color
                                } var(--column-text-mix), black)`,
                              }
                            : undefined
                        }
                      >
                        {getTaskColumn(task)?.name ||
                          'No column'}
                      </span>
                    </div>
                  ))}
              </div>
            </article>
          </section>
        )
      }

      if (widget.type === 'tracked-time') {
        content = (
          <section className="dashboard-stats">
            <article className="dashboard-card tracked-time-card">
              <div
                className="tracked-time-layout"
                style={{
                  paddingTop: '28px',
                  paddingBottom: '8px',
                }}
              >
                <div className="tracked-time-main">
                  <strong className="time-tracker-time">
                    {timeEntriesLoading
                      ? '...'
                      : activeTimer
                        ? formatTimerTime(
                            elapsedSeconds
                          )
                        : trackedTime}
                  </strong>

                  {!activeTimer && (
                    <p>
                      Total tracked
                    </p>
                  )}
                </div>

                {activeTimer && (
                  <div className="tracked-time-side">
                    <div className="time-tracker-details">
                      <span
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px',
                          marginBottom: '7px',
                          color: 'var(--color-tracking)',
                          fontSize: '0.61rem',
                          fontWeight: 600,
                          letterSpacing: '0.08em',
                          textTransform: 'uppercase',
                        }}
                      >
                        <span
                          style={{
                            width: '5px',
                            height: '5px',
                            borderRadius: '50%',
                            background: 'var(--color-accent)',
                            boxShadow:
                              '0 0 8px rgba(var(--color-accent-rgb), calc(0.7 * var(--accent-strength)))',
                          }}
                        />
                        Tracking
                      </span>

                      <strong>
                        {activeTask?.title ||
                          activeTask?.name ||
                          'No task selected'}
                      </strong>
                    </div>

                    <div className="time-tracker-controls">
                      {activeTimer.status ===
                      'running' ? (
                        <button
                          type="button"
                          className="time-tracker-button time-tracker-button-pause"
                          onClick={pauseTimer}
                          disabled={isSaving}
                        >
                          Pause
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="time-tracker-button time-tracker-button-resume"
                          onClick={resumeTimer}
                          disabled={isSaving}
                        >
                          Resume
                        </button>
                      )}

                      <button
                        type="button"
                        className="time-tracker-button time-tracker-button-stop"
                        onClick={stopTimer}
                        disabled={isSaving}
                      >
                        {isSaving
                          ? 'Saving...'
                          : 'Stop'}
                      </button>
                    </div>

                    {timerError && (
                      <p className="time-tracker-error">
                        {timerError}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {activeProject && (
                <div
                  className="project-list tracked-time-project"
                  style={{
                    marginTop: '14px',
                  }}
                >
                  <div className="project-item">
                    <div className="project-marker">
                      <span />
                    </div>

                    <div className="project-info">
                      <strong>
                        {activeProject.name}
                      </strong>
                    </div>

                    <span className="project-status">
                      {activeProject.status || 'active'}
                    </span>
                  </div>
                </div>
              )}

              {timeEntriesError && (
                <p className="time-tracker-error">
                  {timeEntriesError}
                </p>
              )}
            </article>
          </section>
        )
      }

      if (widget.type === 'timeline') {
        const selectedTimelineProject =
          projects.find(
            (project) =>
              String(project._id) ===
              String(timelineProjectId)
          ) || projects[0]

        const timelineEligibleTasks = tasks
          .filter(
            (task) =>
              String(task.projectId) ===
              String(selectedTimelineProject?._id)
          )
          .filter(
            (task) =>
              task.startDate ||
              task.completedDate ||
              task.dueDate
          )

        // The latest of a task's dates, used to rank tasks by how current
        // they are when picking which ones fill the widget.
        function getLatestTimelineTaskDate(task) {
          const dates = [
            task.startDate,
            task.dueDate,
            task.completedDate,
          ]
            .filter(Boolean)
            .map((date) => new Date(date).getTime())

          return Math.max(...dates)
        }

        function sortByLatestTimelineDateDescending(
          a,
          b
        ) {
          return (
            getLatestTimelineTaskDate(b) -
            getLatestTimelineTaskDate(a)
          )
        }

        // In-progress tasks always take priority; the remaining slots (if
        // any) go to the most recent other tasks, so the widget favors
        // current and recent work over whatever happens to be oldest.
        const inProgressTimelineTasks =
          timelineEligibleTasks
            .filter(
              (task) =>
                getTaskCategory(task) === 'in-progress'
            )
            .sort(sortByLatestTimelineDateDescending)
            .slice(0, 7)

        const remainingTimelineSlots =
          7 - inProgressTimelineTasks.length

        const otherTimelineTasks =
          remainingTimelineSlots > 0
            ? timelineEligibleTasks
                .filter(
                  (task) =>
                    getTaskCategory(task) !== 'in-progress'
                )
                .sort(
                  sortByLatestTimelineDateDescending
                )
                .slice(0, remainingTimelineSlots)
            : []

        const timelineTasks = [
          ...inProgressTimelineTasks,
          ...otherTimelineTasks,
        ].sort((a, b) => {
          const dateA = new Date(
            a.startDate ||
              a.completedDate ||
              a.dueDate
          ).getTime()

          const dateB = new Date(
            b.startDate ||
              b.completedDate ||
              b.dueDate
          ).getTime()

          return dateA - dateB
        })

        const today = new Date()
        today.setHours(0, 0, 0, 0)

        const timelineStart = new Date(today)
        timelineStart.setDate(
          timelineStart.getDate() - 7
        )

        const timelineEnd = new Date(today)
        timelineEnd.setDate(
          timelineEnd.getDate() + 21
        )

        const timelineTotalDays =
          Math.max(
            1,
            Math.ceil(
              (
                timelineEnd -
                timelineStart
              ) /
                86400000
            )
          )

        function getTimelinePosition(
          date
        ) {
          const value =
            (
              new Date(date) -
              timelineStart
            ) /
            86400000

          return Math.max(
            0,
            Math.min(
              100,
              (value /
                timelineTotalDays) *
                100
            )
          )
        }

        content = (
          <section className="dashboard-grid">
            <article className="dashboard-panel">
              <div className="panel-header">
                <button
                  type="button"
                  onClick={() =>
                    onViewChange('timeline')
                  }
                >
                  View all
                </button>
              </div>

              <div
                style={{
                  marginTop: '22px',
                  overflow: 'hidden',
                }}
              >
                {taskStatusLoading && (
                  <p>
                    Loading timeline...
                  </p>
                )}

                {!taskStatusLoading && columnsFailed && (
                  <ColumnsLoadError className="time-tracker-error" />
                )}

                {!taskStatusLoading &&
                  !columnsFailed &&
                  timelineTasks.length === 0 && (
                    <p>
                      No dated tasks in this project.
                    </p>
                  )}

                {!taskStatusLoading &&
                  !columnsFailed &&
                  timelineTasks.map((task) => {
                    const startDate =
                      task.startDate ||
                      task.completedDate ||
                      task.dueDate

                    const endDate =
                      task.completedDate ||
                      task.dueDate ||
                      today

                    const startPosition =
                      getTimelinePosition(
                        startDate
                      )

                    const endPosition =
                      getTimelinePosition(
                        endDate
                      )

                    const width =
                      Math.max(
                        2,
                        endPosition -
                          startPosition
                      )

                    // The bar takes the color of the task's column;
                    // the group colors are only a fallback for a task
                    // without one.
                    const taskCategory =
                      getTaskCategory(task)
                    const statusClass =
                      getTaskColumn(task)?.color ||
                      (taskCategory === 'completed'
                        ? 'var(--color-success)'
                        : taskCategory === 'in-progress'
                          ? 'var(--color-accent)'
                          : 'var(--color-status-todo)')

                    return (
                      <div
                        key={task._id}
                        style={{
                          marginBottom: '15px',
                        }}
                      >
                        <div
                          style={{
                            marginBottom: '6px',
                            overflow: 'hidden',
                            color:
                              'var(--color-text)',
                            fontSize: '0.72rem',
                            fontWeight: 500,
                            textOverflow:
                              'ellipsis',
                            whiteSpace:
                              'nowrap',
                          }}
                        >
                          {task.title ||
                            task.name ||
                            'Untitled task'}
                        </div>

                        <div
                          style={{
                            position:
                              'relative',
                            height: '7px',
                            borderRadius:
                              '4px',
                            background:
                              'rgba(var(--color-overlay-rgb), 0.045)',
                          }}
                        >
                          <div
                            style={{
                              position:
                                'absolute',
                              top: 0,
                              left: `${startPosition}%`,
                              width: `${width}%`,
                              height: '100%',
                              minWidth:
                                '4px',
                              borderRadius:
                                '4px',
                              background:
                                statusClass,
                            }}
                          />
                        </div>
                      </div>
                    )
                  })}
              </div>
            </article>
          </section>
        )
      }

      if (widget.type === 'time') {
        const selectedTimeProject =
          projects.find(
            (project) =>
              String(project._id) ===
              String(timeProjectId)
          ) || projects[0]

        const timeTasks = tasks
          .filter(
            (task) =>
              String(task.projectId) ===
              String(selectedTimeProject?._id)
          )
          .slice(0, 3)

        function getTaskTotalMinutes(taskId) {
          const task = tasks.find(
            (item) =>
              String(item._id) ===
              String(taskId)
          )

          const estimatedMinutes =
            Number(task?.estimatedMinutes) || 0

          const trackedMinutes = timeEntries
            .filter((entry) => {
              const entryTaskId =
                typeof entry.taskId === 'object'
                  ? entry.taskId?._id
                  : entry.taskId

              return (
                String(entryTaskId) ===
                String(taskId)
              )
            })
            .reduce(
              (total, entry) =>
                total +
                (Number(entry.duration) || 0),
              0
            )

          return estimatedMinutes + trackedMinutes
        }

        const selectedTimeProjectTotal =
          selectedTimeProject
            ? getProjectTotalMinutes(
                selectedTimeProject._id
              )
            : 0

        content = (
          <section className="dashboard-grid">
            <article className="dashboard-panel projects-panel">
              <div className="panel-header">
                <button
                  type="button"
                  onClick={() =>
                    onViewChange('time')
                  }
                >
                  View all
                </button>
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'flex-end',
                  justifyContent: 'space-between',
                  gap: '20px',
                  marginBottom: '18px',
                }}
              >
                <div>
                  <strong
                    style={{
                      display: 'block',
                      overflow: 'hidden',
                      color: 'var(--color-text)',
                      fontSize: '15px',
                      fontWeight: 600,
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {selectedTimeProject?.name ||
                      'No project selected'}
                  </strong>

                  <p
                    style={{
                      margin: '5px 0 0',
                      color: 'var(--color-muted)',
                      fontSize: '12px',
                      fontWeight: 500,
                    }}
                  >
                    Project total time
                  </p>
                </div>

                <strong
                  style={{
                    flex: '0 0 auto',
                    color: 'var(--color-text)',
                    fontSize: '20px',
                    fontWeight: 600,
                    whiteSpace: 'nowrap',
                  }}
                >
                  {formatProjectTime(
                    selectedTimeProjectTotal
                  )}
                </strong>
              </div>

              <div className="project-list">
                {tasksLoading && (
                  <p>Loading time...</p>
                )}

                {!tasksLoading &&
                  timeTasks.map((task) => (
                    <div
                      className="project-item"
                      key={task._id}
                    >
                      <div className="project-marker">
                        <span />
                      </div>

                      <div className="project-info">
                        <strong>
                          {task.title ||
                            task.name ||
                            'Untitled task'}
                        </strong>
                      </div>

                      <span className="project-time">
                        {formatProjectTime(
                          getTaskTotalMinutes(
                            task._id
                          )
                        )}
                      </span>
                    </div>
                  ))}

                {!tasksLoading &&
                  timeTasks.length === 0 && (
                    <p>
                      No tasks in this project.
                    </p>
                  )}
              </div>
            </article>
          </section>
        )
      }

      if (widget.type === 'recent-projects') {
        content = (
          <section className="dashboard-grid">
            <article className="dashboard-panel projects-panel">
              <div className="panel-header">
                <button
                  type="button"
                  onClick={() =>
                    onViewChange('projects')
                  }
                >
                  View all
                </button>
              </div>

              <div className="project-list">
                {loading && (
                  <p>
                    Loading projects...
                  </p>
                )}

                {error && (
                  <p>
                    {error}
                  </p>
                )}

                {!loading &&
                  !error &&
                  recentProjects.map((project) => (
                    <div
                      className="project-item"
                      key={project._id}
                    >
                      <div className="project-marker">
                        <span />
                      </div>

                      <div className="project-info">
                        <strong>
                          {project.name}
                        </strong>

                        <p>
                          {project.description}
                        </p>
                      </div>

                      <span className="project-time">
                        {formatProjectTime(
                          getProjectTotalMinutes(
                            project._id
                          )
                        )}
                      </span>

                      <span className="project-status">
                        {project.status}
                      </span>
                    </div>
                  ))}

                {!loading &&
                  !error &&
                  projects.length === 0 && (
                    <p>
                      No projects yet.
                    </p>
                  )}
              </div>
            </article>
          </section>
        )
      }

      if (widget.type === 'notes') {
        content = (
          <section className="dashboard-grid">
            <article className="dashboard-panel notes-panel">
              <div className="panel-header">
                <button
                  type="button"
                  onClick={() =>
                    onViewChange('notes')
                  }
                >
                  View all
                </button>
              </div>

              <div
                className="dashboard-notes-list"
                style={{
                  marginTop: '23px',
                }}
              >
                {notesLoading && (
                  <p>Loading notes...</p>
                )}

                {notesError && (
                  <p>{notesError}</p>
                )}

                {!notesLoading &&
                  !notesError &&
                  recentNotes.map((note) => (
                    <div
                      className="dashboard-note-item"
                      key={note._id}
                      style={{
                        minHeight: '82px',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'center',
                        borderTop:
                          '1px solid var(--color-border)',
                      }}
                    >
                      <strong
                        style={{
                          display: 'block',
                          overflow: 'hidden',
                          color: 'var(--color-heading)',
                          fontSize: '13px',
                          fontWeight: 600,
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {note.title}
                      </strong>

                      {note.content && (
                        <p
                          style={{
                            display: '-webkit-box',
                            margin: '5px 0 0',
                            overflow: 'hidden',
                            color: 'var(--color-muted)',
                            fontSize: '12px',
                            lineHeight: 1.5,
                            textOverflow: 'ellipsis',
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: 'vertical',
                          }}
                        >
                          {note.content}
                        </p>
                      )}
                    </div>
                  ))}

                {!notesLoading &&
                  !notesError &&
                  recentNotes.length === 0 && (
                    <p>No notes yet.</p>
                  )}
              </div>
            </article>
          </section>
        )
      }

      if (widget.type === 'ai-assistant') {
        content = (
          <section className="dashboard-grid">
            <article className="dashboard-panel ai-panel">
              <div className="panel-header">
                <button
                  type="button"
                  onClick={() =>
                    onViewChange('ai-assistant')
                  }
                >
                  Open
                </button>
              </div>

              {!aiChatOpen ? (
                <div className="ai-preview">
                  <div className="ai-entity">
                    <div className="ai-entity-line ai-entity-line-one" />
                    <div className="ai-entity-line ai-entity-line-two" />

                    <div className="ai-entity-core">
                      K
                    </div>
                  </div>

                  <p className="ai-message">
                    What are you working on today?
                  </p>

                  <button
                    type="button"
                    className="ai-action"
                    onClick={openAiChat}
                  >
                    Ask AI
                  </button>
                </div>
              ) : (
                <div className="ai-chat">
                  <div className="ai-chat-header">
                    <span>Kreniter</span>

                    <button
                      type="button"
                      className="ai-chat-close"
                      onClick={closeAiChat}
                      aria-label="Close AI chat"
                    >
                      ×
                    </button>
                  </div>

                  <div
                    ref={aiMessagesRef}
                    className="ai-chat-messages"
                  >
                    {aiMessages.length === 0 && (
                      <p className="ai-chat-empty">
                        What can I help you with?
                      </p>
                    )}

                    {aiMessages.map((message) => (
                      <Fragment key={message._id}>
                      <div
                        className={`ai-chat-message ai-chat-message-${message.role}`}
                      >
                        {message.role === 'assistant' ? (
                          <AssistantMarkdown>
                            {message.content}
                          </AssistantMarkdown>
                        ) : (
                          message.content
                        )}
                      </div>

                      {aiPendingActions
                        .filter(
                          (action) =>
                            String(action.messageId) ===
                            String(message._id)
                        )
                        .map((action) => (
                          <ActionConfirmCard
                            key={action._id}
                            action={action}
                            onUpdate={handleAiActionUpdate}
                          />
                        ))}
                      </Fragment>
                    ))}

                    {aiSending && (
                      <div className="ai-chat-message ai-chat-message-assistant">
                        <span className="ai-chat-typing">
                          <span />
                          <span />
                          <span />
                        </span>
                      </div>
                    )}

                  </div>

                  <form
                    className="ai-chat-form"
                    onSubmit={handleAiChatSubmit}
                  >
                    <input
                      ref={aiInputRef}
                      type="text"
                      value={aiInput}
                      onChange={(event) =>
                        setAiInput(event.target.value)
                      }
                      placeholder="Ask something..."
                      aria-label="Message Kreniter"
                      disabled={aiSending}
                    />

                    <button
                      type="submit"
                      disabled={
                        !aiInput.trim() || aiSending
                      }
                      aria-label="Send message"
                    >
                      →
                    </button>
                  </form>
                </div>
              )}
            </article>
          </section>
        )
      }

      if (widget.type === 'calendar') {
        content = (
          <CalendarWidget
            onViewAll={() => onViewChange('calendar')}
          />
        )
      }

      return {
        id: definition.type,
        title: definition.title,
        kicker: definition.kicker,
        width: definition.width,
        content,
      }
    })
    .filter(Boolean)

  return (
    <main className="main-content">
      <section className="dashboard-intro">
        <div>
          <span className="dashboard-kicker">
            WORKSPACE
          </span>

          <h1>
            Dashboard
          </h1>

          <p>
            Your workspace at a glance.
          </p>
        </div>

        <div className="dashboard-status">
          <span className="status-indicator" />
          System ready
        </div>
      </section>

      {/* Layout changes wait for the saved layout, so a change is not
          mixed with the load or an incomplete layout saved */}
      <DashboardGrid
        widgets={dashboardWidgets}
        onRemoveWidget={removeWidget}
        onMoveWidget={moveWidget}
        disabled={!layoutLoaded}
      />

      <WidgetLibrary
        availableWidgets={availableWidgets}
        onAddWidget={addWidget}
        disabled={!layoutLoaded}
      />

      <section className="dashboard-bottom">
        <div className="dashboard-bottom-label">
          <span />
          KRENITER MIND
        </div>

        <p>
          One workspace for projects, tasks, ideas and intelligence.
        </p>
      </section>
    </main>
  )
}

export default MainContent