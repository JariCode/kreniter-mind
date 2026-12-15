// The only place that uses the browser's Notification API. The plain
// Notification constructor (no service worker) works the same in a browser
// tab and in an Electron window, so this file needs no changes there. In
// Electron the permission is already 'granted'.
//
// Nothing is stored: the permission lives in the browser and is read from
// Notification.permission every time.

export function isDesktopNotificationSupported() {
  return typeof window !== 'undefined' && 'Notification' in window
}

// 'granted', 'denied', 'default' (not asked yet) or 'unsupported'
export function getDesktopPermission() {
  if (!isDesktopNotificationSupported()) {
    return 'unsupported'
  }

  return Notification.permission
}

// Asks the user. Must be called from a click or another user action, or
// the browser refuses without asking. Returns the permission afterwards.
export async function requestDesktopPermission() {
  if (!isDesktopNotificationSupported()) {
    return 'unsupported'
  }

  if (Notification.permission !== 'default') {
    return Notification.permission
  }

  try {
    return await Notification.requestPermission()
  } catch (error) {
    console.error('Failed to ask for notification permission:', error)

    return Notification.permission
  }
}

// Shows one notification. tag is the notification's key, so the system also
// replaces rather than repeats one with the same key. Returns false when it
// could not be shown (no permission or not supported).
export function showDesktopNotification({ title, body, tag, onClick }) {
  if (getDesktopPermission() !== 'granted') {
    return false
  }

  try {
    const notification = new Notification(title, { body, tag })

    notification.onclick = () => {
      window.focus()
      notification.close()
      onClick?.()
    }

    return true
  } catch (error) {
    // Some browsers (e.g. Chrome on Android) allow notifications only
    // through a service worker
    console.error('Failed to show a notification:', error)

    return false
  }
}
