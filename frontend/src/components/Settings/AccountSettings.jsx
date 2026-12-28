import { UserProfile } from '@clerk/react'
import { useAccountAppearance } from '../../clerkAppearance'

// Clerk's own profile view: profile details, security and deleting the
// account. Its pages are in the hash of the address (see Dashboard.jsx).
function AccountSettings() {
  const appearance = useAccountAppearance()

  return (
    <div className="settings-account">
      <UserProfile routing="hash" appearance={appearance} />
    </div>
  )
}

export default AccountSettings
