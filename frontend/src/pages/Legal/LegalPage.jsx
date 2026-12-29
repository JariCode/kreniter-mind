import { APP_URL, LEGAL_LAST_UPDATED } from './legal'
import PrivacyPolicy from './PrivacyPolicy'
import TermsOfService from './TermsOfService'
import './Legal.css'

const PAGES = {
  privacy: { title: 'Privacy Policy', Content: PrivacyPolicy },
  terms: { title: 'Terms of Service', Content: TermsOfService },
}

// The Privacy Policy or the Terms of Service. In the app it is a view like
// the others; signed out (publicView) it has the look of the landing page
// and a link back to it.
function LegalPage({ page, publicView = false }) {
  const { title, Content } = PAGES[page]

  return (
    <main
      id={`legal-${page}`}
      className={`legal-page ${publicView ? 'legal-page-public' : ''}`}
    >
      {publicView && (
        <div className="legal-public-header">
          <span className="legal-public-name">KRENITER MIND</span>
          <a
            id="legal-back-to-sign-in"
            className="legal-back-link"
            href={APP_URL}
          >
            Back to sign in
          </a>
        </div>
      )}

      <header className="legal-intro">
        <span className="legal-kicker">LEGAL</span>
        <h1>{title}</h1>
        <p id="legal-last-updated">Last updated: {LEGAL_LAST_UPDATED}</p>
      </header>

      <div className="legal-content">
        <Content />
      </div>
    </main>
  )
}

export default LegalPage
