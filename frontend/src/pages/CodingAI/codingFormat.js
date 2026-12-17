export function formatBytes(bytes) {
  if (typeof bytes !== 'number') {
    return ''
  }

  if (bytes < 1024) {
    return `${bytes} B`
  }

  if (bytes < 1024 * 1024) {
    return `${Math.round(bytes / 1024)} KB`
  }

  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export const shortCommit = (commit) => String(commit || '').slice(0, 7)

// "src/app.js:12-20", "src/app.js:12" or "src/app.js"
export function lineLabel(path, startLine, endLine) {
  if (!startLine) {
    return path
  }

  return endLine && endLine !== startLine
    ? `${path}:${startLine}-${endLine}`
    : `${path}:${startLine}`
}

// The file's page on GitHub at the exact commit, with the lines marked.
// Every path segment is encoded, so a file name cannot change the URL.
export function gitHubFileUrl(repository, commit, path, startLine, endLine) {
  const encodedPath = path.split('/').map(encodeURIComponent).join('/')
  const lines = startLine
    ? `#L${startLine}${endLine && endLine !== startLine ? `-L${endLine}` : ''}`
    : ''

  return `https://github.com/${repository}/blob/${commit}/${encodedPath}${lines}`
}
