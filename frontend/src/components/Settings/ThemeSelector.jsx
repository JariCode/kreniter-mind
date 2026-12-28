import { THEMES } from '../../utils/theme'
import { useSettings } from './useSettings'

const THEME_GROUPS = [
  { mode: 'light', label: 'Light' },
  { mode: 'dark', label: 'Dark' },
]

// A small picture of a theme. data-theme gives it the theme's own token
// values, whichever theme the page has.
function ThemePreview({ theme }) {
  return (
    <span
      className="settings-theme-preview"
      data-theme={theme}
      aria-hidden="true"
    >
      <span className="settings-theme-preview-sidebar" />
      <span className="settings-theme-preview-panel">
        <span className="settings-theme-preview-text" />
        <span className="settings-theme-preview-accents">
          <span className="settings-theme-preview-accent" />
          <span className="settings-theme-preview-fill" />
          <span className="settings-theme-preview-soft" />
        </span>
      </span>
    </span>
  )
}

function ThemeSelector() {
  const { theme, themeError, changeTheme } = useSettings()

  return (
    <fieldset className="settings-theme">
      <legend>Theme</legend>

      {THEME_GROUPS.map((group) => (
        <div
          key={group.mode}
          id={`settings-theme-group-${group.mode}`}
          className="settings-theme-group"
          role="group"
          aria-labelledby={`settings-theme-group-${group.mode}-title`}
        >
          <h3 id={`settings-theme-group-${group.mode}-title`}>
            {group.label}
          </h3>

          <div className="settings-theme-options">
            {THEMES.filter((option) => option.mode === group.mode).map(
              (option) => (
                <label
                  key={option.value}
                  className="settings-theme-option"
                  htmlFor={`settings-theme-${option.value}`}
                >
                  <ThemePreview theme={option.value} />

                  <span className="settings-theme-option-name">
                    <input
                      id={`settings-theme-${option.value}`}
                      type="radio"
                      name="settings-theme"
                      value={option.value}
                      checked={theme === option.value}
                      onChange={() => changeTheme(option.value)}
                    />
                    <span>{option.label}</span>
                  </span>
                </label>
              )
            )}
          </div>
        </div>
      ))}

      {themeError && (
        <p className="settings-error" role="alert">
          {themeError}
        </p>
      )}
    </fieldset>
  )
}

export default ThemeSelector
