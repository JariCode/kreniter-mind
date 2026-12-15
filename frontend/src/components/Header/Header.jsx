import { UserButton, useUser } from '@clerk/react'
import { useClerkAppearance } from '../../clerkAppearance'
import NotificationBell from '../Notifications/NotificationBell'
import './Header.css'

function Header() {
  const { user } = useUser()
  const clerkAppearance = useClerkAppearance()
  const greeting = user?.firstName
    ? `Welcome back, ${user.firstName}`
    : 'Welcome back'

  return (
    <header className="header">
      <div className="header-title">
        <p>{greeting}</p>
      </div>

      <div className="header-actions">
        <NotificationBell />

        <div className="header-user">
          <UserButton
            appearance={clerkAppearance}
            userProfileProps={{
              appearance: clerkAppearance,
            }}
          />
        </div>
      </div>
    </header>
  )
}

export default Header