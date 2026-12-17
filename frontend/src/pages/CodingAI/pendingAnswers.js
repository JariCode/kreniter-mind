// Answers still on their way, by conversation id: { promise, controller }.
//
// Kept in this module, which lives as long as the app is open, and not in
// the Coding AI page: leaving the page (e.g. for the Dashboard) does not
// stop an answer, and on coming back the page shows it is still coming and
// then shows it. Only in memory, never in the browser's storage: a page
// reload forgets it (the answer is still saved on the server and shows up
// when the conversation is opened).
const pending = new Map()

export function trackPendingAnswer(conversationId, promise, controller) {
  const key = String(conversationId)
  const entry = { promise, controller }

  pending.set(key, entry)

  const forget = () => {
    if (pending.get(key) === entry) {
      pending.delete(key)
    }
  }

  promise.then(forget, forget)
}

export function getPendingAnswer(conversationId) {
  return pending.get(String(conversationId)) || null
}
