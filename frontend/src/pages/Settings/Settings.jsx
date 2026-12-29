import { version } from '../../../package.json'
import SettingsSection from '../../components/Settings/SettingsSection'
import ThemeSelector from '../../components/Settings/ThemeSelector'
import NotificationSettings from '../../components/Settings/NotificationSettings'
import AiAssistantSettings from '../../components/Settings/AiAssistantSettings'
import DataSettings from '../../components/Settings/DataSettings'
import LegalLink from '../../components/Legal/LegalLink'
import { useAppSession } from '../../appSession'
import './Settings.css'

function Settings() {
  const { openLegalPage } = useAppSession()

  return (
    <main className="settings-page">
      <header className="settings-intro">
        <span className="settings-kicker">WORKSPACE</span>
        <h1>Settings</h1>
        <p>
          Choose how Kreniter Mind works for you.
        </p>
      </header>

      <div className="settings-sections">
        <SettingsSection
          id="appearance"
          title="Appearance"
          description="How the app looks. The choice is saved to your account."
        >
          <ThemeSelector />
        </SettingsSection>

        <SettingsSection
          id="notifications"
          title="Notifications"
          description="Reminders and alerts. The choices are saved to your account."
        >
          <NotificationSettings />
        </SettingsSection>

        <SettingsSection
          id="ai"
          title="AI"
          description="How the AI Assistant works for you. The choices are saved to your account."
        >
          <AiAssistantSettings />
        </SettingsSection>

        <SettingsSection
          id="data"
          title="Data"
          description="Your data in Kreniter Mind."
        >
          <DataSettings />
        </SettingsSection>

        <SettingsSection
          id="about"
          title="About"
          description="Information about the app."
        >
          <dl className="settings-about">
            <div>
              <dt>App</dt>
              <dd id="settings-app-name">Kreniter Mind</dd>
            </div>
            <div>
              <dt>Version</dt>
              <dd id="settings-app-version">{version}</dd>
            </div>
          </dl>

          <p className="settings-about-description">
            A workspace for projects, tasks, notes, files, time tracking and
            AI assistance.
          </p>

          <ul className="settings-about-links">
            <li>
              <LegalLink
                id="settings-privacy-link"
                page="privacy"
                onOpenPage={openLegalPage}
              >
                Privacy Policy
              </LegalLink>
            </li>
            <li>
              <LegalLink
                id="settings-terms-link"
                page="terms"
                onOpenPage={openLegalPage}
              >
                Terms of Service
              </LegalLink>
            </li>
          </ul>
        </SettingsSection>
      </div>
    </main>
  )
}

export default Settings
