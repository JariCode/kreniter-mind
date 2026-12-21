import { useCallback, useEffect, useRef, useState } from 'react'
import { getRepoTree } from '../../api/codingRepo'
import { formatBytes } from './codingFormat'

const baseName = (path) => path.split('/').pop()

// The repository's files, one directory at a time: a directory's entries
// are fetched from the server the first time it is opened. onSummary gets
// the repository summary (commit, branch, file count) whenever the root is
// loaded.
function FileTree({ projectId, activePath, onOpenFile, onSummary, refreshKey }) {
  const [directories, setDirectories] = useState({})
  const [expanded, setExpanded] = useState(() => new Set())
  const projectRef = useRef(projectId)
  // Grows when the tree starts again (a new project or a refresh), so a
  // directory read from before cannot fill the new tree
  const treeVersionRef = useRef(0)

  const loadDirectory = useCallback(
    async (path) => {
      const treeVersion = treeVersionRef.current

      function isStale() {
        return (
          projectRef.current !== projectId ||
          treeVersionRef.current !== treeVersion
        )
      }

      setDirectories((current) => ({
        ...current,
        [path]: { ...current[path], loading: true, error: '' },
      }))

      try {
        const data = await getRepoTree(projectId, path)

        if (isStale()) {
          return
        }

        if (!path) {
          onSummary?.(data.summary)
        }

        setDirectories((current) => ({
          ...current,
          [path]: {
            loading: false,
            error: '',
            entries: data.entries,
            truncated: data.truncated,
            totalEntries: data.totalEntries,
          },
        }))
      } catch (error) {
        if (isStale()) {
          return
        }

        setDirectories((current) => ({
          ...current,
          [path]: { loading: false, error: error.message, entries: [] },
        }))
      }
    },
    [projectId, onSummary]
  )

  // A new project or a refresh starts again from the root
  useEffect(() => {
    projectRef.current = projectId
    treeVersionRef.current += 1
    setDirectories({})
    setExpanded(new Set())

    if (projectId) {
      loadDirectory('')
    }
    // loadDirectory changes with projectId only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, refreshKey])

  function toggleDirectory(path) {
    const next = new Set(expanded)

    if (next.has(path)) {
      next.delete(path)
    } else {
      next.add(path)

      if (!directories[path]) {
        loadDirectory(path)
      }
    }

    setExpanded(next)
  }

  function renderDirectory(path, depth) {
    const directory = directories[path]

    if (!directory || (directory.loading && !directory.entries)) {
      return (
        <li className="coding-tree-note" style={{ '--depth': depth }}>
          Loading…
        </li>
      )
    }

    if (directory.error) {
      return (
        <li className="coding-tree-note is-error" style={{ '--depth': depth }} role="alert">
          {directory.error}
        </li>
      )
    }

    return (
      <>
        {directory.entries.map((entry) => {
          const name = baseName(entry.path)

          if (entry.type === 'directory') {
            const isOpen = expanded.has(entry.path)

            return (
              <li key={entry.path} role="treeitem" aria-expanded={isOpen}>
                <button
                  type="button"
                  className="coding-tree-item is-directory"
                  data-testid="coding-ai-tree-item"
                  data-path={entry.path}
                  style={{ '--depth': depth }}
                  onClick={() => toggleDirectory(entry.path)}
                  title={`${entry.path} (${entry.fileCount} files)`}
                >
                  <span className="coding-tree-icon" aria-hidden="true">
                    {isOpen ? '▾' : '▸'}
                  </span>
                  <span className="coding-tree-name">{name}</span>
                </button>

                {isOpen && (
                  <ul role="group">{renderDirectory(entry.path, depth + 1)}</ul>
                )}
              </li>
            )
          }

          const unavailable =
            entry.type !== 'file' || entry.contentAvailable === false
          const note =
            entry.type === 'submodule'
              ? 'submodule'
              : entry.type === 'symlink'
                ? 'link'
                : entry.contentAvailable === false
                  ? 'over 1 MB'
                  : formatBytes(entry.size)

          return (
            <li key={entry.path} role="treeitem" aria-selected={activePath === entry.path}>
              <button
                type="button"
                className={`coding-tree-item ${unavailable ? 'is-unavailable' : ''} ${
                  activePath === entry.path ? 'is-active' : ''
                }`}
                data-testid="coding-ai-tree-item"
                data-path={entry.path}
                style={{ '--depth': depth }}
                onClick={() => onOpenFile(entry.path)}
                title={entry.path}
              >
                <span className="coding-tree-icon" aria-hidden="true" />
                <span className="coding-tree-name">{name}</span>
                <span className="coding-tree-size">{note}</span>
              </button>
            </li>
          )
        })}

        {directory.truncated && (
          <li className="coding-tree-note" style={{ '--depth': depth }}>
            {`Showing ${directory.entries.length} of ${directory.totalEntries}. Use Go to file (Ctrl+P) to find the rest.`}
          </li>
        )}
      </>
    )
  }

  if (!projectId) {
    return null
  }

  return (
    <ul className="coding-tree" id="coding-ai-file-tree" role="tree" aria-label="Repository files">
      {renderDirectory('', 0)}
    </ul>
  )
}

export default FileTree
