import { apiRequest, apiRequestBlob } from './api'

export function getDataSummary() {
  return apiRequest('/data/summary')
}

export function downloadDataExport() {
  return apiRequestBlob('/data/export')
}

export function deleteAppData() {
  return apiRequest('/data', {
    method: 'DELETE',
  })
}
