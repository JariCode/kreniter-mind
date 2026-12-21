import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import {
  checkNotifications,
  getNotifications,
  markAllNotificationsRead,
  markNotificationsRead,
} from '../../api/notifications'
import {
  getDesktopPermission,
  requestDesktopPermission,
  showDesktopNotification,
} from '../../notifications/desktopNotifications'
import { useSettings } from '../Settings/useSettings'
import { NotificationsContext } from './notificationsContext'

// How often an open tab asks the server for due notifications. A tab in
// the background is throttled by the browser to about this anyway.
const CHECK_INTERVAL_MS = 60000

// The view a notification opens
const VIEW_BY_TYPE = {
  taskDue: 'tasks',
  eventStart: 'calendar',
  longTimer: 'time',
}

const SYNC_CHANNEL_NAME = 'notifications-sync'

// While notifications are on: asks the server about once a minute which
// notifications are due, shows the ones it returns as desktop notifications
// (when allowed) and keeps the list in the header up to date.
//
// Nothing is kept in the browser. The server creates each notification once
// (unique per user and key), so only the tab whose check created it shows
// it; other tabs, a reloaded page and other devices only see it in the
// list, which is read from the server.
function NotificationsProvider({ children }) {
  const { notificationSettings } = useSettings()
  const enabled = notificationSettings.enabled

  const [notifications, setNotifications] = useState([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [listError, setListError] = useState('')
  const [permission, setPermission] = useState(getDesktopPermission)

  const enabledRef = useRef(enabled)
  const checkingRef = useRef(false)
  const channelRef = useRef(null)
  // Set by the Dashboard, which owns the active view
  const navigateRef = useRef(null)
  // Grows at the start of every list read and every change the user makes
  // (marking read). A read only shows its result when nothing newer has
  // started meanwhile, so a stale list cannot mark read items unread again.
  const changeCountRef = useRef(0)
  // Grows whenever the user marks notifications read. An unread count from
  // the server is only shown when no marking has started since it was
  // asked for, so an older count cannot replace a newer one.
  const markCountRef = useRef(0)

  useEffect(() => {
    enabledRef.current = enabled
  }, [enabled])

  const setNavigateHandler = useCallback((handler) => {
    navigateRef.current = handler
  }, [])

  const openNotificationTarget = useCallback((notification) => {
    const view = VIEW_BY_TYPE[notification.type]

    if (view) {
      navigateRef.current?.(view)
    }
  }, [])

  const broadcastChanged = useCallback(() => {
    channelRef.current?.postMessage('changed')
  }, [])

  const loadNotifications = useCallback(async () => {
    const readCount = ++changeCountRef.current
    const marks = markCountRef.current

    try {
      const result = await getNotifications()

      if (changeCountRef.current !== readCount) {
        return
      }

      setNotifications(result.notifications)

      if (markCountRef.current === marks) {
        setUnreadCount(result.unreadCount)
      }

      setListError('')
    } catch (error) {
      console.error('Failed to load notifications:', error)

      if (changeCountRef.current === readCount) {
        setListError('Notifications could not be loaded.')
      }
    }
  }, [])

  const markRead = useCallback(
    async (ids) => {
      changeCountRef.current += 1
      const marks = ++markCountRef.current

      const readAt = new Date().toISOString()
      const idSet = new Set(ids)

      setNotifications((current) =>
        current.map((item) =>
          idSet.has(item._id) && !item.readAt ? { ...item, readAt } : item
        )
      )

      try {
        const result = await markNotificationsRead(ids)

        if (markCountRef.current === marks) {
          setUnreadCount(result.unreadCount)
        }

        broadcastChanged()
      } catch (error) {
        console.error('Failed to mark notifications read:', error)
        loadNotifications()
      }
    },
    [broadcastChanged, loadNotifications]
  )

  const markAllRead = useCallback(async () => {
    changeCountRef.current += 1
    const marks = ++markCountRef.current

    const readAt = new Date().toISOString()

    setNotifications((current) =>
      current.map((item) => (item.readAt ? item : { ...item, readAt }))
    )
    setUnreadCount(0)

    try {
      const result = await markAllNotificationsRead()

      if (markCountRef.current === marks) {
        setUnreadCount(result.unreadCount)
      }

      broadcastChanged()
    } catch (error) {
      console.error('Failed to mark notifications read:', error)
      loadNotifications()
    }
  }, [broadcastChanged, loadNotifications])

  // Asks the server for due notifications and shows those created now
  const runCheck = useCallback(async () => {
    if (!enabledRef.current || checkingRef.current) {
      return
    }

    checkingRef.current = true
    const marks = markCountRef.current

    try {
      const { created, unreadCount: nextUnreadCount } =
        await checkNotifications()

      // Turned off while the check was on its way
      if (!enabledRef.current) {
        return
      }

      // Counted before a marking the user made meanwhile
      if (markCountRef.current === marks) {
        setUnreadCount(nextUnreadCount)
      }

      if (created.length === 0) {
        return
      }

      setNotifications((current) => [
        ...[...created].reverse(),
        ...current.filter(
          (item) => !created.some((newItem) => newItem._id === item._id)
        ),
      ])

      for (const notification of created) {
        showDesktopNotification({
          title: notification.title,
          body: notification.body,
          tag: notification.key,
          onClick: () => {
            openNotificationTarget(notification)
            markRead([notification._id])
          },
        })
      }

      broadcastChanged()
    } catch (error) {
      // Tried again at the next check
      console.error('Failed to check notifications:', error)
    } finally {
      checkingRef.current = false
    }
  }, [broadcastChanged, markRead, openNotificationTarget])

  // While on: load the list, check now, then about once a minute and
  // whenever the tab comes back into view
  useEffect(() => {
    if (!enabled) {
      return
    }

    let cancelled = false
    const readCount = ++changeCountRef.current
    const marks = markCountRef.current

    getNotifications()
      .then((result) => {
        if (!cancelled && changeCountRef.current === readCount) {
          setNotifications(result.notifications)

          if (markCountRef.current === marks) {
            setUnreadCount(result.unreadCount)
          }

          setListError('')
        }
      })
      .catch((error) => {
        console.error('Failed to load notifications:', error)

        if (!cancelled && changeCountRef.current === readCount) {
          setListError('Notifications could not be loaded.')
        }
      })

    // The first check at once, the rest on the interval
    const firstCheck = window.setTimeout(runCheck, 0)
    const interval = window.setInterval(runCheck, CHECK_INTERVAL_MS)

    function handleVisibilityChange() {
      if (document.visibilityState === 'visible') {
        runCheck()
      }
    }

    document.addEventListener('visibilitychange', handleVisibilityChange)

    return () => {
      cancelled = true
      window.clearTimeout(firstCheck)
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [enabled, runCheck])

  // Other tabs of the same browser: reload the list when one of them
  // created or read notifications. Nothing is stored by this.
  useEffect(() => {
    if (!enabled || typeof BroadcastChannel === 'undefined') {
      return
    }

    const channel = new BroadcastChannel(SYNC_CHANNEL_NAME)

    channelRef.current = channel
    channel.onmessage = () => {
      loadNotifications()
    }

    return () => {
      channel.close()
      channelRef.current = null
    }
  }, [enabled, loadNotifications])

  // The permission can change in the browser's site settings at any time
  useEffect(() => {
    function refreshPermission() {
      setPermission(getDesktopPermission())
    }

    window.addEventListener('focus', refreshPermission)
    document.addEventListener('visibilitychange', refreshPermission)

    let permissionStatus = null
    let cancelled = false

    navigator.permissions
      ?.query({ name: 'notifications' })
      .then((status) => {
        if (cancelled) {
          return
        }

        permissionStatus = status
        status.onchange = refreshPermission
      })
      .catch(() => {
        // Not supported here; focus and visibility still cover it
      })

    return () => {
      cancelled = true
      window.removeEventListener('focus', refreshPermission)
      document.removeEventListener('visibilitychange', refreshPermission)

      if (permissionStatus) {
        permissionStatus.onchange = null
      }
    }
  }, [])

  // Must be called from a click: browsers ask only then
  const requestPermission = useCallback(async () => {
    const result = await requestDesktopPermission()

    setPermission(result)

    return result
  }, [])

  const value = useMemo(
    () => ({
      enabled,
      notifications,
      unreadCount,
      listError,
      permission,
      requestPermission,
      markRead,
      markAllRead,
      openNotificationTarget,
      setNavigateHandler,
    }),
    [
      enabled,
      notifications,
      unreadCount,
      listError,
      permission,
      requestPermission,
      markRead,
      markAllRead,
      openNotificationTarget,
      setNavigateHandler,
    ]
  )

  return (
    <NotificationsContext.Provider value={value}>
      {children}
    </NotificationsContext.Provider>
  )
}

export default NotificationsProvider
