const ActiveTimer = require('../models/ActiveTimer')
const CalendarEvent = require('../models/CalendarEvent')
const NotificationRecord = require('../models/NotificationRecord')
const Task = require('../models/Task')
const { withTaskCategories } = require('./boardColumns')
const { toHelsinkiDayKey } = require('./calendarItems')

// Which notifications are due for a user right now, and creating them. Uses
// the server's clock, never the browser's. Times are read in Europe/
// Helsinki, the timezone the whole app is built for (see calendarItems.js).

const HELSINKI_TIME_ZONE = 'Europe/Helsinki'
const ONE_DAY_MS = 86400000
const ONE_MINUTE_MS = 60000
const ONE_HOUR_MS = 3600000

// Task due reminders are given from this hour on (Helsinki time), so a
// reminder for today does not arrive in the middle of the night
const TASK_DUE_FROM_HOUR = 9

const MAX_TITLE_LENGTH = 200
const MAX_BODY_LENGTH = 300

function clip(text, maxLength) {
  const value = String(text || '')

  return value.length > maxLength
    ? `${value.slice(0, maxLength - 1)}…`
    : value
}

// The Helsinki wall clock fields of an instant
function helsinkiParts(date) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: HELSINKI_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date)

  const byType = {}

  for (const part of parts) {
    byType[part.type] = Number(part.value)
  }

  // Some ICU versions render midnight as "24" with hour12: false
  if (byType.hour === 24) {
    byType.hour = 0
  }

  return byType
}

// How far Helsinki's clock is ahead of UTC at the given instant, in ms
function helsinkiOffsetMs(date) {
  const parts = helsinkiParts(date)
  const asUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second
  )

  return asUtc - Math.floor(date.getTime() / 1000) * 1000
}

// The instant of a Helsinki wall clock time ("YYYY-MM-DD", "HH:MM").
// Checked twice, so a time next to a daylight saving change comes out right.
function helsinkiTimeToDate(dayKey, time) {
  const [year, month, day] = dayKey.split('-').map(Number)
  const [hour, minute] = time.split(':').map(Number)
  const wallClockAsUtc = Date.UTC(year, month - 1, day, hour, minute)

  let instant = wallClockAsUtc - helsinkiOffsetMs(new Date(wallClockAsUtc))
  instant = wallClockAsUtc - helsinkiOffsetMs(new Date(instant))

  return new Date(instant)
}

// "YYYY-MM-DD" of the day after the given one
function nextDayKey(dayKey) {
  const [year, month, day] = dayKey.split('-').map(Number)

  return new Date(Date.UTC(year, month - 1, day + 1))
    .toISOString()
    .slice(0, 10)
}

// UTC midnight of a "YYYY-MM-DD", the way every date-only field is stored
function dayKeyToStoredDate(dayKey) {
  return new Date(`${dayKey}T00:00:00.000Z`)
}

// Tasks due today (or, with 'dayBefore', also tomorrow) that are not
// completed. Each due date is notified once: with 'dayBefore' a task that
// was already notified yesterday is not notified again today, and one that
// was missed yesterday is still notified today.
async function findTaskDueCandidates(userId, settings, now) {
  const todayKey = toHelsinkiDayKey(now)

  if (helsinkiParts(now).hour < TASK_DUE_FROM_HOUR) {
    return []
  }

  const tomorrowKey = nextDayKey(todayKey)
  const dayKeys =
    settings.timing === 'dayBefore' ? [todayKey, tomorrowKey] : [todayKey]

  const tasks = await Task.find({
    userId,
    dueDate: {
      $gte: new Date(dayKeyToStoredDate(todayKey).getTime() - ONE_DAY_MS),
      $lte: new Date(
        dayKeyToStoredDate(dayKeys[dayKeys.length - 1]).getTime() + ONE_DAY_MS
      ),
    },
  }).lean()

  const tasksWithCategories = await withTaskCategories(userId, tasks)

  return tasksWithCategories
    .filter((task) => task.category !== 'completed')
    .map((task) => ({ task, dueKey: toHelsinkiDayKey(task.dueDate) }))
    .filter(({ dueKey }) => dayKeys.includes(dueKey))
    .map(({ task, dueKey }) => ({
      type: 'taskDue',
      key: `taskDue:${task._id}:${dueKey}`,
      refId: task._id,
      title: clip(task.title, MAX_TITLE_LENGTH),
      body: dueKey === todayKey ? 'Task due today' : 'Task due tomorrow',
      dueAt: dayKeyToStoredDate(dueKey),
    }))
}

// "45 min", "2 h 5 min", "1 day 3 h", "7 days": how long until the start,
// rounded up to a minute and shown with at most two units
function formatTimeLeft(untilStartMs) {
  const totalMinutes = Math.ceil(untilStartMs / ONE_MINUTE_MS)
  const days = Math.floor(totalMinutes / 1440)
  const hours = Math.floor((totalMinutes % 1440) / 60)
  const minutes = totalMinutes % 60

  if (days > 0) {
    const dayText = days === 1 ? '1 day' : `${days} days`

    return hours > 0 ? `${dayText} ${hours} h` : dayText
  }

  if (hours > 0) {
    return minutes > 0 ? `${hours} h ${minutes} min` : `${hours} h`
  }

  return `${minutes} min`
}

// "today", "tomorrow" or e.g. "Tue 22 Dec": the event's day as seen today
function formatEventDay(dayKey, todayKey) {
  if (dayKey === todayKey) {
    return null
  }

  if (dayKey === nextDayKey(todayKey)) {
    return 'tomorrow'
  }

  return `on ${new Intl.DateTimeFormat('en-GB', {
    timeZone: 'UTC',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(dayKeyToStoredDate(dayKey))}`
}

// Calendar events with a start time that start within the chosen lead time
// (5 minutes to 1 week). The check is "the reminder time has passed and the
// event has not started", not "the reminder time is now": a reminder missed
// while the app was closed is still given when the app is opened, as long
// as the event has not started. Once it has started, it is not notified.
async function findEventStartCandidates(userId, settings, now) {
  const leadMs = settings.leadMinutes * ONE_MINUTE_MS
  const todayKey = toHelsinkiDayKey(now)
  const lastStart = new Date(now.getTime() + leadMs)

  // Stored dates are UTC midnights of Helsinki days; a day of margin on
  // each side, and the exact times are checked below
  const events = await CalendarEvent.find({
    userId,
    allDay: false,
    startTime: { $ne: null },
    date: {
      $gte: new Date(dayKeyToStoredDate(todayKey).getTime() - ONE_DAY_MS),
      $lte: new Date(
        dayKeyToStoredDate(toHelsinkiDayKey(lastStart)).getTime() + ONE_DAY_MS
      ),
    },
  }).lean()

  const candidates = []

  for (const event of events) {
    const dayKey = toHelsinkiDayKey(event.date)
    const startsAt = helsinkiTimeToDate(dayKey, event.startTime)
    const untilStart = startsAt.getTime() - now.getTime()

    if (untilStart <= 0 || untilStart > leadMs) {
      continue
    }

    const day = formatEventDay(dayKey, todayKey)
    const when = day
      ? `Starts ${day} at ${event.startTime}`
      : `Starts at ${event.startTime}`

    candidates.push({
      type: 'eventStart',
      key: `eventStart:${event._id}:${dayKey}T${event.startTime}`,
      refId: event._id,
      title: clip(event.title, MAX_TITLE_LENGTH),
      body: `${when} (in ${formatTimeLeft(untilStart)})`,
      dueAt: startsAt,
    })
  }

  return candidates
}

// The running timer, once it has run longer than the chosen number of
// hours. Once per timer: a new timer is a new document with a new id.
async function findLongTimerCandidates(userId, settings, now) {
  const timer = await ActiveTimer.findOne({ userId }).lean()

  if (!timer || timer.status !== 'running' || !timer.segmentStartedAt) {
    return []
  }

  const limitMs = settings.afterHours * ONE_HOUR_MS
  const elapsedMs =
    timer.elapsedMs +
    Math.max(0, now.getTime() - new Date(timer.segmentStartedAt).getTime())

  if (elapsedMs < limitMs) {
    return []
  }

  const hours = settings.afterHours === 1 ? '1 hour' : `${settings.afterHours} hours`

  return [
    {
      type: 'longTimer',
      key: `longTimer:${timer._id}`,
      refId: timer._id,
      title: `Timer has been running for ${hours}`,
      body: clip(timer.description || 'Remember to stop it when you are done.', MAX_BODY_LENGTH),
      dueAt: new Date(now.getTime() - (elapsedMs - limitMs)),
    },
  ]
}

const CANDIDATE_FINDERS = {
  taskDue: findTaskDueCandidates,
  eventStart: findEventStartCandidates,
  longTimer: findLongTimerCandidates,
}

// Every notification that is due now by the user's settings. Empty when
// notifications are off.
async function findNotificationCandidates(userId, notificationSettings, now) {
  if (!notificationSettings?.enabled) {
    return []
  }

  const lists = await Promise.all(
    Object.entries(CANDIDATE_FINDERS).map(([type, find]) => {
      const typeSettings = notificationSettings[type]

      return typeSettings?.enabled ? find(userId, typeSettings, now) : []
    })
  )

  return lists.flat()
}

// Creates a record for each candidate that has none yet, and returns only
// the ones this call created. The unique { userId, key } index makes each
// creation atomic: of two tabs checking at once, only one gets a given
// notification.
async function claimNotifications(userId, candidates) {
  const created = []

  for (const { key, ...fields } of candidates) {
    try {
      // userId and key come from the filter into a new record
      const result = await NotificationRecord.updateOne(
        { userId, key },
        { $setOnInsert: { ...fields, readAt: null } },
        { upsert: true, timestamps: true, runValidators: true }
      )

      if (result.upsertedCount === 1) {
        created.push(result.upsertedId)
      }
    } catch (error) {
      // Another request created the same record at the same moment
      if (error.code === 11000) {
        continue
      }

      throw error
    }
  }

  if (created.length === 0) {
    return []
  }

  return NotificationRecord.find({ userId, _id: { $in: created } })
    .sort({ dueAt: 1 })
    .select('-userId -__v')
    .lean()
}

module.exports = {
  TASK_DUE_FROM_HOUR,
  findNotificationCandidates,
  claimNotifications,
  // For tests
  helsinkiTimeToDate,
  nextDayKey,
}
