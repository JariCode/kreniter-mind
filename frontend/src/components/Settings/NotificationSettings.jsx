import { useNotifications } from '../Notifications/useNotifications'
import { useSettings } from './useSettings'

// Each kind of notification with its one choice. The values are the only
// ones the backend accepts.
const TYPE_OPTIONS = [
  {
    type: 'taskDue',
    id: 'settings-notifications-task-due',
    label: 'Task due dates',
    description: 'A reminder from 9:00 for tasks that are not completed.',
    option: 'timing',
    optionLabel: 'Remind',
    choices: [
      { value: 'sameDay', label: 'On the due date' },
      { value: 'dayBefore', label: 'The day before' },
    ],
  },
  {
    type: 'eventStart',
    id: 'settings-notifications-event-start',
    label: 'Calendar events',
    description: 'Before an event with a start time begins.',
    option: 'leadMinutes',
    optionLabel: 'Remind',
    // In minutes, as the backend stores them
    choices: [
      { value: 5, label: '5 min before' },
      { value: 10, label: '10 min before' },
      { value: 15, label: '15 min before' },
      { value: 30, label: '30 min before' },
      { value: 60, label: '1 hour before' },
      { value: 120, label: '2 hours before' },
      { value: 1440, label: '1 day before' },
      { value: 2880, label: '2 days before' },
      { value: 10080, label: '1 week before' },
    ],
  },
  {
    type: 'longTimer',
    id: 'settings-notifications-long-timer',
    label: 'Long-running timer',
    description: 'When the timer has been running for a long time.',
    option: 'afterHours',
    optionLabel: 'After',
    choices: [1, 2, 3, 4, 6, 8].map((hours) => ({
      value: hours,
      label: hours === 1 ? '1 hour' : `${hours} hours`,
    })),
  },
]

// What the desktop notification permission means for the user
function PermissionStatus({ permission, onRequest }) {
  if (permission === 'granted') {
    return (
      <p
        id="settings-notifications-permission"
        className="settings-notifications-permission"
      >
        Desktop notifications are allowed on this device.
      </p>
    )
  }

  if (permission === 'denied') {
    return (
      <p
        id="settings-notifications-permission"
        className="settings-notifications-permission settings-notifications-permission-warning"
      >
        Your browser blocks desktop notifications for this site. You will see
        notifications in the bell in the header. To get desktop notifications,
        allow them in your browser&apos;s site settings.
      </p>
    )
  }

  if (permission === 'unsupported') {
    return (
      <p
        id="settings-notifications-permission"
        className="settings-notifications-permission"
      >
        This browser does not support desktop notifications. You will see
        notifications in the bell in the header.
      </p>
    )
  }

  return (
    <div className="settings-notifications-permission-request">
      <p
        id="settings-notifications-permission"
        className="settings-notifications-permission"
      >
        Desktop notifications are not allowed on this device yet. Until then
        you will see notifications in the bell in the header.
      </p>
      <button
        id="settings-notifications-allow"
        type="button"
        className="settings-data-button"
        onClick={onRequest}
      >
        Allow desktop notifications
      </button>
    </div>
  )
}

function NotificationSettings() {
  const {
    notificationSettings,
    notificationsError,
    changeNotificationSetting,
  } = useSettings()
  const { permission, requestPermission } = useNotifications()

  const enabled = notificationSettings.enabled

  // Turning notifications on is a click, the moment browsers allow asking
  // for permission. The setting is saved whatever the answer: without
  // permission, notifications are shown in the header only.
  function handleEnabledChange(event) {
    const nextEnabled = event.target.checked

    changeNotificationSetting('enabled', nextEnabled)

    if (nextEnabled && permission === 'default') {
      requestPermission()
    }
  }

  return (
    <div className="settings-notifications">
      <p className="settings-ai-description">
        Reminders are shown while Kreniter Mind is open in a browser tab, as
        desktop notifications if you allow them and always in the bell in the
        header. Notifications are kept for 30 days.
      </p>

      <label
        className="settings-ai-option"
        htmlFor="settings-notifications-enabled"
      >
        <input
          id="settings-notifications-enabled"
          type="checkbox"
          checked={enabled}
          aria-describedby="settings-notifications-enabled-description"
          onChange={handleEnabledChange}
        />
        <span className="settings-ai-option-text">
          <span className="settings-ai-option-label">
            Turn on notifications
          </span>
          <span
            id="settings-notifications-enabled-description"
            className="settings-ai-option-description"
          >
            Off by default. Choose below what you are reminded about.
          </span>
        </span>
      </label>

      {enabled && (
        <PermissionStatus
          permission={permission}
          onRequest={requestPermission}
        />
      )}

      <fieldset
        className="settings-ai-options settings-notifications-types"
        disabled={!enabled}
        aria-label="Notification types"
      >
        {TYPE_OPTIONS.map((option) => {
          const typeSettings = notificationSettings[option.type]

          return (
            <div key={option.type} className="settings-notifications-type">
              <label className="settings-ai-option" htmlFor={option.id}>
                <input
                  id={option.id}
                  type="checkbox"
                  checked={typeSettings.enabled}
                  aria-describedby={`${option.id}-description`}
                  onChange={(event) =>
                    changeNotificationSetting(
                      `${option.type}.enabled`,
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

              <div className="settings-notifications-choice">
                <label htmlFor={`${option.id}-${option.option}`}>
                  {option.optionLabel}
                </label>
                <select
                  id={`${option.id}-${option.option}`}
                  className="settings-ai-voice-select"
                  value={String(typeSettings[option.option])}
                  disabled={!enabled || !typeSettings.enabled}
                  onChange={(event) => {
                    const choice = option.choices.find(
                      (item) => String(item.value) === event.target.value
                    )

                    changeNotificationSetting(
                      `${option.type}.${option.option}`,
                      choice.value
                    )
                  }}
                >
                  {option.choices.map((choice) => (
                    <option key={choice.value} value={String(choice.value)}>
                      {choice.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )
        })}
      </fieldset>

      {notificationsError && (
        <p
          id="settings-notifications-error"
          className="settings-error"
          role="alert"
        >
          {notificationsError}
        </p>
      )}
    </div>
  )
}

export default NotificationSettings
