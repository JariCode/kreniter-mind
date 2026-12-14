const THEMES = ['dark', 'light']
const DEFAULT_THEME = 'dark'

function isPlainObject(value) {
  return (
    typeof value === 'object' && value !== null && !Array.isArray(value)
  )
}

// Reads the settings a request may change. Only the known fields are
// picked out, so anything else in the body is never saved.
function validateSettings(body) {
  if (!isPlainObject(body) || !isPlainObject(body.appearance)) {
    return { error: 'Invalid settings' }
  }

  if (!THEMES.includes(body.appearance.theme)) {
    return { error: 'Invalid theme' }
  }

  return {
    fields: {
      'settings.appearance.theme': body.appearance.theme,
    },
  }
}

module.exports = {
  THEMES,
  DEFAULT_THEME,
  validateSettings,
}
