// Reads a project's repositoryUrl as a public GitHub repository. Only
// github.com is accepted, and the owner and repository names are checked
// against GitHub's own character rules, so the clone URL built from them
// (cloneUrlFor) can never point anywhere else.

const GITHUB_HOSTS = new Set(['github.com', 'www.github.com'])

// GitHub user and organization names: letters, digits and single hyphens,
// at most 39 characters, not starting with a hyphen
const OWNER_PATTERN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/

// Repository names: letters, digits, ".", "-" and "_", at most 100
const REPOSITORY_PATTERN = /^[A-Za-z0-9._-]{1,100}$/

const NOT_GITHUB_MESSAGE =
  'Coding AI supports only public GitHub repositories, e.g. https://github.com/owner/repository.'

// Returns { owner, repo, fullName } or { error } (a message for the user).
// Accepts e.g. https://github.com/owner/repo, .../repo.git and
// .../repo/tree/main/src; the branch and path parts are ignored, since the
// repository's default branch is always read.
function parseGitHubRepositoryUrl(rawUrl) {
  const value = typeof rawUrl === 'string' ? rawUrl.trim() : ''

  if (!value) {
    return { error: 'The project has no repository URL.' }
  }

  let url

  try {
    url = new URL(value)
  } catch {
    return { error: NOT_GITHUB_MESSAGE }
  }

  if (
    (url.protocol !== 'https:' && url.protocol !== 'http:') ||
    !GITHUB_HOSTS.has(url.hostname.toLowerCase()) ||
    url.port ||
    url.username ||
    url.password
  ) {
    return { error: NOT_GITHUB_MESSAGE }
  }

  const segments = url.pathname.split('/').filter(Boolean)

  if (segments.length < 2) {
    return { error: NOT_GITHUB_MESSAGE }
  }

  const owner = segments[0]
  const repo = segments[1].replace(/\.git$/i, '')

  if (
    !OWNER_PATTERN.test(owner) ||
    !REPOSITORY_PATTERN.test(repo) ||
    repo === '.' ||
    repo === '..'
  ) {
    return { error: NOT_GITHUB_MESSAGE }
  }

  return { owner, repo, fullName: `${owner}/${repo}` }
}

// The only URL a repository is ever cloned from
function cloneUrlFor({ owner, repo }) {
  return `https://github.com/${owner}/${repo}.git`
}

module.exports = {
  parseGitHubRepositoryUrl,
  cloneUrlFor,
}
