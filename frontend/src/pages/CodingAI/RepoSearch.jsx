import { useState } from 'react'
import { searchRepo } from '../../api/codingRepo'

// Text search over the repository, on the server with the same limits as
// the AI's search_code: plain text, files of 1 MB or less, at most 30
// matching lines
function RepoSearch({ projectId, onOpenFile }) {
  const [query, setQuery] = useState('')
  const [path, setPath] = useState('')
  const [caseSensitive, setCaseSensitive] = useState(false)
  const [state, setState] = useState({ status: 'idle', results: [], complete: true, error: '' })

  async function handleSubmit(event) {
    event.preventDefault()

    if (!query.trim()) {
      return
    }

    setState((current) => ({ ...current, status: 'loading', error: '' }))

    try {
      const data = await searchRepo(projectId, {
        query: query.trim(),
        path: path.trim(),
        caseSensitive,
      })

      setState({ status: 'done', results: data.results, complete: data.complete, error: '' })
    } catch (error) {
      setState({ status: 'done', results: [], complete: true, error: error.message })
    }
  }

  // Matches grouped by file, in the order they were found
  const groups = []

  for (const result of state.results) {
    const last = groups[groups.length - 1]

    if (last && last.path === result.path) {
      last.matches.push(result)
    } else {
      groups.push({ path: result.path, matches: [result] })
    }
  }

  return (
    <div className="coding-search" id="coding-ai-search">
      <form className="coding-search-form" onSubmit={handleSubmit}>
        <input
          id="coding-ai-search-input"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search text"
          aria-label="Text to search for"
          maxLength={200}
          spellCheck="false"
        />
        <input
          id="coding-ai-search-path"
          value={path}
          onChange={(event) => setPath(event.target.value)}
          placeholder="In folder or file (optional)"
          aria-label="Folder or file to search in"
          spellCheck="false"
        />
        <div className="coding-search-row">
          <label className="coding-search-case">
            <input
              type="checkbox"
              id="coding-ai-search-case"
              checked={caseSensitive}
              onChange={(event) => setCaseSensitive(event.target.checked)}
            />
            Match case
          </label>
          <button
            type="submit"
            className="coding-button"
            id="coding-ai-search-submit"
            disabled={!query.trim() || state.status === 'loading'}
          >
            {state.status === 'loading' ? 'Searching…' : 'Search'}
          </button>
        </div>
      </form>

      <div className="coding-search-results" id="coding-ai-search-results">
        {state.error && (
          <div className="coding-tree-note is-error" role="alert">
            {state.error}
          </div>
        )}

        {state.status === 'done' && !state.error && state.results.length === 0 && (
          <div className="coding-tree-note">No matches.</div>
        )}

        {groups.map((group) => (
          <div key={group.path} className="coding-search-group">
            <div className="coding-search-file" title={group.path}>
              {group.path}
            </div>
            {group.matches.map((match) => (
              <button
                key={`${match.path}:${match.line}`}
                type="button"
                className="coding-search-match"
                data-testid="coding-ai-search-result"
                data-path={match.path}
                data-line={match.line}
                onClick={() => onOpenFile(match.path, match.line, match.line)}
              >
                <span className="coding-search-line">{match.line}</span>
                <span className="coding-search-text">{match.text}</span>
              </button>
            ))}
          </div>
        ))}

        {state.status === 'done' && !state.complete && state.results.length > 0 && (
          <div className="coding-tree-note" id="coding-ai-search-incomplete">
            Not every file was searched or there are more matches. Narrow the
            search with a folder or a longer text.
          </div>
        )}
      </div>
    </div>
  )
}

export default RepoSearch
