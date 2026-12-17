const {
  MAX_BLOB_BYTES,
  readBlob,
  streamBlobs,
} = require('./gitRepositoryCache')

// Reading a repository clone (gitRepositoryCache.js): listing, finding and
// searching files and reading one. Shared by the Coding AI's tools
// (codingTools.js) and the Coding AI page's file browser
// (codingRepoRoutes.js), so both read the same clone with the same limits.
// A path is always looked up in the clone's file index, never passed to
// git or to the file system, and a file over 1 MB (not in the clone) is
// never asked from git.

const MAX_PATH_CHARS = 1000

const MAX_LIST_ENTRIES = 500
const MAX_FIND_RESULTS = 100
const MAX_SEARCH_RESULTS = 30
const DEFAULT_SEARCH_RESULTS = 20
const MAX_MATCHES_PER_FILE = 5
const MAX_SEARCH_LINE_CHARS = 300
const MAX_SEARCH_QUERY_CHARS = 200
const SEARCH_TIMEOUT_MS = 15 * 1000
const MAX_SEARCH_SCAN_BYTES = 100 * 1024 * 1024

class BrowseError extends Error {
  // status: the HTTP status the file browser answers with
  constructor(message, status = 400) {
    super(message)
    this.name = 'BrowseError'
    this.status = status
  }
}

// Reads a path. Returns the path without leading "./" and trailing "/",
// '' for the repository root, or null if it is not a plain relative path.
function normalizePath(value, { allowRoot = false } = {}) {
  if (value === null || value === undefined) {
    return allowRoot ? '' : null
  }

  if (typeof value !== 'string' || value.length > MAX_PATH_CHARS) {
    return null
  }

  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f]/.test(value) || value.startsWith('/')) {
    return null
  }

  const trimmed = value.replace(/^(\.\/)+/, '').replace(/\/+$/, '')

  if (!trimmed) {
    return allowRoot ? '' : null
  }

  const segments = trimmed.split('/')

  if (segments.some((segment) => !segment || segment === '.' || segment === '..')) {
    return null
  }

  return trimmed
}

function isBinary(buffer) {
  return buffer.subarray(0, 8000).includes(0)
}

// One file as the model and the page see it
function describeEntry(file) {
  if (file.kind === 'submodule') {
    return { path: file.path, type: 'submodule' }
  }

  if (file.kind === 'symlink') {
    return { path: file.path, type: 'symlink' }
  }

  return file.tooLarge
    ? { path: file.path, type: 'file', size: file.size ?? 'over 1 MB', contentAvailable: false }
    : { path: file.path, type: 'file', size: file.size }
}

function repositorySummary(handle) {
  const { files, truncated } = handle.index

  return {
    repository: handle.repository.fullName,
    url: `https://github.com/${handle.repository.fullName}`,
    defaultBranch: handle.defaultBranch,
    commit: handle.commit,
    fileCount: files.length,
    filesOver1MB: files.filter((file) => file.tooLarge).length,
    fileListTruncated: truncated,
  }
}

// A directory's entries. Without recursive, only its own entries, with
// each subdirectory's file count.
function listDirectory(handle, rawPath, { recursive = false, limit = MAX_LIST_ENTRIES } = {}) {
  const directory = normalizePath(rawPath, { allowRoot: true })

  if (directory === null) {
    throw new BrowseError('Invalid path')
  }

  const prefix = directory ? `${directory}/` : ''
  const inside = handle.index.files.filter((file) =>
    file.path.startsWith(prefix)
  )

  if (directory && inside.length === 0) {
    if (handle.index.byPath.has(directory)) {
      throw new BrowseError(`${directory} is a file, not a directory. Use read_file.`)
    }

    throw new BrowseError('Directory not found', 404)
  }

  let entries

  if (recursive) {
    entries = inside.map(describeEntry)
  } else {
    const directories = new Map()
    entries = []

    for (const file of inside) {
      const rest = file.path.slice(prefix.length)
      const slash = rest.indexOf('/')

      if (slash === -1) {
        entries.push(describeEntry(file))
      } else {
        const name = `${prefix}${rest.slice(0, slash)}`
        directories.set(name, (directories.get(name) || 0) + 1)
      }
    }

    entries = [
      ...[...directories].map(([name, fileCount]) => ({
        path: name,
        type: 'directory',
        fileCount,
      })),
      ...entries,
    ]
  }

  return {
    path: directory || '/',
    entries: entries.slice(0, limit),
    truncated: entries.length > limit,
    totalEntries: entries.length,
  }
}

function globToRegExp(pattern) {
  const source = pattern
    .split('')
    .map((char) => {
      if (char === '*') {
        return '[^/]*'
      }

      if (char === '?') {
        return '[^/]'
      }

      return char.replace(/[.+^${}()|[\]\\]/g, '\\$&')
    })
    .join('')

  return new RegExp(`(^|/)${source}$`, 'i')
}

// Files by name or path: a plain text matches any part of the path, a
// pattern with * or ? the end of it
function findFiles(handle, rawQuery) {
  const query = typeof rawQuery === 'string' ? rawQuery.trim() : ''

  if (!query || query.length > MAX_PATH_CHARS) {
    throw new BrowseError('Invalid query')
  }

  let matches

  if (/[*?]/.test(query)) {
    const pattern = globToRegExp(query)
    matches = handle.index.files.filter((file) => pattern.test(file.path))
  } else {
    const needle = query.toLowerCase()
    matches = handle.index.files.filter((file) =>
      file.path.toLowerCase().includes(needle)
    )
  }

  return {
    query,
    files: matches.slice(0, MAX_FIND_RESULTS).map(describeEntry),
    truncated: matches.length > MAX_FIND_RESULTS,
    totalMatches: matches.length,
  }
}

// Plain text search over the files in the clone (1 MB or less, not
// binary)
async function searchText(handle, { query, path, caseSensitive, maxResults }) {
  if (
    typeof query !== 'string' ||
    !query.trim() ||
    query.length > MAX_SEARCH_QUERY_CHARS ||
    query.includes('\n')
  ) {
    throw new BrowseError(
      `Give a search text of 1-${MAX_SEARCH_QUERY_CHARS} characters on one line`
    )
  }

  const directory = normalizePath(path, { allowRoot: true })

  if (directory === null) {
    throw new BrowseError('Invalid path')
  }

  const limit = Math.min(
    Number.isInteger(maxResults) && maxResults > 0
      ? maxResults
      : DEFAULT_SEARCH_RESULTS,
    MAX_SEARCH_RESULTS
  )

  const exactCase = caseSensitive === true
  const needle = exactCase ? query : query.toLowerCase()
  const prefix = directory ? `${directory}/` : ''

  const candidates = handle.index.files.filter(
    (file) =>
      file.kind === 'file' &&
      !file.tooLarge &&
      (!directory || file.path === directory || file.path.startsWith(prefix))
  )

  const pathsByObject = new Map()

  for (const file of candidates) {
    if (!pathsByObject.has(file.objectId)) {
      pathsByObject.set(file.objectId, [])
    }

    pathsByObject.get(file.objectId).push(file.path)
  }

  const results = []
  let filesSearched = 0
  let scannedBytes = 0
  let complete = true

  await streamBlobs(
    handle,
    [...pathsByObject.keys()],
    (objectId, buffer) => {
      filesSearched += 1
      scannedBytes += buffer.length

      if (!isBinary(buffer)) {
        const text = buffer.toString('utf8')
        const haystack = exactCase ? text : text.toLowerCase()

        if (haystack.includes(needle)) {
          const lines = text.split('\n')

          for (const filePath of pathsByObject.get(objectId)) {
            let matchesInFile = 0

            for (let index = 0; index < lines.length; index += 1) {
              const line = exactCase ? lines[index] : lines[index].toLowerCase()

              if (!line.includes(needle)) {
                continue
              }

              results.push({
                path: filePath,
                line: index + 1,
                text: lines[index].trim().slice(0, MAX_SEARCH_LINE_CHARS),
              })

              matchesInFile += 1

              if (matchesInFile >= MAX_MATCHES_PER_FILE || results.length >= limit) {
                break
              }
            }

            if (results.length >= limit) {
              break
            }
          }
        }
      }

      if (results.length >= limit || scannedBytes > MAX_SEARCH_SCAN_BYTES) {
        complete = false
        return false
      }

      return true
    },
    { timeoutMs: SEARCH_TIMEOUT_MS }
  )

  if (filesSearched < pathsByObject.size) {
    complete = false
  }

  return {
    query,
    caseSensitive: exactCase,
    path: directory || '/',
    results,
    filesSearched,
    complete,
  }
}

// Splits text into lines; a final newline does not start another line
function splitLines(text) {
  const lines = text.split('\n')

  if (lines.length > 1 && lines[lines.length - 1] === '') {
    lines.pop()
  }

  return lines
}

// Reads one text file of the clone: { file, text, lines, endsWithNewline }.
// Throws BrowseError for anything that cannot be read as text.
async function readTextFile(handle, rawPath) {
  const filePath = normalizePath(rawPath)

  if (filePath === null) {
    throw new BrowseError('Invalid path')
  }

  const file = handle.index.byPath.get(filePath)

  if (!file) {
    throw new BrowseError(
      'File not found. Use find_files or list_files to find the right path.',
      404
    )
  }

  if (file.kind === 'submodule') {
    throw new BrowseError(
      'This is a submodule: its content is in another repository and is not available.',
      422
    )
  }

  if (file.kind === 'symlink') {
    throw new BrowseError('This is a symbolic link; symbolic links are not followed.', 422)
  }

  // Checked from the index before git is asked anything: a file over 1 MB
  // is not in the clone, and git must not fetch it
  if (file.tooLarge) {
    const error = new BrowseError('The file is over 1 MB; its content is not available.', 422)
    error.reason = 'tooLarge'
    throw error
  }

  const buffer = await readBlob(handle, file.objectId)

  if (buffer.length > MAX_BLOB_BYTES) {
    const error = new BrowseError('The file is over 1 MB; its content is not available.', 422)
    error.reason = 'tooLarge'
    throw error
  }

  if (isBinary(buffer)) {
    const error = new BrowseError('This is a binary file; only text files can be read.', 422)
    error.reason = 'binary'
    throw error
  }

  const text = buffer.toString('utf8')

  return {
    file,
    text,
    lines: splitLines(text),
    endsWithNewline: text.endsWith('\n'),
  }
}

module.exports = {
  BrowseError,
  MAX_PATH_CHARS,
  normalizePath,
  isBinary,
  describeEntry,
  repositorySummary,
  listDirectory,
  findFiles,
  searchText,
  readTextFile,
  splitLines,
}
