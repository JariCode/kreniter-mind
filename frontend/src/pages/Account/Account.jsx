import { useEffect, useRef } from 'react'
import { UserProfile } from '@clerk/react'
import { useAccountAppearance } from '../../clerkAppearance'
import ClerkLoading from '../../components/ClerkLoading/ClerkLoading'
import './Account.css'

// Clerk's headings are h1 elements, but the page has its own. Screen
// readers get them as level 2; how they look does not change.
function lowerHeadings(panel) {
  panel.querySelectorAll('h1:not([aria-level])').forEach((heading) => {
    heading.setAttribute('role', 'heading')
    heading.setAttribute('aria-level', '2')
  })
}

// Clerk's own profile view: profile details, security and deleting the
// account. Its pages are in the hash of the address (see Dashboard.jsx).
function Account() {
  const appearance = useAccountAppearance()
  const panelRef = useRef(null)

  // Clerk draws its headings after loading and again on every subpage
  useEffect(() => {
    const panel = panelRef.current
    const observer = new MutationObserver(() => lowerHeadings(panel))

    lowerHeadings(panel)
    observer.observe(panel, { childList: true, subtree: true })

    return () => observer.disconnect()
  }, [])

  return (
    <main className="account-page">
      <header className="account-intro">
        <span className="account-kicker">WORKSPACE</span>
        <h1>Account</h1>
        <p>Manage your profile, sign-in and security.</p>
      </header>

      <div id="account-panel" ref={panelRef} className="account-panel">
        <UserProfile
          routing="hash"
          appearance={appearance}
          fallback={<ClerkLoading />}
        />
      </div>
    </main>
  )
}

export default Account
