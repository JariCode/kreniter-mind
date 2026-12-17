import { apiRequest } from './api'

// The Coding AI page's file browser. Everything is read on the server from
// the same clone the AI reads, with the same limits; the browser never
// asks GitHub itself.

const base = (projectId) =>
  `/coding-repo/projects/${encodeURIComponent(projectId)}`

// { summary, path, entries: [{ path, type, size, fileCount,
// contentAvailable }], truncated, commit, defaultBranch }
export function getRepoTree(projectId, path = '') {
  return apiRequest(
    `${base(projectId)}/tree?path=${encodeURIComponent(path)}`
  )
}

// Files by name or path; * and ? match patterns
export function findRepoFiles(projectId, query) {
  return apiRequest(`${base(projectId)}/find?q=${encodeURIComponent(query)}`)
}

// Plain text search: { results: [{ path, line, text }], complete }
export function searchRepo(projectId, { query, path = '', caseSensitive }) {
  const params = new URLSearchParams({
    q: query,
    path,
    caseSensitive: caseSensitive ? 'true' : 'false',
  })

  return apiRequest(`${base(projectId)}/search?${params}`)
}

// One whole text file: { path, size, lineCount, content, commit }
export function getRepoFile(projectId, path) {
  return apiRequest(`${base(projectId)}/file?path=${encodeURIComponent(path)}`)
}
