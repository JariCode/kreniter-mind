const express = require('express')
const mongoose = require('mongoose')
const Project = require('../models/Project')
const { parseGitHubRepositoryUrl } = require('../coding/githubRepository')
const {
  RepositoryError,
  openRepository,
} = require('../coding/gitRepositoryCache')
const {
  BrowseError,
  describeEntry,
  repositorySummary,
  listDirectory,
  findFiles,
  searchText,
  readTextFile,
} = require('../coding/repositoryBrowser')

// The Coding AI page's file browser: the file tree, finding and searching
// files and viewing one, read from the same server-side clone and with the
// same file limits as the Coding AI's tools (no file over 1 MB, text
// only). The browser never talks to GitHub itself. Mounted apart from
// /api/coding-ai so browsing does not use up the AI rate limit.

const router = express.Router()

// The largest number of entries one directory listing gives the page
const MAX_TREE_ENTRIES = 2000

const REPOSITORY_ERROR_STATUS = {
  not_found: 422,
  empty: 422,
  too_large: 422,
  timeout: 504,
  failed: 502,
  unavailable: 503,
}

// Opens the clone of one of the user's projects, runs read(handle) and
// answers with its result. Every request checks the project's owner.
async function withProjectRepository(req, res, next, read) {
  let handle = null

  try {
    const { projectId } = req.params

    if (!mongoose.Types.ObjectId.isValid(projectId)) {
      return res.status(400).json({ error: 'Invalid project ID' })
    }

    const project = await Project.findOne({
      _id: projectId,
      userId: req.user._id,
    })
      .select('repositoryUrl')
      .lean()

    if (!project) {
      return res.status(404).json({ error: 'Project not found' })
    }

    const repository = parseGitHubRepositoryUrl(project.repositoryUrl)

    if (repository.error) {
      return res.status(422).json({ error: repository.error })
    }

    handle = await openRepository(repository)

    const result = await read(handle)

    res.set('Cache-Control', 'private, no-store')
    res.json({
      repository: repository.fullName,
      defaultBranch: handle.defaultBranch,
      commit: handle.commit,
      ...result,
    })
  } catch (error) {
    if (error instanceof RepositoryError) {
      return res
        .status(REPOSITORY_ERROR_STATUS[error.code] || 502)
        .json({ error: error.message, code: error.code })
    }

    if (error instanceof BrowseError) {
      return res
        .status(error.status)
        .json({ error: error.message, reason: error.reason || null })
    }

    next(error)
  } finally {
    if (handle) {
      handle.release()
    }
  }
}

function queryString(value) {
  return typeof value === 'string' ? value : undefined
}

// The repository summary and one directory's own entries (the root if no
// path)
router.get('/projects/:projectId/tree', (req, res, next) =>
  withProjectRepository(req, res, next, (handle) => ({
    summary: repositorySummary(handle),
    ...listDirectory(handle, queryString(req.query.path) ?? null, {
      limit: MAX_TREE_ENTRIES,
    }),
  }))
)

// Files by name or path
router.get('/projects/:projectId/find', (req, res, next) =>
  withProjectRepository(req, res, next, (handle) =>
    findFiles(handle, queryString(req.query.q))
  )
)

// Plain text search, with the same limits as the AI's search_code
router.get('/projects/:projectId/search', (req, res, next) =>
  withProjectRepository(req, res, next, (handle) =>
    searchText(handle, {
      query: queryString(req.query.q),
      path: queryString(req.query.path) || null,
      caseSensitive: req.query.caseSensitive === 'true',
      maxResults: 30,
    })
  )
)

// One whole text file (at most 1 MB). The page shows it as text only.
router.get('/projects/:projectId/file', (req, res, next) =>
  withProjectRepository(req, res, next, async (handle) => {
    const { file, text, lines } = await readTextFile(
      handle,
      queryString(req.query.path)
    )

    return {
      file: describeEntry(file),
      path: file.path,
      size: file.size,
      lineCount: lines.length,
      content: text,
    }
  })
)

module.exports = router
