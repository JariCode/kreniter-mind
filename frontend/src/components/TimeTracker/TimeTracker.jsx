import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import {
  deleteActiveTimer,
  getActiveTimer,
  pauseActiveTimerAction,
  resumeActiveTimerAction,
  startActiveTimerAction,
  stopActiveTimerAction,
} from '../../api/activeTimer'
import { TimeTrackerContext } from './timeTrackerContext'

function getElapsedMs(timer, currentTime) {
  if (!timer) {
    return 0
  }

  if (timer.status === 'paused') {
    return timer.elapsedMs
  }

  if (!timer.segmentStartedAt) {
    return timer.elapsedMs
  }

  return (
    timer.elapsedMs +
    (currentTime - timer.segmentStartedAt)
  )
}

// A conflict response (409, or 404 meaning "no timer at all") carries the
// server's current state in `activeTimer` when it was caused by another
// tab/action changing the timer first. In that case the view should just
// reconcile to that state instead of showing an error.
function isReconcilableConflict(err) {
  return (
    (err.status === 409 || err.status === 404) &&
    err.data &&
    'activeTimer' in err.data
  )
}

// The server rejects a start/pause/resume/stop request when the client's
// "now" is too far from its own clock to be credible. That's almost always
// a wrong device clock, so it gets a message pointing at the actual cause
// instead of the generic "Invalid now" from the API.
const INVALID_NOW_MESSAGE =
  'Your device clock seems to be wrong. Check your date and time settings.'

function isInvalidNowError(err) {
  return err.status === 400 && err.data?.error === 'Invalid now'
}

function describeTimerError(err, fallback) {
  return isInvalidNowError(err) ? INVALID_NOW_MESSAGE : err.message || fallback
}

function normalizeActiveTimer(timer) {
  if (!timer) {
    return null
  }

  return {
    ...timer,
    startedAt: timer.startedAt,
    segmentStartedAt: timer.segmentStartedAt
      ? new Date(timer.segmentStartedAt).getTime()
      : null,
    elapsedMs: Number(timer.elapsedMs) || 0,
  }
}

export function TimeTrackerProvider({ children }) {
  const [timer, setTimer] = useState(null)
  const [now, setNow] = useState(Date.now())
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState('')
  const [timeEntriesVersion, setTimeEntriesVersion] =
    useState(0)
  const broadcastChannelRef = useRef(null)
  // The timer as last shown, for pause and resume, which send their request
  // outside the state updater
  const timerRef = useRef(timer)

  useEffect(() => {
    timerRef.current = timer
  }, [timer])
  // Grows at the start of every read and every timer change. A read only
  // shows its result when nothing newer has started meanwhile, so a stale
  // read cannot undo a newer read or the user's change.
  const changeCountRef = useRef(0)
  // Timer changes go to the server one at a time, in the order the user
  // made them, and only the latest change's answer is shown: a pause right
  // after a start can neither reach the server first nor be undone by the
  // start's later answer.
  const actionQueueRef = useRef(Promise.resolve())
  const actionCountRef = useRef(0)

  function queueTimerAction(request) {
    const result = actionQueueRef.current.then(request)

    actionQueueRef.current = result.catch(() => {})

    return result
  }

  // Haetaan aktiivinen timer tietokannasta sovelluksen käynnistyessä.
  useEffect(() => {
    let cancelled = false
    const readCount = ++changeCountRef.current

    async function loadActiveTimer() {
      try {
        const savedTimer = await getActiveTimer()

        if (cancelled || changeCountRef.current !== readCount) {
          return
        }

        const normalizedTimer =
          normalizeActiveTimer(savedTimer)

        setTimer(normalizedTimer)

        if (normalizedTimer) {
          setNow(Date.now())
        }
      } catch (err) {
        if (cancelled || changeCountRef.current !== readCount) {
          return
        }

        console.error(
          'Failed to load active timer:',
          err
        )

        setError(
          err.message ||
            'Failed to load active timer.'
        )
      }
    }

    loadActiveTimer()

    return () => {
      cancelled = true
    }
  }, [])

  const timerStatus = timer?.status

  // Päivitetään käynnissä oleva timer kerran sekunnissa.
  useEffect(() => {
    if (timerStatus !== 'running') {
      return
    }

    const interval = window.setInterval(() => {
      setNow(Date.now())
    }, 1000)

    return () => {
      window.clearInterval(interval)
    }
  }, [timerStatus])

  const elapsedMs = getElapsedMs(timer, now)

  const elapsedSeconds = Math.floor(
    elapsedMs / 1000
  )

  const elapsedMinutes = elapsedMs / 60000

  const startTimer = useCallback(
    ({
      projectId = null,
      taskId = null,
      description = '',
    } = {}) => {
      if (timer) {
        return false
      }

      changeCountRef.current += 1
      const action = ++actionCountRef.current

      const currentTime = Date.now()

      const newTimer = {
        projectId: projectId || null,
        taskId: taskId || null,
        description: description || '',
        startedAt:
          new Date(currentTime).toISOString(),
        segmentStartedAt: currentTime,
        elapsedMs: 0,
        status: 'running',
      }

      setError('')
      setTimer(newTimer)
      setNow(currentTime)

      // Tallennetaan aktiivinen timer tietokantaan.
      queueTimerAction(() =>
        startActiveTimerAction({
          taskId,
          projectId,
          description,
          now: currentTime,
        })
      )
        .then((savedTimer) => {
          if (actionCountRef.current !== action) {
            return
          }

          setTimer(normalizeActiveTimer(savedTimer))
          broadcastTimerChanged()
        })
        .catch((err) => {
          if (actionCountRef.current !== action) {
            return
          }

          if (isReconcilableConflict(err)) {
            setTimer(
              normalizeActiveTimer(
                err.data.activeTimer
              )
            )

            return
          }

          console.error(
            'Failed to save active timer:',
            err
          )

          setTimer(null)

          setError(
            describeTimerError(
              err,
              'Failed to save active timer.'
            )
          )
        })

      return true
    },
    [timer]
  )

  // The request is sent here, once per click, and not from inside a state
  // updater: React may run an updater more than once (StrictMode does in
  // development), which would send the request twice.
  const pauseTimer = useCallback(() => {
    changeCountRef.current += 1

    const currentTimer = timerRef.current

    if (
      currentTimer &&
      currentTimer.status === 'running'
    ) {
      const currentTime = Date.now()
      const previousTimer = currentTimer

      const updatedTimer = {
        ...currentTimer,
        elapsedMs: getElapsedMs(
          currentTimer,
          currentTime
        ),
        segmentStartedAt: null,
        status: 'paused',
      }

      // At once, so a second click before the render sees the change
      timerRef.current = updatedTimer
      setTimer(updatedTimer)

      const action = ++actionCountRef.current

      queueTimerAction(() => pauseActiveTimerAction(currentTime))
        .then((savedTimer) => {
          if (actionCountRef.current !== action) {
            return
          }

          setTimer(normalizeActiveTimer(savedTimer))
          broadcastTimerChanged()
        })
        .catch((err) => {
          if (actionCountRef.current !== action) {
            return
          }

          if (isReconcilableConflict(err)) {
            setTimer(
              normalizeActiveTimer(
                err.data.activeTimer
              )
            )

            return
          }

          console.error(
            'Failed to pause active timer:',
            err
          )

          setTimer(previousTimer)

          setError(
            describeTimerError(
              err,
              'Failed to pause active timer.'
            )
          )
        })
    }

    setNow(Date.now())
  }, [])

  const resumeTimer = useCallback(() => {
    changeCountRef.current += 1

    const currentTimer = timerRef.current

    if (
      currentTimer &&
      currentTimer.status === 'paused'
    ) {
      const currentTime = Date.now()
      const previousTimer = currentTimer

      const updatedTimer = {
        ...currentTimer,
        segmentStartedAt: currentTime,
        status: 'running',
      }

      // At once, so a second click before the render sees the change
      timerRef.current = updatedTimer
      setTimer(updatedTimer)

      const action = ++actionCountRef.current

      queueTimerAction(() => resumeActiveTimerAction(currentTime))
        .then((savedTimer) => {
          if (actionCountRef.current !== action) {
            return
          }

          setTimer(normalizeActiveTimer(savedTimer))
          broadcastTimerChanged()
        })
        .catch((err) => {
          if (actionCountRef.current !== action) {
            return
          }

          if (isReconcilableConflict(err)) {
            setTimer(
              normalizeActiveTimer(
                err.data.activeTimer
              )
            )

            return
          }

          console.error(
            'Failed to resume active timer:',
            err
          )

          setTimer(previousTimer)

          setError(
            describeTimerError(
              err,
              'Failed to resume active timer.'
            )
          )
        })
    }

    setNow(Date.now())
  }, [])

  // Re-syncs from the server without pushing a local change to it, for
  // when the timer was changed elsewhere (e.g. a confirmed AI Assistant
  // timer action) and the dashboard/Tasks page just need to catch up.
  const refreshActiveTimer = useCallback(async () => {
    const readCount = ++changeCountRef.current

    try {
      const savedTimer = await getActiveTimer()

      if (changeCountRef.current !== readCount) {
        return
      }

      const normalizedTimer =
        normalizeActiveTimer(savedTimer)

      setTimer(normalizedTimer)

      if (normalizedTimer) {
        setNow(Date.now())
      }
    } catch (err) {
      console.error(
        'Failed to refresh active timer:',
        err
      )

      if (changeCountRef.current !== readCount) {
        return
      }

      setError(
        err.message ||
          'Failed to refresh active timer.'
      )
    }
  }, [])

  // Catches up with the server when the tab was in the background and is
  // now visible/focused again, in case the timer changed while it wasn't.
  useEffect(() => {
    function handleVisibilityChange() {
      if (document.visibilityState === 'visible') {
        refreshActiveTimer()
      }
    }

    function handleFocus() {
      refreshActiveTimer()
    }

    document.addEventListener(
      'visibilitychange',
      handleVisibilityChange
    )
    window.addEventListener('focus', handleFocus)

    return () => {
      document.removeEventListener(
        'visibilitychange',
        handleVisibilityChange
      )
      window.removeEventListener('focus', handleFocus)
    }
  }, [refreshActiveTimer])

  // Instantly syncs tabs of the same browser: whenever one tab changes the
  // timer, it posts on this channel, and every other tab re-fetches.
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') {
      return
    }

    const channel = new BroadcastChannel(
      'active-timer-sync'
    )

    broadcastChannelRef.current = channel

    channel.onmessage = () => {
      refreshActiveTimer()
    }

    return () => {
      channel.close()
      broadcastChannelRef.current = null
    }
  }, [refreshActiveTimer])

  function broadcastTimerChanged() {
    broadcastChannelRef.current?.postMessage('changed')
  }

  const cancelTimer = useCallback(async () => {
    if (!timer) {
      return
    }

    changeCountRef.current += 1
    actionCountRef.current += 1

    try {
      setError('')

      await queueTimerAction(() => deleteActiveTimer())

      setTimer(null)
      broadcastTimerChanged()
    } catch (err) {
      if (isReconcilableConflict(err)) {
        setTimer(
          normalizeActiveTimer(err.data.activeTimer)
        )

        return
      }

      console.error(
        'Failed to cancel active timer:',
        err
      )

      setError(
        err.message ||
          'Failed to cancel active timer.'
      )

      throw err
    }
  }, [timer])

  const stopTimer = useCallback(async () => {
    if (!timer || isSaving) {
      return null
    }

    changeCountRef.current += 1
    actionCountRef.current += 1

    // The moment of the click, even if an earlier change is still on its way
    const stoppedAt = Date.now()

    setIsSaving(true)
    setError('')

    try {
      const {
        timeEntry: savedEntry,
        activeTimer: savedTimer,
      } = await queueTimerAction(() => stopActiveTimerAction(stoppedAt))

      setTimer(normalizeActiveTimer(savedTimer))
      broadcastTimerChanged()

      // Ilmoitetaan muille komponenteille,
      // että palvelimella oleva tracked time muuttui.
      setTimeEntriesVersion(
        (version) => version + 1
      )

      return savedEntry
    } catch (err) {
      if (isReconcilableConflict(err)) {
        setTimer(
          normalizeActiveTimer(err.data.activeTimer)
        )

        // Another tab already stopped it and saved the entry, so this
        // tab's own tracked-time views need to catch up too.
        setTimeEntriesVersion(
          (version) => version + 1
        )

        return null
      }

      console.error(
        'Failed to save time entry:',
        err
      )

      setError(
        describeTimerError(
          err,
          'Failed to save time entry.'
        )
      )

      return null
    } finally {
      setIsSaving(false)
    }
  }, [timer, isSaving])

  const value = useMemo(
    () => ({
      activeTimer: timer,
      elapsedMs,
      elapsedSeconds,
      elapsedMinutes,
      isSaving,
      error,
      timeEntriesVersion,
      startTimer,
      pauseTimer,
      resumeTimer,
      stopTimer,
      cancelTimer,
      refreshActiveTimer,
    }),
    [
      timer,
      elapsedMs,
      elapsedSeconds,
      elapsedMinutes,
      isSaving,
      error,
      timeEntriesVersion,
      startTimer,
      pauseTimer,
      resumeTimer,
      stopTimer,
      cancelTimer,
      refreshActiveTimer,
    ]
  )

  return (
    <TimeTrackerContext.Provider value={value}>
      {children}
    </TimeTrackerContext.Provider>
  )
}