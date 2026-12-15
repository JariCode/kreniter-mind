import { useEffect, useRef, useState } from 'react'
import { useNotifications } from './useNotifications'
import './Notifications.css'

function formatTime(value) {
  const date = new Date(value)

  return date.toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
}

// The bell in the header: the unread count and the list of notifications.
// Shown while notifications are on, whether or not desktop notifications
// are allowed.
function NotificationBell() {
  const {
    enabled,
    notifications,
    unreadCount,
    listError,
    permission,
    requestPermission,
    markRead,
    markAllRead,
    openNotificationTarget,
  } = useNotifications()
  const [open, setOpen] = useState(false)
  const containerRef = useRef(null)
  const buttonRef = useRef(null)

  // Closes on a click outside and on Escape
  useEffect(() => {
    if (!open) {
      return
    }

    function handlePointerDown(event) {
      if (!containerRef.current?.contains(event.target)) {
        setOpen(false)
      }
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setOpen(false)
        buttonRef.current?.focus()
      }
    }

    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  if (!enabled) {
    return null
  }

  function handleOpen(notification) {
    if (!notification.readAt) {
      markRead([notification._id])
    }

    openNotificationTarget(notification)
    setOpen(false)
  }

  const label =
    unreadCount > 0
      ? `Notifications, ${unreadCount} unread`
      : 'Notifications'

  return (
    <div className="notification-bell" ref={containerRef}>
      <button
        id="header-notifications-button"
        ref={buttonRef}
        type="button"
        className="notification-bell-button"
        aria-label={label}
        aria-expanded={open}
        aria-controls="header-notifications-panel"
        onClick={() => setOpen((current) => !current)}
      >
        <svg
          viewBox="0 0 24 24"
          width="20"
          height="20"
          aria-hidden="true"
          focusable="false"
        >
          <path
            d="M12 3a6 6 0 0 0-6 6v3.6l-1.6 2.7A1 1 0 0 0 5.3 17h13.4a1 1 0 0 0 .9-1.5L18 12.6V9a6 6 0 0 0-6-6Zm-2 15.5a2 2 0 0 0 4 0"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>

        {unreadCount > 0 && (
          <span
            id="header-notifications-count"
            className="notification-bell-count"
            aria-hidden="true"
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          id="header-notifications-panel"
          className="notification-panel"
          role="region"
          aria-label="Notifications"
        >
          <div className="notification-panel-header">
            <h2>Notifications</h2>

            <button
              id="header-notifications-mark-all"
              type="button"
              className="notification-panel-link"
              onClick={markAllRead}
              disabled={unreadCount === 0}
            >
              Mark all as read
            </button>
          </div>

          {permission === 'default' && (
            <div className="notification-panel-permission">
              <p>Get these as desktop notifications on this device too.</p>
              <button
                id="header-notifications-allow"
                type="button"
                className="notification-panel-link"
                onClick={requestPermission}
              >
                Allow desktop notifications
              </button>
            </div>
          )}

          {listError && (
            <p
              id="header-notifications-error"
              className="notification-panel-error"
              role="alert"
            >
              {listError}
            </p>
          )}

          {notifications.length === 0 ? (
            <p
              id="header-notifications-empty"
              className="notification-panel-empty"
            >
              No notifications yet.
            </p>
          ) : (
            <ul id="header-notifications-list" className="notification-list">
              {notifications.map((notification) => (
                <li key={notification._id}>
                  <button
                    type="button"
                    className={`notification-item${
                      notification.readAt ? '' : ' notification-item-unread'
                    }`}
                    data-notification-type={notification.type}
                    onClick={() => handleOpen(notification)}
                  >
                    <span className="notification-item-title">
                      {notification.title}
                    </span>
                    <span className="notification-item-body">
                      {notification.body}
                    </span>
                    <span className="notification-item-time">
                      {formatTime(notification.createdAt)}
                      {!notification.readAt && (
                        <span className="notification-item-unread-label">
                          {' '}
                          · Unread
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}

export default NotificationBell
