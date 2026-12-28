import { useEffect, useRef, useState } from 'react'
import { useClerk, useUser } from '@clerk/react'

// The signed-in user at the bottom of the sidebar, with a menu for the
// Account and Settings pages and signing out
function SidebarProfile({ active, onOpenView }) {
  const { user } = useUser()
  const { signOut } = useClerk()
  const [open, setOpen] = useState(false)
  const containerRef = useRef(null)
  const buttonRef = useRef(null)
  const menuRef = useRef(null)

  useEffect(() => {
    if (!open) {
      return
    }

    menuRef.current?.querySelector('[role="menuitem"]')?.focus()

    function handlePointerDown(event) {
      if (!containerRef.current?.contains(event.target)) {
        setOpen(false)
      }
    }

    document.addEventListener('pointerdown', handlePointerDown)

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
    }
  }, [open])

  const email = user?.primaryEmailAddress?.emailAddress || ''
  const name = user?.fullName || user?.username || email || 'Account'

  function handleKeyDown(event) {
    if (!open) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault()
        setOpen(true)
      }

      return
    }

    if (event.key === 'Escape') {
      // Only the menu closes, not the mobile navigation around it
      event.stopPropagation()
      setOpen(false)
      buttonRef.current?.focus()
      return
    }

    if (event.key === 'Tab') {
      setOpen(false)
      return
    }

    const items = [
      ...menuRef.current.querySelectorAll('[role="menuitem"]'),
    ]
    const index = items.indexOf(document.activeElement)
    let next

    if (event.key === 'ArrowDown') {
      next = (index + 1) % items.length
    } else if (event.key === 'ArrowUp') {
      next = index <= 0 ? items.length - 1 : index - 1
    } else if (event.key === 'Home') {
      next = 0
    } else if (event.key === 'End') {
      next = items.length - 1
    } else {
      return
    }

    event.preventDefault()
    items[next].focus()
  }

  function handleOpenView(view) {
    setOpen(false)
    buttonRef.current?.focus()
    onOpenView(view)
  }

  function handleSignOut() {
    setOpen(false)
    signOut()
  }

  return (
    <div
      className="sidebar-profile"
      ref={containerRef}
      onKeyDown={handleKeyDown}
    >
      {open && (
        <div className="sidebar-profile-popover">
          {email && (
            <p id="sidebar-profile-email" className="sidebar-profile-email">
              {email}
            </p>
          )}

          <div
            id="sidebar-profile-menu"
            ref={menuRef}
            role="menu"
            aria-labelledby="sidebar-profile-button"
          >
            <button
              id="sidebar-profile-account"
              type="button"
              role="menuitem"
              tabIndex={-1}
              className="sidebar-item"
              onClick={() => handleOpenView('account')}
            >
              Account
            </button>

            <button
              id="sidebar-profile-settings"
              type="button"
              role="menuitem"
              tabIndex={-1}
              className="sidebar-item"
              onClick={() => handleOpenView('settings')}
            >
              Settings
            </button>

            <button
              id="sidebar-profile-sign-out"
              type="button"
              role="menuitem"
              tabIndex={-1}
              className="sidebar-item"
              onClick={handleSignOut}
            >
              Sign out
            </button>
          </div>
        </div>
      )}

      <button
        id="sidebar-profile-button"
        ref={buttonRef}
        type="button"
        className={`sidebar-item sidebar-profile-button ${
          active ? 'active' : ''
        }`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? 'sidebar-profile-menu' : undefined}
        onClick={() => setOpen((current) => !current)}
      >
        {user?.imageUrl && (
          <img
            className="sidebar-profile-image"
            src={user.imageUrl}
            alt=""
          />
        )}
        <span className="sidebar-profile-name">{name}</span>
      </button>
    </div>
  )
}

export default SidebarProfile
