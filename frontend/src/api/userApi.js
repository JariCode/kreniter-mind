import { apiRequest } from './api'

// skipCache: true asks Clerk for a new token instead of a cached one
export async function getCurrentUser(getToken, { skipCache = false } = {}) {
  const token = await getToken(skipCache ? { skipCache: true } : undefined)

  return apiRequest('/users/me', {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })
}