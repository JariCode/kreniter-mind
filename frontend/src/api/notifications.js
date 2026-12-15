import { apiRequest } from './api'

// The latest notifications and the unread count, for the header list
export function getNotifications() {
  return apiRequest('/notifications')
}

// Creates the notifications that are due now. Returns { created,
// unreadCount }: created holds only the ones this call made, so another
// tab never shows the same notification again.
export function checkNotifications() {
  return apiRequest('/notifications/check', { method: 'POST' })
}

export function markNotificationsRead(ids) {
  return apiRequest('/notifications/read', {
    method: 'PATCH',
    body: JSON.stringify({ ids }),
  })
}

export function markAllNotificationsRead() {
  return apiRequest('/notifications/read', {
    method: 'PATCH',
    body: JSON.stringify({ all: true }),
  })
}
