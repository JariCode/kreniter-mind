import { apiRequest } from './api'

export function getCalendarView() {
  return apiRequest('/calendar-view')
}

export function saveCalendarView(view) {
  return apiRequest('/calendar-view', {
    method: 'PUT',
    body: JSON.stringify({ view }),
  })
}
