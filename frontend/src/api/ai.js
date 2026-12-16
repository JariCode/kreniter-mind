import {
  apiRequest,
  apiRequestBlob,
} from './api'

export function getConversations() {
  return apiRequest('/ai/conversations')
}

export function getConversation(conversationId) {
  return apiRequest(`/ai/conversations/${conversationId}`)
}

export function createConversation(projectId = null) {
  return apiRequest('/ai/conversations', {
    method: 'POST',
    body: JSON.stringify({ projectId }),
  })
}

export function sendMessage(conversationId, content, file = null) {
  return apiRequest(
    `/ai/conversations/${conversationId}/messages`,
    {
      method: 'POST',
      body: JSON.stringify({
        content,
        file,
      }),
    }
  )
}

export function transcribeAudio(audio) {
  return apiRequest('/ai/transcribe', {
    method: 'POST',
    body: JSON.stringify({ audio }),
  })
}

export function generateSpeech(text) {
  return apiRequestBlob('/ai/speech', {
    method: 'POST',
    body: JSON.stringify({ text }),
  })
}

// A short sample of a voice, for choosing one in Settings
export function generateVoiceSample(voice) {
  return apiRequestBlob('/ai/speech/sample', {
    method: 'POST',
    body: JSON.stringify({ voice }),
  })
}

export function generateImage(prompt) {
  return apiRequest('/ai/image', {
    method: 'POST',
    body: JSON.stringify({ prompt }),
  })
}

// A file kept with a conversation message: an attachment or a generated
// image
export function downloadAttachment(attachmentId) {
  return apiRequestBlob(`/ai-attachments/${attachmentId}/download`)
}

export function deleteConversation(conversationId) {
  return apiRequest(
    `/ai/conversations/${conversationId}`,
    {
      method: 'DELETE',
    }
  )
}

export function confirmAction(actionId) {
  return apiRequest(`/ai/actions/${actionId}/confirm`, {
    method: 'POST',
  })
}

export function cancelAction(actionId) {
  return apiRequest(`/ai/actions/${actionId}/cancel`, {
    method: 'POST',
  })
}