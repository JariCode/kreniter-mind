// One section of the Settings page. Without children it tells that the
// settings of the section are not available yet. A wide section has its
// content below the title instead of next to it.
function SettingsSection({ id, title, description, wide = false, children }) {
  const headingId = `settings-${id}-title`

  return (
    <section
      id={`settings-${id}`}
      className={`settings-section${
        wide ? ' settings-section-wide' : ''
      }`}
      aria-labelledby={headingId}
    >
      <div className="settings-section-header">
        <h2 id={headingId}>{title}</h2>
        <p>{description}</p>
      </div>

      <div className="settings-section-content">
        {children || (
          <p className="settings-coming-soon">Coming soon</p>
        )}
      </div>
    </section>
  )
}

export default SettingsSection
