import { apiRequest } from './api'

export function getBoardColumns() {
  return apiRequest('/board-columns')
}

export function createBoardColumn(column) {
  return apiRequest('/board-columns', {
    method: 'POST',
    body: JSON.stringify(column),
  })
}

export function createDefaultBoardColumns(projectId) {
  return apiRequest('/board-columns/defaults', {
    method: 'POST',
    body: JSON.stringify({ projectId }),
  })
}

export function updateBoardColumn(id, column) {
  return apiRequest(`/board-columns/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(column),
  })
}

export function saveBoardColumnOrder(projectId, columnIds) {
  return apiRequest('/board-columns/order', {
    method: 'PUT',
    body: JSON.stringify({ projectId, columnIds }),
  })
}

export function deleteBoardColumn(id, moveTo) {
  const query = moveTo
    ? `?moveTo=${encodeURIComponent(moveTo)}`
    : ''

  return apiRequest(`/board-columns/${id}${query}`, {
    method: 'DELETE',
  })
}
