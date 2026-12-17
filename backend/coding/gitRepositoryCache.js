const { spawn } = require('child_process')
const crypto = require('crypto')
const fs = require('fs')
const os = require('os')
const path = require('path')
const { cloneUrlFor } = require('./githubRepository')

// Coding AI reads a public GitHub repository from a clone on this server's
// disk. A clone is:
// - bare (no working tree: no file of the repository is ever written out
//   as a file, so no checkout, no symlinks and no smudge filters),
// - shallow (--depth 1) of the default branch only, without tags,
// - partial (--filter=blob:limit=1m): the content of files over 1 MB is
//   not downloaded; they are still listed, by name.
// Git runs without a shell, with a minimal environment (none of the app's
// secrets), without system or user git config, hooks, credentials,
// submodules or LFS, and only over https to github.com.
//
// After the clone, git never touches the network again:
// 1. the tools only ask git for objects that are in the clone (missing
//    objects are found with `rev-list --missing=print`, which never
//    fetches), and look files up by object id, never by a path the model
//    gave;
// 2. every git command after the clone runs with protocol.allow=never, so
//    a lazy fetch of a missing object fails at once instead of downloading
//    it (works in git 2.39, the version on Render);
// 3. GIT_NO_LAZY_FETCH=1 turns lazy fetching off altogether in git 2.44
//    and newer.
//
// Clones are kept on the local disk, which Render empties on every restart
// and redeploy: the cache then starts empty, and the next question clones
// the repository again. The whole cache folder is also removed when the
// server starts (resetRepositoryCache).

const CACHE_DIR = path.join(os.tmpdir(), 'kreniter-coding')
const CLONES_DIR = path.join(CACHE_DIR, 'clones')
// An empty HOME for git, so it never reads a user's own files
const GIT_HOME_DIR = path.join(CACHE_DIR, 'home')

const MB = 1024 * 1024

// The largest clone kept: CODING_AI_MAX_REPO_MB, 150 MB by default. The
// clone is stopped as soon as its folder grows past this.
function maxRepositoryBytes() {
  const value = Number(process.env.CODING_AI_MAX_REPO_MB)

  return (Number.isFinite(value) && value > 0 ? value : 150) * MB
}

// Files over this are not downloaded (the partial clone filter) and never
// read
const MAX_BLOB_BYTES = 1 * MB
const CLONE_FILTER = 'blob:limit=1m'

const CLONE_TIMEOUT_MS = 90 * 1000
const LS_REMOTE_TIMEOUT_MS = 20 * 1000
const LOCAL_GIT_TIMEOUT_MS = 30 * 1000
const SIZE_CHECK_INTERVAL_MS = 500

// All clones together; the least recently used one goes first
const MAX_CACHE_BYTES = 500 * MB
// A clone nobody has used for this long is removed
const IDLE_CLONE_MS = 30 * 60 * 1000
const SWEEP_INTERVAL_MS = 5 * 60 * 1000

// A repository's current commit is asked from GitHub at most this often
const HEAD_CACHE_MS = 60 * 1000
// A repository that was too large, not found or failed is not tried again
// for this long
const FAILURE_CACHE_MS = 10 * 60 * 1000

const MAX_CONCURRENT_CLONES = 2

// The most files listed from one repository
const MAX_INDEX_ENTRIES = 100000

class RepositoryError extends Error {
  // code: not_found, empty, too_large, timeout, failed, unavailable
  constructor(code, message) {
    super(message)
    this.name = 'RepositoryError'
    this.code = code
  }
}

const ERROR_MESSAGES = {
  not_found:
    'The repository was not found, or it is not public. Coding AI reads only public GitHub repositories.',
  empty: 'The repository is empty.',
  too_large: () =>
    `The repository is larger than ${Math.round(
      maxRepositoryBytes() / MB
    )} MB, which is the largest repository Coding AI reads.`,
  timeout: 'Downloading the repository took too long. Try again later.',
  failed: 'Downloading the repository failed. Try again later.',
  unavailable: 'The repository could not be read. Try again.',
}

function repositoryError(code) {
  const message = ERROR_MESSAGES[code]

  return new RepositoryError(
    code,
    typeof message === 'function' ? message() : message
  )
}

// --- running git ---

const BASE_CONFIG = [
  '-c', 'core.hooksPath=/dev/null',
  '-c', 'core.fsmonitor=false',
  '-c', 'core.askPass=',
  '-c', 'credential.helper=',
  '-c', 'submodule.recurse=false',
  '-c', 'fetch.recurseSubmodules=false',
  '-c', 'filter.lfs.smudge=',
  '-c', 'filter.lfs.process=',
  '-c', 'filter.lfs.required=false',
]

// Only https, and only while cloning or asking for the current commit
const NETWORK_CONFIG = [
  '-c', 'protocol.allow=never',
  '-c', 'protocol.https.allow=always',
]

// No transport at all: a lazy fetch of a missing object fails at once
const OFFLINE_CONFIG = ['-c', 'protocol.allow=never']

// Passed on only so git can reach GitHub where the server must use a
// proxy; nothing else of the app's environment is given to git
const PROXY_VARIABLES = [
  'HTTPS_PROXY',
  'https_proxy',
  'HTTP_PROXY',
  'http_proxy',
  'NO_PROXY',
  'no_proxy',
]

function usesProxy() {
  return ['HTTPS_PROXY', 'https_proxy', 'HTTP_PROXY', 'http_proxy'].some(
    (name) => process.env[name]
  )
}

// A proxy URL with credentials needs basic authentication, which git
// otherwise takes from the user's git config (not read here)
function proxyConfig() {
  return usesProxy() ? ['-c', 'http.proxyAuthMethod=basic'] : []
}

function gitEnvironment() {
  const env = {
    PATH: process.env.PATH || '/usr/local/bin:/usr/bin:/bin',
    HOME: GIT_HOME_DIR,
    LC_ALL: 'C',
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_TERMINAL_PROMPT: '0',
    GIT_ASKPASS: '',
    SSH_ASKPASS: '',
    GIT_LFS_SKIP_SMUDGE: '1',
    GIT_NO_LAZY_FETCH: '1',
    GIT_OPTIONAL_LOCKS: '0',
  }

  for (const name of PROXY_VARIABLES) {
    if (process.env[name]) {
      env[name] = process.env[name]
    }
  }

  return env
}

class GitError extends Error {
  constructor(kind, stderr = '') {
    super(`git ${kind}`)
    this.name = 'GitError'
    // exit, timeout, output_too_large, killed, spawn
    this.kind = kind
    this.stderr = stderr
  }
}

// Kills git and every process it started (git clone runs helpers such as
// git-remote-https and index-pack)
function killProcessGroup(child) {
  try {
    process.kill(-child.pid, 'SIGKILL')
  } catch {
    try {
      child.kill('SIGKILL')
    } catch {
      // already gone
    }
  }
}

// Runs git with an argument list (never a shell). Resolves with stdout as
// a Buffer. options: network, cwd, timeoutMs, maxOutputBytes, input,
// onStart(child, stop) for watching a long-running command.
function runGit(args, options = {}) {
  const {
    network = false,
    cwd = CACHE_DIR,
    timeoutMs = LOCAL_GIT_TIMEOUT_MS,
    maxOutputBytes = 16 * MB,
    input = null,
    onStart = null,
  } = options

  return new Promise((resolve, reject) => {
    const child = spawn(
      'git',
      [
        ...BASE_CONFIG,
        ...(network
          ? [...NETWORK_CONFIG, ...proxyConfig()]
          : OFFLINE_CONFIG),
        ...args,
      ],
      {
        cwd,
        env: gitEnvironment(),
        stdio: ['pipe', 'pipe', 'pipe'],
        shell: false,
        detached: true,
        windowsHide: true,
      }
    )

    const chunks = []
    let outputBytes = 0
    let stderr = ''
    let failure = null
    let settled = false

    function stop(kind) {
      if (!failure) {
        failure = kind
      }

      killProcessGroup(child)
    }

    const timer = setTimeout(() => stop('timeout'), timeoutMs)

    child.stdout.on('data', (chunk) => {
      outputBytes += chunk.length

      if (outputBytes > maxOutputBytes) {
        stop('output_too_large')
        return
      }

      chunks.push(chunk)
    })

    child.stderr.on('data', (chunk) => {
      // Only the start is kept, for telling errors apart
      if (stderr.length < 4000) {
        stderr += chunk.toString('utf8')
      }
    })

    child.on('error', () => {
      if (!failure) {
        failure = 'spawn'
      }
    })

    child.on('close', (code) => {
      clearTimeout(timer)

      if (settled) {
        return
      }

      settled = true

      if (failure) {
        return reject(new GitError(failure, stderr))
      }

      if (code !== 0) {
        return reject(new GitError('exit', stderr))
      }

      resolve(Buffer.concat(chunks))
    })

    child.stdin.on('error', () => {
      // git closed its input early (e.g. killed); the close handler reports
    })

    if (input !== null) {
      child.stdin.end(input)
    } else {
      child.stdin.end()
    }

    if (onStart) {
      onStart(child, stop)
    }
  })
}

// --- folders ---

async function folderSize(folder) {
  let total = 0
  let entries

  try {
    entries = await fs.promises.readdir(folder, { withFileTypes: true })
  } catch {
    return 0
  }

  for (const entry of entries) {
    const entryPath = path.join(folder, entry.name)

    if (entry.isDirectory()) {
      total += await folderSize(entryPath)
    } else {
      try {
        total += (await fs.promises.lstat(entryPath)).size
      } catch {
        // removed while counting
      }
    }
  }

  return total
}

async function removeFolder(folder) {
  await fs.promises.rm(folder, {
    recursive: true,
    force: true,
    maxRetries: 3,
  })
}

// Removes the whole cache folder, including clones a previous run left
// behind half-way. Called when the server starts.
async function resetRepositoryCache() {
  await removeFolder(CACHE_DIR)
  await fs.promises.mkdir(CLONES_DIR, { recursive: true })
  await fs.promises.mkdir(GIT_HOME_DIR, { recursive: true })
  clones.clear()
  inFlight.clear()
  heads.clear()
  failures.clear()
}

let cacheReady = null

function ensureCacheFolders() {
  if (!cacheReady) {
    cacheReady = Promise.all([
      fs.promises.mkdir(CLONES_DIR, { recursive: true }),
      fs.promises.mkdir(GIT_HOME_DIR, { recursive: true }),
    ]).catch((error) => {
      cacheReady = null
      throw error
    })
  }

  return cacheReady
}

// --- the cache ---

// key (owner/repo@commit, lowercase) -> { key, dir, sizeBytes, lastUsed,
// users, index, repository, commit, defaultBranch }
const clones = new Map()
// key -> Promise of a clone being made
const inFlight = new Map()
// owner/repo (lowercase) -> { commit, defaultBranch, at }
const heads = new Map()
// owner/repo@commit or owner/repo (lowercase) -> { code, at }
const failures = new Map()

let runningClones = 0
const cloneQueue = []

function acquireCloneSlot() {
  if (runningClones < MAX_CONCURRENT_CLONES) {
    runningClones += 1
    return Promise.resolve()
  }

  return new Promise((resolve) => cloneQueue.push(resolve))
}

function releaseCloneSlot() {
  const next = cloneQueue.shift()

  if (next) {
    next()
  } else {
    runningClones -= 1
  }
}

function repositoryKey(repository) {
  return repository.fullName.toLowerCase()
}

function recentFailure(key) {
  const failure = failures.get(key)

  if (!failure) {
    return null
  }

  if (Date.now() - failure.at > FAILURE_CACHE_MS) {
    failures.delete(key)
    return null
  }

  return failure.code
}

// Reads git's error output to tell a missing or private repository apart
// from other failures. GitHub answers a private or missing repository by
// asking for credentials, which git refuses (GIT_TERMINAL_PROMPT=0).
function classifyNetworkError(error) {
  if (!(error instanceof GitError)) {
    return 'failed'
  }

  if (error.kind === 'timeout') {
    return 'timeout'
  }

  if (
    /could not read Username|terminal prompts disabled|Authentication failed|Repository not found|not found|returned error: 40[134]/i.test(
      error.stderr
    )
  ) {
    return 'not_found'
  }

  return 'failed'
}

const COMMIT_PATTERN = /^[0-9a-f]{40}([0-9a-f]{24})?$/

// The repository's current commit on its default branch, from GitHub
// (git ls-remote: one small request, no API rate limit).
async function resolveHead(repository) {
  const key = repositoryKey(repository)
  const cached = heads.get(key)

  if (cached && Date.now() - cached.at < HEAD_CACHE_MS) {
    return cached
  }

  const failure = recentFailure(key)

  if (failure) {
    throw repositoryError(failure)
  }

  await ensureCacheFolders()

  let output

  try {
    output = await runGit(
      ['ls-remote', '--symref', '--', cloneUrlFor(repository), 'HEAD'],
      {
        network: true,
        timeoutMs: LS_REMOTE_TIMEOUT_MS,
        maxOutputBytes: 64 * 1024,
      }
    )
  } catch (error) {
    const code = classifyNetworkError(error)

    if (code === 'not_found') {
      failures.set(key, { code, at: Date.now() })
    }

    throw repositoryError(code)
  }

  let commit = null
  let defaultBranch = null

  for (const line of output.toString('utf8').split('\n')) {
    const symref = line.match(/^ref: refs\/heads\/(\S+)\tHEAD$/)

    if (symref) {
      defaultBranch = symref[1]
      continue
    }

    const head = line.match(/^([0-9a-f]+)\tHEAD$/)

    if (head && COMMIT_PATTERN.test(head[1])) {
      commit = head[1]
    }
  }

  if (!commit) {
    throw repositoryError('empty')
  }

  const result = { commit, defaultBranch, at: Date.now() }

  heads.set(key, result)

  return result
}

// Clones into a temporary folder, watching its size, and renames it to its
// final name only when the clone has succeeded, so a half-made clone is
// never read.
async function cloneRepository(repository, key) {
  const finalDir = path.join(
    CLONES_DIR,
    key.replace('/', '__').replace('@', '__')
  )
  const tempDir = path.join(
    CLONES_DIR,
    `.tmp-${crypto.randomBytes(8).toString('hex')}`
  )
  const maxBytes = maxRepositoryBytes()

  await acquireCloneSlot()

  try {
    let tooLarge = false
    let watcher = null

    try {
      await runGit(
        [
          'clone',
          '--bare',
          '--depth', '1',
          '--single-branch',
          '--no-tags',
          `--filter=${CLONE_FILTER}`,
          '--template=',
          '--quiet',
          '--',
          cloneUrlFor(repository),
          tempDir,
        ],
        {
          network: true,
          timeoutMs: CLONE_TIMEOUT_MS,
          maxOutputBytes: 64 * 1024,
          onStart: (child, stop) => {
            let checking = false

            watcher = setInterval(async () => {
              if (checking) {
                return
              }

              checking = true

              if ((await folderSize(tempDir)) > maxBytes) {
                tooLarge = true
                stop('killed')
              }

              checking = false
            }, SIZE_CHECK_INTERVAL_MS)
          },
        }
      )
    } catch (error) {
      if (tooLarge) {
        throw repositoryError('too_large')
      }

      throw repositoryError(classifyNetworkError(error))
    } finally {
      clearInterval(watcher)
    }

    const sizeBytes = await folderSize(tempDir)

    if (sizeBytes > maxBytes) {
      throw repositoryError('too_large')
    }

    const index = await buildIndex(tempDir)

    await removeFolder(finalDir)
    await fs.promises.rename(tempDir, finalDir)

    return { dir: finalDir, sizeBytes, index }
  } catch (error) {
    await removeFolder(tempDir).catch(() => {})

    if (error instanceof RepositoryError) {
      throw error
    }

    console.error('Coding AI clone failed:', error.code || error.name)
    throw repositoryError('failed')
  } finally {
    releaseCloneSlot()
  }
}

// --- the file index ---

// Lists every file of the clone without reading any file content:
// - paths, modes and object ids from the trees (ls-tree, no -l: asking
//   for sizes would make git fetch the missing objects);
// - sizes of the objects that are in the clone (cat-file
//   --batch-all-objects reads only local objects);
// - a file whose object is not in the clone is over 1 MB (the clone
//   filter): it is listed with size null and tooLarge true.
async function buildIndex(dir) {
  const [treeOutput, objectsOutput, commitOutput] = await Promise.all([
    runGit(['ls-tree', '-r', '-z', '--full-tree', 'HEAD'], {
      cwd: dir,
      maxOutputBytes: 64 * MB,
    }),
    runGit(
      [
        'cat-file',
        '--batch-all-objects',
        '--batch-check=%(objectname) %(objecttype) %(objectsize)',
      ],
      { cwd: dir, maxOutputBytes: 64 * MB }
    ),
    runGit(['rev-parse', 'HEAD'], { cwd: dir, maxOutputBytes: 1024 }),
  ])

  const sizes = new Map()

  for (const line of objectsOutput.toString('utf8').split('\n')) {
    const [objectId, type, size] = line.split(' ')

    if (type === 'blob') {
      sizes.set(objectId, Number(size))
    }
  }

  const files = []
  let truncated = false

  for (const record of treeOutput.toString('utf8').split('\0')) {
    if (!record) {
      continue
    }

    if (files.length >= MAX_INDEX_ENTRIES) {
      truncated = true
      break
    }

    const tab = record.indexOf('\t')
    const [mode, type, objectId] = record.slice(0, tab).split(' ')
    const filePath = record.slice(tab + 1)

    if (type === 'commit') {
      files.push({ path: filePath, kind: 'submodule', size: null, tooLarge: false, objectId })
      continue
    }

    if (type !== 'blob') {
      continue
    }

    const size = sizes.has(objectId) ? sizes.get(objectId) : null

    files.push({
      path: filePath,
      kind: mode === '120000' ? 'symlink' : 'file',
      size,
      // Not in the clone: over the clone filter's 1 MB
      tooLarge: size === null || size > MAX_BLOB_BYTES,
      objectId,
    })
  }

  files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))

  return {
    commit: commitOutput.toString('utf8').trim(),
    files,
    byPath: new Map(files.map((file) => [file.path, file])),
    truncated,
  }
}

// --- using a clone ---

function touch(entry) {
  entry.lastUsed = Date.now()
}

async function evictClone(entry) {
  clones.delete(entry.key)
  await removeFolder(entry.dir).catch((error) =>
    console.error('Coding AI cache cleanup failed:', error.code)
  )
}

// Removes the least recently used clones nobody is reading until all of
// them fit in MAX_CACHE_BYTES
async function enforceCacheSize() {
  let total = [...clones.values()].reduce(
    (sum, entry) => sum + entry.sizeBytes,
    0
  )

  const candidates = [...clones.values()]
    .filter((entry) => entry.users === 0)
    .sort((a, b) => a.lastUsed - b.lastUsed)

  for (const entry of candidates) {
    if (total <= MAX_CACHE_BYTES) {
      break
    }

    total -= entry.sizeBytes
    await evictClone(entry)
  }
}

async function sweepIdleClones() {
  const now = Date.now()

  for (const entry of [...clones.values()]) {
    if (entry.users === 0 && now - entry.lastUsed > IDLE_CLONE_MS) {
      await evictClone(entry)
    }
  }
}

const sweeper = setInterval(() => {
  sweepIdleClones().catch(() => {})
}, SWEEP_INTERVAL_MS)

sweeper.unref()

// Gets a clone of the repository's current commit, cloning it if needed.
// Returns a handle: { repository, commit, defaultBranch, index, dir,
// release() }. The commit stays the same for as long as the handle is
// held (one answer), and the clone is not removed while it is held.
// Throws a RepositoryError with a message for the user.
async function openRepository(repository) {
  const head = await resolveHead(repository)
  const key = `${repositoryKey(repository)}@${head.commit}`

  const failure = recentFailure(key)

  if (failure) {
    throw repositoryError(failure)
  }

  let entry = clones.get(key)

  if (entry && !fs.existsSync(entry.dir)) {
    // The disk was emptied under the cache
    clones.delete(key)
    entry = null
  }

  if (!entry) {
    let pending = inFlight.get(key)

    if (!pending) {
      pending = cloneRepository(repository, key)
        .then((clone) => {
          const created = {
            key,
            dir: clone.dir,
            sizeBytes: clone.sizeBytes,
            index: clone.index,
            repository,
            commit: clone.index.commit,
            defaultBranch: head.defaultBranch,
            lastUsed: Date.now(),
            users: 0,
          }

          clones.set(key, created)

          return created
        })
        .catch((error) => {
          if (
            error instanceof RepositoryError &&
            ['too_large', 'not_found', 'empty'].includes(error.code)
          ) {
            failures.set(key, { code: error.code, at: Date.now() })
          }

          throw error
        })
        .finally(() => inFlight.delete(key))

      inFlight.set(key, pending)
    }

    entry = await pending
  }

  entry.users += 1
  touch(entry)

  // Room for the new clone is made once it is held, so it is never the
  // one removed
  await enforceCacheSize()

  let released = false

  return {
    repository: entry.repository,
    commit: entry.commit,
    defaultBranch: entry.defaultBranch,
    index: entry.index,
    sizeBytes: entry.sizeBytes,
    dir: entry.dir,
    release() {
      if (!released) {
        released = true
        entry.users -= 1
        touch(entry)
      }
    },
  }
}

// Runs a git command in a clone without network access. Throws
// RepositoryError('unavailable') if the clone has gone from the disk.
async function runInClone(handle, args, options = {}) {
  if (!fs.existsSync(handle.dir)) {
    clones.delete(`${repositoryKey(handle.repository)}@${handle.commit}`)
    throw repositoryError('unavailable')
  }

  return runGit(args, { ...options, cwd: handle.dir, network: false })
}

// The content of one file object that is in the clone. Never called for a
// file over MAX_BLOB_BYTES (not in the clone).
async function readBlob(handle, objectId) {
  return runInClone(handle, ['cat-file', 'blob', objectId], {
    maxOutputBytes: MAX_BLOB_BYTES + 1,
  })
}

// Streams the contents of many file objects (git cat-file --batch) to
// onBlob(objectId, buffer), which returns false to stop early. Only
// objects that are in the clone may be given.
async function streamBlobs(handle, objectIds, onBlob, { timeoutMs }) {
  if (objectIds.length === 0) {
    return
  }

  if (!fs.existsSync(handle.dir)) {
    throw repositoryError('unavailable')
  }

  await new Promise((resolve, reject) => {
    const child = spawn(
      'git',
      [...BASE_CONFIG, ...OFFLINE_CONFIG, 'cat-file', '--batch'],
      {
        cwd: handle.dir,
        env: gitEnvironment(),
        stdio: ['pipe', 'pipe', 'ignore'],
        shell: false,
        detached: true,
        windowsHide: true,
      }
    )

    let buffer = Buffer.alloc(0)
    let expected = null
    let finished = false

    function finish(error) {
      if (finished) {
        return
      }

      finished = true
      clearTimeout(timer)
      killProcessGroup(child)

      if (error) {
        reject(error)
      } else {
        resolve()
      }
    }

    // Stops at the time limit with what was read so far
    const timer = setTimeout(() => finish(), timeoutMs)

    child.stdout.on('data', (chunk) => {
      if (finished) {
        return
      }

      buffer = Buffer.concat([buffer, chunk])

      while (!finished) {
        if (!expected) {
          const newline = buffer.indexOf(0x0a)

          if (newline === -1) {
            return
          }

          const header = buffer.slice(0, newline).toString('utf8')
          buffer = buffer.slice(newline + 1)
          const [objectId, type, size] = header.split(' ')

          if (type === 'missing' || !size) {
            continue
          }

          expected = { objectId, size: Number(size) }
        }

        // The content and its closing newline
        if (buffer.length < expected.size + 1) {
          return
        }

        const content = buffer.slice(0, expected.size)
        buffer = buffer.slice(expected.size + 1)
        const { objectId } = expected
        expected = null

        if (onBlob(objectId, content) === false) {
          finish()
          return
        }
      }
    })

    child.on('error', () => finish(repositoryError('unavailable')))
    child.on('close', () => finish())
    child.stdin.on('error', () => {})
    child.stdin.end(`${objectIds.join('\n')}\n`)
  })
}

module.exports = {
  RepositoryError,
  MAX_BLOB_BYTES,
  maxRepositoryBytes,
  openRepository,
  readBlob,
  streamBlobs,
  resetRepositoryCache,
  // For tests
  _internal: { runGit, buildIndex, clones, CACHE_DIR },
}
