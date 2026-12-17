import { useEffect, useRef, useState } from 'react'
import { findRepoFiles } from '../../api/codingRepo'

// Go to file (Ctrl+P / ⌘P): finds files by name or path on the server.
// Arrow keys move, Enter opens, Escape closes.
function QuickOpen({ projectId, onOpenFile, onClose }) {
  const [query, setQuery] = useState('')
  const [state, setState] = useState({ files: [], truncated: false, error: '', loading: false })
  const [activeIndex, setActiveIndex] = useState(0)
  const inputRef = useRef(null)

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  // Asked after a short pause in typing; a slower earlier answer is
  // ignored
  useEffect(() => {
    const trimmed = query.trim()

    if (!trimmed) {
      return undefined
    }

    let cancelled = false
    const timer = setTimeout(async () => {
      setState((current) => ({ ...current, loading: true }))

      try {
        const data = await findRepoFiles(projectId, trimmed)

        if (!cancelled) {
          setState({
            files: data.files.filter((file) => file.type === 'file'),
            truncated: data.truncated,
            error: '',
            loading: false,
          })
          setActiveIndex(0)
        }
      } catch (error) {
        if (!cancelled) {
          setState({ files: [], truncated: false, error: error.message, loading: false })
        }
      }
    }, 200)

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [query, projectId])

  const files = query.trim() ? state.files : []

  function open(file) {
    onOpenFile(file.path)
    onClose()
  }

  function handleKeyDown(event) {
    if (event.key === 'Escape') {
      event.preventDefault()
      onClose()
    } else if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActiveIndex((index) => Math.min(index + 1, files.length - 1))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActiveIndex((index) => Math.max(index - 1, 0))
    } else if (event.key === 'Enter' && files[activeIndex]) {
      event.preventDefault()
      open(files[activeIndex])
    }
  }

  return (
    <div className="coding-quick-open-backdrop" onMouseDown={onClose}>
      <div
        className="coding-quick-open"
        id="coding-ai-quick-open"
        role="dialog"
        aria-modal="true"
        aria-label="Go to file"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <input
          ref={inputRef}
          id="coding-ai-quick-open-input"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Go to file: name, path or pattern (*.test.js)"
          aria-label="File name or path"
          aria-controls="coding-ai-quick-open-results"
          aria-activedescendant={files[activeIndex] ? `coding-ai-quick-open-item-${activeIndex}` : undefined}
          autoComplete="off"
          spellCheck="false"
        />

        <ul className="coding-quick-open-results" id="coding-ai-quick-open-results" role="listbox">
          {files.map((file, index) => (
            <li
              key={file.path}
              id={`coding-ai-quick-open-item-${index}`}
              role="option"
              aria-selected={index === activeIndex}
              className={index === activeIndex ? 'is-active' : ''}
              data-path={file.path}
              onMouseEnter={() => setActiveIndex(index)}
              onClick={() => open(file)}
            >
              <span className="coding-quick-open-name">{file.path.split('/').pop()}</span>
              <span className="coding-quick-open-path">{file.path}</span>
            </li>
          ))}
        </ul>

        <div className="coding-quick-open-status" role="status">
          {!query.trim()
            ? 'Type part of a file name or path.'
            : state.loading
              ? 'Searching…'
              : state.error
                ? state.error
                : files.length === 0
                  ? 'No matching files.'
                  : state.truncated
                    ? `First ${files.length} matches. Type more to narrow them.`
                    : `${files.length} ${files.length === 1 ? 'file' : 'files'}`}
        </div>
      </div>
    </div>
  )
}

export default QuickOpen
