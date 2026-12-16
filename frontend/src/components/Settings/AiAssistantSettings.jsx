import AssistantVoiceSelector from './AssistantVoiceSelector'
import { useSettings } from './useSettings'

const CAPABILITY_OPTIONS = [
  {
    capability: 'calendar',
    id: 'settings-ai-calendar',
    label: 'Use the calendar',
    description: 'Read your calendar and suggest events for you to confirm.',
  },
  {
    capability: 'timer',
    id: 'settings-ai-timer',
    label: 'Control the timer',
    description: 'Check the timer and suggest starting, pausing or stopping it.',
  },
  {
    capability: 'imageGeneration',
    id: 'settings-ai-image-generation',
    label: 'Generate images',
    description: 'Create images in the conversation.',
  },
  {
    capability: 'fileReading',
    id: 'settings-ai-file-reading',
    label: 'Read your files',
    description:
      'Let the assistant read your Files and files attached earlier in the conversation. Files you attach to a message are always sent with it.',
  },
]

// What the AI Assistant may do. A feature that is turned off is not
// offered to the AI at all.
function AiAssistantSettings() {
  const {
    assistantCapabilities,
    assistantError,
    changeAssistantCapability,
  } = useSettings()

  return (
    <div className="settings-ai">
      <h3 id="settings-ai-assistant-title">AI Assistant</h3>
      <p className="settings-ai-description">
        Choose what the assistant may do for you. Changes to your data still
        need your confirmation.
      </p>

      <fieldset
        className="settings-ai-options"
        aria-labelledby="settings-ai-assistant-title"
      >
        {CAPABILITY_OPTIONS.map((option) => (
          <label
            key={option.capability}
            className="settings-ai-option"
            htmlFor={option.id}
          >
            <input
              id={option.id}
              type="checkbox"
              checked={assistantCapabilities[option.capability]}
              aria-describedby={`${option.id}-description`}
              onChange={(event) =>
                changeAssistantCapability(
                  option.capability,
                  event.target.checked
                )
              }
            />
            <span className="settings-ai-option-text">
              <span className="settings-ai-option-label">
                {option.label}
              </span>
              <span
                id={`${option.id}-description`}
                className="settings-ai-option-description"
              >
                {option.description}
              </span>
            </span>
          </label>
        ))}
      </fieldset>

      {assistantError && (
        <p id="settings-ai-error" className="settings-error" role="alert">
          {assistantError}
        </p>
      )}

      <AssistantVoiceSelector />
    </div>
  )
}

export default AiAssistantSettings
