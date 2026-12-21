import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react'
import {
  createCalendarEvent,
  updateCalendarEvent,
  deleteCalendarEvent,
} from '../../api/calendarEvents'
import { getCalendarItems } from '../../api/calendar'
import { getProjects } from '../../api/projects'
import {
  getCalendarView,
  saveCalendarView,
} from '../../api/calendarView'
import HoverTooltip from '../Tooltip/HoverTooltip'
import { getTooltipPosition } from '../Tooltip/tooltipPosition'
import {
  addDays,
  addMonths,
  formatFullDate,
  formatMonthYear,
  getISOWeek,
  getMonthGrid,
  startOfWeek,
  toDateOnly,
} from './calendarDates'
import {
  EventTooltipContent,
  TaskTooltipContent,
} from './CalendarTooltipContent'
import { findProjectName } from './calendarItems'
import MonthView from './MonthView'
import WeekView from './WeekView'
import DayView from './DayView'
import EventFormDialog from './EventFormDialog'
import MonthYearPicker from './MonthYearPicker'
import './Calendar.css'

const VIEWS = ['month', 'week', 'day']

// Shared calendar logic and views (Day/Week/Month), used by both the
// Calendar page and the dashboard's Calendar widget so the behavior
// never has to be duplicated.
const CalendarView = forwardRef(function CalendarView(
  {
    maxEventsPerDay,
    compact,
    showAddButton = true,
  },
  ref
) {
  // The chosen view is saved in the user's settings. Items are loaded only
  // once it is known, so the month is not fetched first for nothing.
  const [view, setView] = useState('month')
  const [viewLoaded, setViewLoaded] = useState(false)
  const [anchorDate, setAnchorDate] = useState(() =>
    toDateOnly(new Date())
  )
  const [events, setEvents] = useState([])
  const [taskMarkers, setTaskMarkers] = useState([])
  const [projects, setProjects] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [formDialog, setFormDialog] = useState(null)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [eventToDelete, setEventToDelete] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [tooltip, setTooltip] = useState(null)

  const today = useMemo(() => toDateOnly(new Date()), [])

  const range = useMemo(() => {
    if (view === 'day') {
      return { from: anchorDate, to: anchorDate }
    }

    if (view === 'week') {
      const from = startOfWeek(anchorDate)
      return { from, to: addDays(from, 6) }
    }

    const grid = getMonthGrid(
      anchorDate.getFullYear(),
      anchorDate.getMonth()
    )

    return {
      from: grid[0][0],
      to: grid[grid.length - 1][6],
    }
  }, [view, anchorDate])

  // See the loads below: only the latest read of the calendar items is
  // shown, and only for the range on screen
  const rangeRef = useRef(range)
  const itemsRequestRef = useRef(0)

  useEffect(() => {
    let cancelled = false

    async function loadSavedView() {
      try {
        const data = await getCalendarView()

        if (!cancelled && VIEWS.includes(data?.view)) {
          setView(data.view)
        }
      } catch (err) {
        console.error('Failed to load the calendar view:', err)
      } finally {
        if (!cancelled) {
          setViewLoaded(true)
        }
      }
    }

    loadSavedView()

    return () => {
      cancelled = true
    }
  }, [])

  // The range on screen, kept before the load below runs
  useEffect(() => {
    rangeRef.current = range
  }, [range])

  useEffect(() => {
    if (!viewLoaded) {
      return
    }

    let cancelled = false
    const request = ++itemsRequestRef.current

    async function loadCalendarItems() {
      try {
        setLoading(true)
        setError('')

        const data = await getCalendarItems(
          range.from,
          range.to
        )

        // A refresh that started later has newer items
        if (!cancelled && itemsRequestRef.current === request) {
          setEvents(data.events)
          setTaskMarkers(data.taskDates)
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message)
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    loadCalendarItems()

    return () => {
      cancelled = true
    }
  }, [range, viewLoaded])

  useEffect(() => {
    async function loadProjects() {
      try {
        const projectsData = await getProjects()

        setProjects(projectsData)
      } catch (err) {
        setError(err.message)
      }
    }

    loadProjects()
  }, [])

  // Closes an open tooltip on Escape, matching every other dialog/popover
  // in the app.
  useEffect(() => {
    if (!tooltip) {
      return
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setTooltip(null)
      }
    }

    window.addEventListener('keydown', handleKeyDown)

    return () => {
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [tooltip])

  // Only the latest read is shown, and only while its range is still the
  // one on screen: the user may have moved to another day, week or month
  async function refreshCalendarItems() {
    const request = ++itemsRequestRef.current
    const requestRange = range

    const refreshed = await getCalendarItems(
      requestRange.from,
      requestRange.to
    )

    if (
      itemsRequestRef.current !== request ||
      rangeRef.current !== requestRange
    ) {
      return
    }

    setEvents(refreshed.events)
    setTaskMarkers(refreshed.taskDates)
  }

  // Keeps this view in sync when a calendar event is created, updated or
  // deleted elsewhere -- in particular when the AI Assistant confirms one
  // of its calendar actions while the Calendar page is open.
  useEffect(() => {
    function handleCalendarEventsChanged() {
      refreshCalendarItems()
    }

    window.addEventListener(
      'calendar-events-changed',
      handleCalendarEventsChanged
    )

    return () => {
      window.removeEventListener(
        'calendar-events-changed',
        handleCalendarEventsChanged
      )
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range])

  function changeView(nextView) {
    if (!viewLoaded) {
      return
    }

    setView(nextView)

    saveCalendarView(nextView).catch((err) => {
      console.error('Failed to save the calendar view:', err)
    })
  }

  function goToToday() {
    setAnchorDate(today)
  }

  function goToPrevious() {
    setAnchorDate((current) => {
      if (view === 'day') {
        return addDays(current, -1)
      }

      if (view === 'week') {
        return addDays(current, -7)
      }

      return addMonths(current, -1)
    })
  }

  function goToNext() {
    setAnchorDate((current) => {
      if (view === 'day') {
        return addDays(current, 1)
      }

      if (view === 'week') {
        return addDays(current, 7)
      }

      return addMonths(current, 1)
    })
  }

  function openCreateDialog(date) {
    setFormError('')
    setFormDialog({ mode: 'create', date: date || anchorDate })
  }

  useImperativeHandle(ref, () => ({
    openCreateDialog: () => openCreateDialog(anchorDate),
  }))

  function openEditDialog(event) {
    setFormError('')
    setFormDialog({ mode: 'edit', event })
  }

  async function handleSaveEvent(data) {
    try {
      setSaving(true)
      setFormError('')

      if (formDialog.mode === 'edit') {
        await updateCalendarEvent(
          formDialog.event._id,
          data
        )
      } else {
        await createCalendarEvent(data)
      }

      await refreshCalendarItems()
      setFormDialog(null)
    } catch (err) {
      setFormError(err.message)
    } finally {
      setSaving(false)
    }
  }

  function handleRequestDelete(event) {
    setFormDialog(null)
    setEventToDelete(event)
  }

  async function confirmDeleteEvent() {
    if (!eventToDelete) {
      return
    }

    try {
      setDeleting(true)

      await deleteCalendarEvent(eventToDelete._id)

      await refreshCalendarItems()
      setEventToDelete(null)
    } catch (err) {
      setError(err.message)
    } finally {
      setDeleting(false)
    }
  }

  function showEventTooltip(calendarEvent, domEvent) {
    const rect =
      domEvent.currentTarget.getBoundingClientRect()

    const { left, top, placement } =
      getTooltipPosition(rect)

    setTooltip({
      left,
      top,
      placement,
      content: (
        <EventTooltipContent
          event={calendarEvent}
          projectName={findProjectName(
            projects,
            calendarEvent.projectId
          )}
        />
      ),
    })
  }

  function showTaskTooltip(task, kind, domEvent) {
    const rect =
      domEvent.currentTarget.getBoundingClientRect()

    const { left, top, placement } =
      getTooltipPosition(rect)

    setTooltip({
      left,
      top,
      placement,
      content: (
        <TaskTooltipContent
          task={task}
          kind={kind}
          projectName={findProjectName(
            projects,
            task.projectId
          )}
        />
      ),
    })
  }

  function hideTooltip() {
    setTooltip(null)
  }

  function applyMonthYear(year, month) {
    setAnchorDate(toDateOnly(new Date(year, month, 1)))
    setPickerOpen(false)
  }

  const periodLabel = useMemo(() => {
    if (view === 'day') {
      return formatFullDate(anchorDate)
    }

    if (view === 'week') {
      const { week, year } = getISOWeek(anchorDate)
      return `Week ${week}, ${year}`
    }

    return formatMonthYear(anchorDate)
  }, [view, anchorDate])

  const sharedViewProps = {
    anchorDate,
    today,
    events,
    taskMarkers,
    projects,
    maxEventsPerDay,
    onSelectEvent: openEditDialog,
    onAddEvent: openCreateDialog,
    onShowEventTooltip: showEventTooltip,
    onShowTaskTooltip: showTaskTooltip,
    onHideTooltip: hideTooltip,
  }

  return (
    <div
      className={`calendar-view ${
        compact ? 'is-compact' : ''
      }`}
    >
      <div className="calendar-toolbar">
        <div className="calendar-view-switcher" role="group" aria-label="Calendar view">
          {VIEWS.map((viewOption) => (
            <button
              key={viewOption}
              type="button"
              className="calendar-view-switcher-button"
              aria-pressed={view === viewOption}
              onClick={() => changeView(viewOption)}
              // Until the saved view is read, which would replace the choice
              disabled={!viewLoaded}
            >
              {viewOption.charAt(0).toUpperCase() +
                viewOption.slice(1)}
            </button>
          ))}
        </div>

        <div className="calendar-nav">
          <button
            type="button"
            className="calendar-nav-button"
            onClick={goToPrevious}
            aria-label="Previous"
          >
            ‹
          </button>

          <button
            type="button"
            className="calendar-nav-today"
            onClick={goToToday}
          >
            Today
          </button>

          <button
            type="button"
            className="calendar-nav-button"
            onClick={goToNext}
            aria-label="Next"
          >
            ›
          </button>
        </div>

        <div className="calendar-period">
          <button
            type="button"
            className="calendar-period-label"
            onClick={() =>
              setPickerOpen((current) => !current)
            }
            aria-expanded={pickerOpen}
          >
            <span aria-live="polite">{periodLabel}</span>
          </button>

          {pickerOpen && (
            <MonthYearPicker
              year={anchorDate.getFullYear()}
              month={anchorDate.getMonth()}
              onSelect={applyMonthYear}
              onClose={() => setPickerOpen(false)}
            />
          )}
        </div>

        {showAddButton && (
          <button
            type="button"
            className="calendar-add-button"
            onClick={() => openCreateDialog(anchorDate)}
          >
            + Add event
          </button>
        )}
      </div>

      {error && (
        <p className="calendar-error">{error}</p>
      )}

      <div className="calendar-body">
        {view === 'month' && (
          <MonthView {...sharedViewProps} />
        )}

        {view === 'week' && (
          <WeekView {...sharedViewProps} />
        )}

        {view === 'day' && (
          <DayView {...sharedViewProps} />
        )}
      </div>

      {loading && (
        <p className="calendar-loading">
          Loading calendar...
        </p>
      )}

      {formDialog && (
        <EventFormDialog
          event={
            formDialog.mode === 'edit'
              ? formDialog.event
              : null
          }
          defaultDate={
            formDialog.mode === 'create'
              ? formDialog.date
              : anchorDate
          }
          projects={projects}
          saving={saving}
          serverError={formError}
          onSave={handleSaveEvent}
          onDelete={handleRequestDelete}
          onClose={() => setFormDialog(null)}
        />
      )}

      {eventToDelete && (
        <div
          className="delete-dialog-overlay"
          onClick={() => {
            if (!deleting) {
              setEventToDelete(null)
            }
          }}
        >
          <div
            className="delete-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="calendar-delete-dialog-title"
            onClick={(clickEvent) =>
              clickEvent.stopPropagation()
            }
          >
            <span className="delete-dialog-kicker">
              CONFIRM ACTION
            </span>

            <h3 id="calendar-delete-dialog-title">
              Delete event?
            </h3>

            <p>
              Are you sure you want to delete{' '}
              <strong>{eventToDelete.title}</strong>?
              This action cannot be undone.
            </p>

            <div className="delete-dialog-actions">
              <button
                type="button"
                onClick={() => setEventToDelete(null)}
                disabled={deleting}
              >
                Cancel
              </button>

              <button
                className="delete-dialog-confirm"
                type="button"
                onClick={confirmDeleteEvent}
                disabled={deleting}
              >
                {deleting ? 'Deleting...' : 'Delete event'}
              </button>
            </div>
          </div>
        </div>
      )}

      {tooltip && (
        <HoverTooltip
          left={tooltip.left}
          top={tooltip.top}
          placement={tooltip.placement}
          containerClassName="calendar-tooltip-container"
        >
          {tooltip.content}
        </HoverTooltip>
      )}
    </div>
  )
})

export default CalendarView
