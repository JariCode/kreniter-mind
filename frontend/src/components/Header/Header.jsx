import { useUser } from '@clerk/react'
import NotificationBell from '../Notifications/NotificationBell'
import './Header.css'

function Header() {
  const { user } = useUser()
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
      </div>
    </header>
  )
}

export default Header