import LegalContact from './LegalContact'

const SERVICE_PROVIDERS = [
  {
    name: 'Domainhotelli',
    purpose: "Hosts the application's web pages",
    location: 'Finland',
  },
  {
    name: 'Render',
    purpose: 'Hosts the backend server',
    location: 'United States',
  },
  {
    name: 'MongoDB Atlas',
    purpose: 'Stores your data and files',
    location: 'Sweden (EU)',
  },
  {
    name: 'Clerk',
    purpose: 'User accounts and sign-in',
    location: 'United States',
  },
  { name: 'OpenAI', purpose: 'The AI features', location: 'United States' },
  {
    name: 'GitHub',
    purpose: 'Public repositories for Coding AI',
    location: 'United States',
  },
  {
    name: 'Google',
    purpose: 'Sign-in with Google (optional)',
    location: 'United States',
  },
]

// What this text says about data must match the code: what is stored
// (backend/utils/userDataModels.js), what is sent to OpenAI, how long things
// are kept, and what the browser stores.
function PrivacyPolicy() {
  return (
    <>
      <p>
        This Privacy Policy explains what information Kreniter Mind collects
        about you, why, and how it is handled. It also applies to the
        Kreniter Mind desktop application when it is released.
      </p>

      <h2>1. Data controller</h2>
      <p>
        Kreniter Mind is a personal project developed and maintained by
        JariCode (jaricode.fi). For any privacy-related questions, contact{' '}
        <LegalContact />.
      </p>

      <h2>2. Who can use Kreniter Mind</h2>
      <p>
        Kreniter Mind is invite-only: you can only create an account with an
        invitation from the developer. You must be at least 18 years old to
        use the application.
      </p>

      <h2>3. Information we collect</h2>
      <p>We collect only the information needed to run the application:</p>
      <ul>
        <li>
          <strong>Account information (via Clerk):</strong> your email
          address, name and profile picture, and your password in a securely
          hashed form. Accounts are managed by Clerk, our authentication
          provider.
        </li>
        <li>
          <strong>Google sign-in:</strong> if you sign in with Google, Clerk
          receives your name, email address and profile picture from Google.
          Kreniter Mind does not receive any other information from your
          Google account.
        </li>
        <li>
          <strong>User identifier:</strong> a unique user ID from Clerk,
          which links your account to your data.
        </li>
        <li>
          <strong>Workspace data:</strong> the projects, tasks, board
          columns, notes, files and folders, time entries, active timer,
          calendar events and dashboard layout you create.
        </li>
        <li>
          <strong>AI conversations:</strong> your conversations with the AI
          Assistant and Coding AI, including attachments, generated images,
          the changes the AI Assistant suggests and the GitHub repository
          addresses you use with Coding AI.
        </li>
        <li>
          <strong>Notifications and settings:</strong> your in-app
          notifications and your settings, such as theme, view selections, AI
          and notification preferences.
        </li>
        <li>
          <strong>Technical logs:</strong> basic server logs (such as request
          times, addresses and error messages) kept by our hosting providers
          for security and troubleshooting.
        </li>
      </ul>
      <p>
        We do not use advertising, analytics or tracking, and we do not sell
        or rent your data to anyone.
      </p>

      <h2>4. The AI features</h2>
      <p>The AI features use OpenAI.</p>
      <ul>
        <li>
          <strong>AI Assistant:</strong> when you use it, your message, the
          earlier messages of the conversation, your attachments and the
          workspace data needed to answer (for example the tasks or file
          contents it is asked to read) are sent to OpenAI. Speech and images
          are also created with OpenAI. If you use voice input, your
          recording is sent to OpenAI to be turned into text; Kreniter Mind
          does not store the recording.
        </li>
        <li>
          <strong>Coding AI:</strong> your questions, the earlier messages of
          the conversation, your attachments and the parts of the chosen
          public repository needed to answer are sent to OpenAI. Our server
          downloads public repositories from GitHub. GitHub sees a request
          from our server, not your personal information.
        </li>
      </ul>
      <p>
        OpenAI may retain this data for up to 30 days to monitor for abuse,
        and it is not used to train OpenAI&apos;s models. Do not share
        passwords, API keys or sensitive personal information with the AI
        features.
      </p>

      <h2>5. Why we process your information</h2>
      <p>Your information is used to:</p>
      <ul>
        <li>sign you in and keep your account and session working</li>
        <li>store and show your workspace data</li>
        <li>provide the AI features and notifications</li>
        <li>keep the application secure and working</li>
      </ul>
      <p>
        Processing is based on providing the service you have signed up for.
        Technical logs used for security are processed based on our
        legitimate interest in keeping the application safe.
      </p>

      <h2>6. Cookies and browser storage</h2>
      <p>
        Kreniter Mind uses only cookies and browser storage that are strictly
        necessary for the application to work, so no consent is needed:
      </p>
      <ul>
        <li>
          Clerk&apos;s session cookies and browser storage keep you signed
          in.
        </li>
        <li>
          Cloudflare&apos;s cookies on Clerk&apos;s service protect the
          sign-in against bots.
        </li>
      </ul>
      <p>
        Kreniter Mind itself does not save any of your data in cookies or
        browser storage. Your browser may keep temporary copies of content it
        has loaded in its normal cache. Your settings are saved to your
        account. Desktop notifications are shown only if you allow them in
        your browser.
      </p>
      <p>We do not use analytics, advertising or tracking cookies.</p>

      <h2>7. Service providers and data transfers</h2>
      <p id="legal-providers-label">
        Kreniter Mind relies on these service providers:
      </p>
      <table
        className="legal-table"
        aria-labelledby="legal-providers-label"
      >
        <thead>
          <tr>
            <th scope="col">Provider</th>
            <th scope="col">Purpose</th>
            <th scope="col">Location</th>
          </tr>
        </thead>
        <tbody>
          {SERVICE_PROVIDERS.map(({ name, purpose, location }) => (
            <tr key={name}>
              <th scope="row">{name}</th>
              <td>{purpose}</td>
              <td>{location}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        Through Render, Clerk, OpenAI, GitHub and Google, personal data may
        be processed outside the EU/EEA. These transfers follow the
        providers&apos; applicable data protection and transfer arrangements,
        such as the EU Standard Contractual Clauses or the EU–US Data Privacy
        Framework.
      </p>

      <h2>8. Data retention and deletion</h2>
      <ul>
        <li>
          Your account and data are kept for as long as your account exists.
        </li>
        <li>
          In-app notifications are deleted automatically after 30 days. AI
          change suggestions that you do not confirm expire after 15 minutes.
          The record of every suggestion, confirmed or not, is removed 7 days
          after it was made.
        </li>
        <li>
          Copies of public repositories used by Coding AI are kept on our
          server only temporarily. They are removed when they have not been
          used for about 30 minutes, when space is needed and when the server
          restarts.
        </li>
        <li>
          In Settings &gt; Data you can delete your application data. Your
          account and your theme, AI and notification settings are kept. Your
          view selections and dashboard layout are reset.
        </li>
        <li>
          In Account you can delete your account. Your account is removed
          from Clerk, and all your data, including files, attachments and
          conversations, is permanently deleted from our database.
        </li>
        <li>
          Data sent to OpenAI is deleted by OpenAI within 30 days. Server
          logs are deleted according to the hosting providers&apos; own
          retention periods.
        </li>
      </ul>

      <h2>9. Your rights</h2>
      <p>
        Under the EU General Data Protection Regulation (GDPR), you have the
        right to:
      </p>
      <ul>
        <li>access the personal data we hold about you</li>
        <li>have inaccurate data corrected</li>
        <li>have your account and data deleted</li>
        <li>
          receive your data in a commonly used format (you can export the
          data stored in Kreniter Mind yourself in Settings &gt; Data; the
          export does not include the account information held by Clerk)
        </li>
        <li>object to processing based on our legitimate interest</li>
      </ul>
      <p>
        To use these rights, contact <LegalContact />. You can also lodge a
        complaint with the Finnish Data Protection Ombudsman (tietosuoja.fi)
        if you believe your personal data is being processed unlawfully.
      </p>

      <h2>10. Changes to this Privacy Policy</h2>
      <p>
        We may update this Privacy Policy. The latest version is always
        available in the application, and the date at the top shows when it
        was last updated.
      </p>
    </>
  )
}

export default PrivacyPolicy
