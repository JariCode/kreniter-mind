const {
  BrowseError,
  normalizePath,
  readTextFile,
} = require('./repositoryBrowser')

// Checks a unified diff the Coding AI suggested against the repository
// clone, and rewrites it so `git apply` accepts it. Models often get the
// line numbers of @@ headers wrong; here each hunk is found by its context
// and removed lines in the real file, and the headers are computed again.
// Only reads files (repositoryBrowser.js, the same limits as the tools):
// nothing is written, and git is not run.

const MAX_DIFF_CHARS = 200 * 1024
const MAX_FILES = 20
const MAX_HUNKS = 200
// Unchanged lines around each change in the rewritten diff
const CONTEXT_LINES = 3

function cleanDiffPath(raw) {
  // "a/src/app.js\t2024-01-01 ..." -> "src/app.js"
  const value = raw.split('\t')[0].trim().replace(/^"(.*)"$/, '$1')

  if (value === '/dev/null') {
    return { path: null }
  }

  const path = normalizePath(value.replace(/^[ab]\//, ''))

  return path === null ? { error: true } : { path }
}

function parseHunkHeader(line) {
  const match = line.match(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/)

  return match ? { oldStart: Number(match[1]) } : { oldStart: null }
}

// Reads a unified diff into files and hunks. Returns { files } or
// { error }.
function parseUnifiedDiff(text) {
  const lines = text.replace(/\r\n/g, '\n').split('\n')
  const files = []
  let file = null
  let hunk = null

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]
    const next = lines[index + 1] || ''

    // A file header: "--- old" followed by "+++ new". Checked first, so
    // it also ends a hunk.
    if (line.startsWith('--- ') && next.startsWith('+++ ')) {
      const oldPath = cleanDiffPath(line.slice(4))
      const newPath = cleanDiffPath(next.slice(4))

      if (oldPath.error || newPath.error || (!oldPath.path && !newPath.path)) {
        return { error: `Invalid file path in "${line.slice(0, 120)}"` }
      }

      file = { oldPath: oldPath.path, newPath: newPath.path, hunks: [] }
      files.push(file)
      hunk = null
      index += 1
      continue
    }

    if (line.startsWith('@@')) {
      if (!file) {
        return { error: 'A hunk (@@) comes before any file header (--- / +++)' }
      }

      hunk = { ...parseHunkHeader(line), lines: [] }
      file.hunks.push(hunk)
      continue
    }

    if (!hunk) {
      // diff --git, index, mode lines and text around the diff
      continue
    }

    if (line.startsWith('\\')) {
      // "\ No newline at end of file": recomputed from the real file
      continue
    }

    if (line.startsWith('+')) {
      hunk.lines.push({ type: 'add', text: line.slice(1) })
    } else if (line.startsWith('-')) {
      hunk.lines.push({ type: 'remove', text: line.slice(1) })
    } else if (line.startsWith(' ')) {
      hunk.lines.push({ type: 'context', text: line.slice(1) })
    } else if (line === '') {
      // Models often drop the space of an empty context line. Marked, so
      // blank lines that only end the diff are dropped below.
      hunk.lines.push({ type: 'context', text: '', blank: true })
    } else {
      hunk = null
    }
  }

  // Blank lines at the end of a hunk are the gap before the next header or
  // the text after the diff, not context
  for (const item of files) {
    for (const entry of item.hunks) {
      while (entry.lines.length > 0 && entry.lines[entry.lines.length - 1].blank) {
        entry.lines.pop()
      }
    }
  }

  if (files.length === 0) {
    return { error: 'No file changes found. A diff needs --- a/path and +++ b/path lines.' }
  }

  if (files.length > MAX_FILES) {
    return { error: `At most ${MAX_FILES} files in one diff` }
  }

  const hunkCount = files.reduce((sum, item) => sum + item.hunks.length, 0)

  if (hunkCount > MAX_HUNKS) {
    return { error: `At most ${MAX_HUNKS} hunks in one diff` }
  }

  for (const item of files) {
    item.hunks = item.hunks.filter((entry) => entry.lines.length > 0)

    if (item.hunks.length === 0) {
      return { error: `No changes for ${item.newPath || item.oldPath}` }
    }
  }

  return { files }
}

const sameExact = (a, b) => a === b
const sameLoose = (a, b) => a.trimEnd() === b.trimEnd()

// Positions (0-based) at or after `from` where `block` is in `fileLines`
function findBlock(fileLines, block, from, same) {
  const positions = []

  for (let start = from; start + block.length <= fileLines.length; start += 1) {
    let found = true

    for (let offset = 0; offset < block.length; offset += 1) {
      if (!same(fileLines[start + offset], block[offset])) {
        found = false
        break
      }
    }

    if (found) {
      positions.push(start)
    }
  }

  return positions
}

function closestTo(positions, claimed) {
  if (claimed === null) {
    return positions[0]
  }

  return positions.reduce((best, position) =>
    Math.abs(position - (claimed - 1)) < Math.abs(best - (claimed - 1))
      ? position
      : best
  )
}

// Writes one hunk with correct header counts. noNewlineAtEnd: the file has
// no final newline and the hunk reaches the end of the file.
function formatHunk(rawLines, oldStart, oldLength, newStart, newLength, noNewlineAtEnd) {
  let lines = rawLines

  if (noNewlineAtEnd) {
    // The file's last line has no newline. If lines are added after it,
    // it gets one on the new side: shown as removed and added again.
    const lastOld = lines.findLastIndex((line) => line.type !== 'add')

    if (lastOld >= 0 && lines[lastOld].type === 'context' && lastOld < lines.length - 1) {
      lines = [
        ...lines.slice(0, lastOld),
        { type: 'remove', text: lines[lastOld].text },
        { type: 'add', text: lines[lastOld].text },
        ...lines.slice(lastOld + 1),
      ]
    }
  }

  const header = `@@ -${oldStart},${oldLength} +${newStart},${newLength} @@`
  const body = lines.map((line) => {
    const prefix = line.type === 'add' ? '+' : line.type === 'remove' ? '-' : ' '

    return `${prefix}${line.text}`
  })

  if (noNewlineAtEnd) {
    let lastOld = -1
    let lastNew = -1

    lines.forEach((line, index) => {
      if (line.type !== 'add') lastOld = index
      if (line.type !== 'remove') lastNew = index
    })

    const marker = '\\ No newline at end of file'
    // Inserted from the end, so the indexes stay right
    const markerAfter = [...new Set([lastOld, lastNew])]
      .filter((index) => index >= 0)
      .sort((a, b) => b - a)

    for (const index of markerAfter) {
      body.splice(index + 1, 0, marker)
    }
  }

  return [header, ...body].join('\n')
}

async function checkFile(handle, file) {
  const displayPath = file.newPath || file.oldPath
  const result = { path: displayPath, hunks: file.hunks.length, matchedHunks: 0 }

  // A new file
  if (!file.oldPath) {
    if (handle.index.byPath.has(file.newPath)) {
      return { ...result, status: 'mismatch', message: 'The file already exists' }
    }

    if (file.hunks.some((hunk) => hunk.lines.some((line) => line.type !== 'add'))) {
      return { ...result, status: 'mismatch', message: 'A new file can only have added lines' }
    }

    const added = file.hunks.flatMap((hunk) => hunk.lines)
    const text = [
      `diff --git a/${file.newPath} b/${file.newPath}`,
      'new file mode 100644',
      '--- /dev/null',
      `+++ b/${file.newPath}`,
      formatHunk(added, 0, 0, 1, added.length, false),
    ].join('\n')

    return { ...result, status: 'ok', matchedHunks: file.hunks.length, text }
  }

  let read

  try {
    read = await readTextFile(handle, file.oldPath)
  } catch (error) {
    if (error instanceof BrowseError) {
      return {
        ...result,
        status: error.status === 404 ? 'not_found' : error.reason || 'invalid',
        message: error.message,
      }
    }

    throw error
  }

  const fileLines = read.lines.length === 1 && read.lines[0] === '' ? [] : read.lines
  // Each hunk where it is in the file: { position (0-based), oldLength,
  // lines }, in file order
  const located = []
  let cursor = 0

  for (const hunk of file.hunks) {
    const oldBlock = hunk.lines.filter((line) => line.type !== 'add')
    let position

    if (oldBlock.length === 0) {
      // Only added lines, no context: "@@ -N,0" inserts after line N
      if (hunk.oldStart === null || hunk.oldStart > fileLines.length || hunk.oldStart < cursor) {
        return { ...result, status: 'mismatch', message: 'A hunk without context lines cannot be placed' }
      }

      position = hunk.oldStart
    } else {
      const texts = oldBlock.map((line) => line.text)
      let positions = findBlock(fileLines, texts, cursor, sameExact)

      if (positions.length === 0) {
        positions = findBlock(fileLines, texts, cursor, sameLoose)
      }

      if (positions.length === 0) {
        return {
          ...result,
          status: 'mismatch',
          message: `Hunk ${result.matchedHunks + 1} does not match the file: its context or removed lines are not in it`,
        }
      }

      position = closestTo(positions, hunk.oldStart)

      // Context and removed lines exactly as they are in the file
      let offset = 0

      for (const line of hunk.lines) {
        if (line.type !== 'add') {
          line.text = fileLines[position + offset]
          offset += 1
        }
      }
    }

    located.push({
      position,
      oldLength: oldBlock.length,
      lines: hunk.lines.map(({ type, text }) => ({ type, text })),
    })
    cursor = position + oldBlock.length
    result.matchedHunks += 1
  }

  if (!file.newPath) {
    // A deletion must remove the whole file and add nothing
    const removesAll =
      located.length === 1 &&
      located[0].position === 0 &&
      located[0].oldLength === fileLines.length &&
      located[0].lines.every((line) => line.type === 'remove')

    if (!removesAll) {
      return { ...result, status: 'mismatch', message: 'Deleting a file must remove all of its lines' }
    }
  }

  // git apply takes a hunk without trailing context to be at the end of
  // the file, and one without leading context at the start. Models often
  // give one-sided or no context, so every hunk gets up to CONTEXT_LINES
  // lines from the file on both sides, and hunks that would touch are
  // merged, as diff does.
  const merged = []

  for (const hunk of located) {
    const previous = merged[merged.length - 1]
    const previousEnd = previous ? previous.position + previous.oldLength : 0

    if (previous && hunk.position - previousEnd <= CONTEXT_LINES * 2) {
      for (let index = previousEnd; index < hunk.position; index += 1) {
        previous.lines.push({ type: 'context', text: fileLines[index] })
      }

      previous.lines.push(...hunk.lines)
      previous.oldLength = hunk.position + hunk.oldLength - previous.position
    } else {
      merged.push({ ...hunk, lines: [...hunk.lines] })
    }
  }

  merged.forEach((hunk, index) => {
    const previousEnd = index > 0 ? merged[index - 1].position + merged[index - 1].oldLength : 0
    const end = hunk.position + hunk.oldLength
    const nextStart = index + 1 < merged.length ? merged[index + 1].position : fileLines.length
    // Topped up to CONTEXT_LINES on each side, so neighbours (over
    // 2 * CONTEXT_LINES apart) never overlap
    const contextRun = (lines) => {
      const run = lines.findIndex((line) => line.type !== 'context')
      return run === -1 ? lines.length : run
    }
    const leading = Math.min(
      Math.max(0, CONTEXT_LINES - contextRun(hunk.lines)),
      hunk.position - previousEnd
    )
    const trailing = Math.min(
      Math.max(0, CONTEXT_LINES - contextRun([...hunk.lines].reverse())),
      nextStart - end
    )

    hunk.lines = [
      ...fileLines.slice(hunk.position - leading, hunk.position).map((text) => ({ type: 'context', text })),
      ...hunk.lines,
      ...fileLines.slice(end, end + trailing).map((text) => ({ type: 'context', text })),
    ]
    hunk.position -= leading
    hunk.oldLength += leading + trailing
  })

  const hunkTexts = []
  let delta = 0

  for (const hunk of merged) {
    const { position, oldLength } = hunk
    const newLength = hunk.lines.filter((line) => line.type !== 'remove').length
    const reachesEnd = position + oldLength === fileLines.length
    const noNewlineAtEnd = !read.endsWithNewline && fileLines.length > 0 && reachesEnd

    hunkTexts.push(
      formatHunk(
        hunk.lines,
        oldLength === 0 ? position : position + 1,
        oldLength,
        newLength === 0 ? position + delta : position + delta + 1,
        newLength,
        noNewlineAtEnd
      )
    )

    delta += newLength - oldLength
  }

  const newPath = file.newPath
  const header = newPath
    ? [`diff --git a/${file.oldPath} b/${newPath}`, `--- a/${file.oldPath}`, `+++ b/${newPath}`]
    : [
        `diff --git a/${file.oldPath} b/${file.oldPath}`,
        'deleted file mode 100644',
        `--- a/${file.oldPath}`,
        '+++ /dev/null',
      ]

  return { ...result, status: 'ok', text: [...header, ...hunkTexts].join('\n') }
}

// Returns { applies, files: [{ path, status, message, hunks, matchedHunks }],
// patch } where patch is the rewritten diff when every file matches.
async function checkPatch(handle, diff) {
  if (typeof diff !== 'string' || !diff.trim()) {
    throw new BrowseError('The diff is empty')
  }

  if (diff.length > MAX_DIFF_CHARS) {
    throw new BrowseError(`The diff is longer than ${MAX_DIFF_CHARS / 1024} KB`)
  }

  const parsed = parseUnifiedDiff(diff)

  if (parsed.error) {
    return { applies: false, error: parsed.error, files: [], patch: null }
  }

  const files = []

  for (const file of parsed.files) {
    files.push(await checkFile(handle, file))
  }

  const applies = files.every((file) => file.status === 'ok')

  return {
    applies,
    files: files.map(({ text, ...file }) => file),
    patch: applies ? `${files.map((file) => file.text).join('\n')}\n` : null,
  }
}

module.exports = {
  MAX_DIFF_CHARS,
  checkPatch,
  parseUnifiedDiff,
}
