import { useSettings } from './useSettings'

const THEME_OPTIONS = [
  { value: 'dark', label: 'Dark' },
  { value: 'light', label: 'Light' },
]

function ThemeSelector() {
  const { theme, themeError, changeTheme } = useSettings()

  return (
    <fieldset className="settings-theme">
      <legend>Theme</legend>

      <div className="settings-theme-options">
        {THEME_OPTIONS.map((option) => (
          <label
            key={option.value}
            className="settings-theme-option"
            htmlFor={`settings-theme-${option.value}`}
          >
            <input
              id={`settings-theme-${option.value}`}
              type="radio"
              name="settings-theme"
              value={option.value}
              checked={theme === option.value}
              onChange={() => changeTheme(option.value)}
            />
            <span>{option.label}</span>
          </label>
        ))}
      </div>

      {themeError && (
        <p className="settings-error" role="alert">
          {themeError}
        </p>
      )}
    </fieldset>
  )
}

export default ThemeSelector
