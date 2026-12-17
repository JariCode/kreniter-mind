import { apiRequest, apiRequestBlob } from './api'

// The user's projects, each with its repository and whether Coding AI can
// read it ({ supported, repository, reason })
export function getCodingProjects() {
  return apiRequest('/coding-ai/projects')
}

export function getCodingConversations(projectId) {
  return apiRequest(
    `/coding-ai/conversations?projectId=${encodeURIComponent(projectId)}`
  )
}

export function getCodingConversation(conversationId) {
  return apiRequest(`/coding-ai/conversations/${conversationId}`)
}

export function createCodingConversation(projectId) {
  return apiRequest('/coding-ai/conversations', {
    method: 'POST',
    body: JSON.stringify({ projectId }),
  })
}

// message: { content, references: [{ path, startLine, endLine }], files:
// [{ name, data (data URL), pasted }] }. signal stops waiting for the
// answer; the server then stops asking the AI and saves no answer.
export function sendCodingMessage(conversationId, message, { signal } = {}) {
  return apiRequest(`/coding-ai/conversations/${conversationId}/messages`, {
    method: 'POST',
    body: JSON.stringify(message),
    signal,
  })
}

// Checks a suggested diff against the repository: { applies, commit,
// files: [{ path, status, message }], patch, error }
export function checkCodingPatch(conversationId, diff) {
  return apiRequest(`/coding-ai/conversations/${conversationId}/patch`, {
    method: 'POST',
    body: JSON.stringify({ diff }),
  })
}

export function deleteCodingConversation(conversationId) {
  return apiRequest(`/coding-ai/conversations/${conversationId}`, {
    method: 'DELETE',
  })
}

export function downloadCodingAttachment(attachmentId) {
  return apiRequestBlob(`/coding-ai-attachments/${attachmentId}/download`)
}
