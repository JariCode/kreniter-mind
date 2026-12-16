const { ASSISTANT_CAPABILITIES } = require('../utils/settingsValidation')

// The tools each capability turns on. A pending action has the same type
// as the tool that proposed it, so this also covers confirming actions.
const CAPABILITY_TOOLS = {
  calendar: [
    'list_calendar_events',
    'create_calendar_event',
    'update_calendar_event',
    'delete_calendar_event',
  ],
  timer: [
    'get_active_timer',
    'start_timer',
    'pause_timer',
    'resume_timer',
    'stop_timer',
  ],
  imageGeneration: ['generate_image'],
  fileReading: ['read_file'],
}

// Shown to the user and given to the model when a turned off feature is
// asked for.
const CAPABILITY_OFF_MESSAGES = {
  calendar: 'Calendar use is turned off in Settings.',
  timer: 'Timer control is turned off in Settings.',
  imageGeneration: 'Image generation is turned off in Settings.',
  fileReading: 'Reading files is turned off in Settings.',
}

// How the features are named in the model's instructions
const CAPABILITY_DESCRIPTIONS = {
  calendar: 'using the calendar (reading events and proposing changes)',
  timer: 'controlling the timer (checking, starting, pausing, resuming or stopping it)',
  imageGeneration: 'generating images',
  fileReading: "reading the contents of the user's files and of files attached in the conversation",
}

const TOOL_CAPABILITY = new Map(
  Object.entries(CAPABILITY_TOOLS).flatMap(([capability, tools]) =>
    tools.map((tool) => [tool, capability])
  )
)

// The user's capabilities, each true unless it is turned off. A missing
// value counts as on, the same as the schema default.
function getAssistantCapabilities(user) {
  const saved = user?.settings?.ai?.assistant?.capabilities

  return Object.fromEntries(
    ASSISTANT_CAPABILITIES.map((capability) => [
      capability,
      saved?.[capability] !== false,
    ])
  )
}

// The capability a tool or pending action type needs, or null if it is
// always allowed
function capabilityForTool(name) {
  return TOOL_CAPABILITY.get(name) || null
}

// Null if the tool may run, otherwise the message saying why not
function toolBlockedMessage(name, capabilities) {
  const capability = capabilityForTool(name)

  if (!capability || capabilities[capability]) {
    return null
  }

  return CAPABILITY_OFF_MESSAGES[capability]
}

// The tool definitions the model may be given
function filterAllowedTools(tools, capabilities) {
  return tools.filter(
    (tool) => !toolBlockedMessage(tool.name, capabilities)
  )
}

// A note for the model's instructions, so it can tell the user why a
// feature is not available. Empty when everything is on.
function buildCapabilitiesNote(capabilities) {
  const turnedOff = ASSISTANT_CAPABILITIES.filter(
    (capability) => !capabilities[capability]
  )

  if (turnedOff.length === 0) {
    return ''
  }

  const features = turnedOff
    .map((capability) => `- ${CAPABILITY_DESCRIPTIONS[capability]}`)
    .join('\n')

  return `The user has turned off these features of yours in Settings:
${features}
You have no tools for them. If the user asks for one, say briefly that it is turned off and that they can turn it on in Settings, in the AI section. Do not pretend to do it and do not suggest a workaround.`
}

module.exports = {
  CAPABILITY_TOOLS,
  CAPABILITY_OFF_MESSAGES,
  getAssistantCapabilities,
  capabilityForTool,
  toolBlockedMessage,
  filterAllowedTools,
  buildCapabilitiesNote,
}
