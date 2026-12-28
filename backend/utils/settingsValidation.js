// The same values as in frontend/src/utils/theme.js
const THEMES = [
  'dark',
  'light',
  'rose-gold',
  'nordic',
  'sage',
  'midnight',
  'forest',
  'sunset',
]
const DEFAULT_THEME = 'dark'

// What the AI Assistant may do. Each one is on by default, so a user who
// has never changed them keeps the assistant as it was.
const ASSISTANT_CAPABILITIES = [
  'calendar',
  'timer',
  'imageGeneration',
  'fileReading',
]

// The voices of the speech model (OpenAI Realtime API) the assistant can
// read its answers aloud with
const SPEECH_VOICES = [
  'alloy',
  'ash',
  'ballad',
  'cedar',
  'coral',
  'echo',
  'marin',
  'sage',
  'shimmer',
  'verse',
]
const DEFAULT_SPEECH_VOICE = 'cedar'

// Notifications. Off until the user turns them on; each kind has its own
// switch and one choice, and only the values listed here are accepted.
const NOTIFICATION_SETTINGS = {
  taskDue: {
    option: 'timing',
    values: ['sameDay', 'dayBefore'],
    defaultValue: 'sameDay',
  },
  // How long before the start: 5, 10, 15 or 30 minutes, 1 or 2 hours,
  // 1 or 2 days, or 1 week
  eventStart: {
    option: 'leadMinutes',
    values: [5, 10, 15, 30, 60, 120, 1440, 2880, 10080],
    defaultValue: 15,
  },
  longTimer: {
    option: 'afterHours',
    values: [1, 2, 3, 4, 6, 8],
    defaultValue: 2,
  },
}
const NOTIFICATION_TYPES = Object.keys(NOTIFICATION_SETTINGS)

function isPlainObject(value) {
  return (
    typeof value === 'object' && value !== null && !Array.isArray(value)
  )
}

// Reads the settings a request may change. A request can send only the
// settings it changes; only the known fields are picked out, so anything
// else in the body is never saved. Returns the fields as $set paths.
function validateSettings(body) {
  if (!isPlainObject(body)) {
    return { error: 'Invalid settings' }
  }

  const fields = {}

  if (body.appearance !== undefined) {
    if (!isPlainObject(body.appearance)) {
      return { error: 'Invalid settings' }
    }

    if (body.appearance.theme !== undefined) {
      if (!THEMES.includes(body.appearance.theme)) {
        return { error: 'Invalid theme' }
      }

      fields['settings.appearance.theme'] = body.appearance.theme
    }
  }

  if (body.ai !== undefined) {
    const aiError = readAiSettings(body.ai, fields)

    if (aiError) {
      return { error: aiError }
    }
  }

  if (body.notifications !== undefined) {
    const notificationsError = readNotificationSettings(
      body.notifications,
      fields
    )

    if (notificationsError) {
      return { error: notificationsError }
    }
  }

  if (Object.keys(fields).length === 0) {
    return { error: 'No settings to save' }
  }

  return { fields }
}

// settings.notifications: the main switch, and for each kind its own
// switch and its one choice (timing, lead time or hours)
function readNotificationSettings(notifications, fields) {
  if (!isPlainObject(notifications)) {
    return 'Invalid notification settings'
  }

  if (notifications.enabled !== undefined) {
    if (typeof notifications.enabled !== 'boolean') {
      return 'Invalid notification setting value'
    }

    fields['settings.notifications.enabled'] = notifications.enabled
  }

  for (const type of NOTIFICATION_TYPES) {
    const typeSettings = notifications[type]

    if (typeSettings === undefined) {
      continue
    }

    if (!isPlainObject(typeSettings)) {
      return 'Invalid notification settings'
    }

    if (typeSettings.enabled !== undefined) {
      if (typeof typeSettings.enabled !== 'boolean') {
        return 'Invalid notification setting value'
      }

      fields[`settings.notifications.${type}.enabled`] = typeSettings.enabled
    }

    const { option, values } = NOTIFICATION_SETTINGS[type]
    const value = typeSettings[option]

    if (value !== undefined) {
      if (!values.includes(value)) {
        return 'Invalid notification setting value'
      }

      fields[`settings.notifications.${type}.${option}`] = value
    }
  }

  return null
}

// settings.ai.assistant now; settings.ai.coding can go next to it later
function readAiSettings(ai, fields) {
  if (!isPlainObject(ai)) {
    return 'Invalid AI settings'
  }

  if (ai.assistant === undefined) {
    return null
  }

  if (!isPlainObject(ai.assistant)) {
    return 'Invalid AI settings'
  }

  if (ai.assistant.voice !== undefined) {
    if (!SPEECH_VOICES.includes(ai.assistant.voice)) {
      return 'Invalid voice'
    }

    fields['settings.ai.assistant.voice'] = ai.assistant.voice
  }

  const { capabilities } = ai.assistant

  if (capabilities === undefined) {
    return null
  }

  if (!isPlainObject(capabilities)) {
    return 'Invalid AI settings'
  }

  for (const capability of ASSISTANT_CAPABILITIES) {
    const value = capabilities[capability]

    if (value === undefined) {
      continue
    }

    if (typeof value !== 'boolean') {
      return 'Invalid AI setting value'
    }

    fields[`settings.ai.assistant.capabilities.${capability}`] = value
  }

  return null
}

module.exports = {
  THEMES,
  DEFAULT_THEME,
  ASSISTANT_CAPABILITIES,
  SPEECH_VOICES,
  DEFAULT_SPEECH_VOICE,
  NOTIFICATION_SETTINGS,
  NOTIFICATION_TYPES,
  validateSettings,
}
