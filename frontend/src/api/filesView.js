import { apiRequest } from './api'

export function getFilesView() {
  return apiRequest('/files-view')
}

export function saveFilesView(selectedProjectId) {
  return apiRequest('/files-view', {
    method: 'PUT',
    body: JSON.stringify({ selectedProjectId }),
  })
}
