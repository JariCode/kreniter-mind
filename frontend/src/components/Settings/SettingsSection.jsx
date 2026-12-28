// One section of the Settings page. Without children it tells that the
// settings of the section are not available yet.
function SettingsSection({ id, title, description, children }) {
  const headingId = `settings-${id}-title`

  return (
    <section
      id={`settings-${id}`}
      className="settings-section"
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
