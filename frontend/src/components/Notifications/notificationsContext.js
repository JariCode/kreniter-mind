import { createContext } from 'react'

// Holds the notification list and the desktop permission. Provided by
// NotificationsProvider and read through useNotifications.
export const NotificationsContext = createContext(null)
