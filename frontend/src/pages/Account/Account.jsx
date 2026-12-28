import { UserProfile } from '@clerk/react'
import { useAccountAppearance } from '../../clerkAppearance'
import './Account.css'

// Clerk's own profile view: profile details, security and deleting the
// account. Its pages are in the hash of the address (see Dashboard.jsx).
function Account() {
  const appearance = useAccountAppearance()

  return (
    <main className="account-page">
      <header className="account-intro">
        <span className="account-kicker">WORKSPACE</span>
        <h1>Account</h1>
        <p>Manage your profile, sign-in and security.</p>
      </header>

      <div id="account-panel" className="account-panel">
        <UserProfile routing="hash" appearance={appearance} />
      </div>
    </main>
  )
}

export default Account
