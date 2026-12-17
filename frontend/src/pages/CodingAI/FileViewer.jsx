import { useEffect, useMemo, useRef, useState } from 'react'
import { languageForPath, MAX_HIGHLIGHT_BYTES } from '../../components/AI/highlight'
import useHighlightedLines from '../../components/AI/useHighlightedLines'
import {
  formatBytes,
  gitHubFileUrl,
  lineLabel,
  shortCommit,
} from './codingFormat'
import '../../components/AI/syntax.css'

const baseName = (path) => path.split('/').pop()

// "12", "12-20" or "12–20" -> { start, end } within 1..lineCount, or null
function parseLineRange(value, lineCount) {
  const match = String(value).trim().match(/^(\d+)\s*(?:[-–:]\s*(\d+))?$/)

  if (!match) {
    return null
  }

  let start = Number(match[1])
  let end = match[2] ? Number(match[2]) : start

  if (end < start) {
    ;[start, end] = [end, start]
  }

  if (start < 1 || end > lineCount) {
    return null
  }

  return { start, end }
}

// The open file's text with line numbers. The content is always shown as
// text (React text nodes), never as HTML. Clicking a line number selects
// it, Shift+click extends the selection; the Lines field does the same from
// the keyboard.
function FileContent({ tab, selection, onSelectLines }) {
  const containerRef = useRef(null)
  const lines = useMemo(() => {
    const split = tab.content.split('\n')

    if (split.length > 1 && split[split.length - 1] === '') {
      split.pop()
    }

    return split
  }, [tab.content])
  const language = languageForPath(tab.path)
  const highlighted = useHighlightedLines(tab.content, language)
  const selected =
    selection && selection.path === tab.path ? selection : null

  // Opening a path link scrolls to its line
  useEffect(() => {
    if (!tab.revealLine || !containerRef.current) {
      return
    }

    const line = containerRef.current.querySelector(
      `[data-line="${tab.revealLine}"]`
    )

    line?.scrollIntoView({ block: 'center' })
  }, [tab.revealLine, tab.revealKey, highlighted])

  function handleGutterClick(event) {
    const target = event.target.closest('[data-gutter]')

    if (!target) {
      return
    }

    const line = Number(target.dataset.gutter)

    if (event.shiftKey && selected) {
      onSelectLines(
        tab.path,
        Math.min(selected.start, line),
        Math.max(selected.end, line)
      )
    } else {
      onSelectLines(tab.path, line, line)
    }
  }

  return (
    <div
      className="coding-viewer-code"
      id="coding-ai-viewer-code"
      ref={containerRef}
      onClick={handleGutterClick}
    >
      {lines.map((text, index) => {
        const number = index + 1
        const isSelected =
          selected && number >= selected.start && number <= selected.end
        const tokens = highlighted?.[index]

        return (
          <div
            key={number}
            className={`coding-viewer-line ${isSelected ? 'is-selected' : ''}`}
            data-line={number}
          >
            <span
              className="coding-viewer-gutter"
              data-gutter={number}
              aria-hidden="true"
            >
              {number}
            </span>
            <span className="coding-viewer-text">
              {tokens
                ? tokens.map((token, tokenIndex) => (
                    <span key={tokenIndex} className={token.className || undefined}>
                      {token.text}
                    </span>
                  ))
                : text}
              {'\n'}
            </span>
          </div>
        )
      })}
    </div>
  )
}

function FileViewer({
  tabs,
  activePath,
  repository,
  selection,
  onSelectTab,
  onCloseTab,
  onSelectLines,
  onAskFile,
  onAskLines,
}) {
  const [rangeInput, setRangeInput] = useState('')
  const [rangeError, setRangeError] = useState('')
  const tab = tabs.find((item) => item.path === activePath) || null
  const selected =
    tab && selection && selection.path === tab.path ? selection : null

  function handleRangeSubmit(event) {
    event.preventDefault()

    const range = parseLineRange(rangeInput, tab.lineCount)

    if (!range) {
      setRangeError(`Lines 1–${tab.lineCount}, e.g. 10-20`)
      return
    }

    setRangeError('')
    onSelectLines(tab.path, range.start, range.end)
  }

  return (
    <section className="coding-viewer" id="coding-ai-viewer" aria-label="File viewer">
      <div className="coding-viewer-tabs" role="tablist" id="coding-ai-viewer-tabs">
        {tabs.map((item) => (
          <div
            key={item.path}
            className={`coding-viewer-tab ${item.path === activePath ? 'is-active' : ''}`}
          >
            <button
              type="button"
              role="tab"
              aria-selected={item.path === activePath}
              className="coding-viewer-tab-button"
              data-testid="coding-ai-viewer-tab"
              data-path={item.path}
              onClick={() => onSelectTab(item.path)}
              title={item.path}
            >
              {baseName(item.path)}
            </button>
            <button
              type="button"
              className="coding-viewer-tab-close"
              data-testid="coding-ai-viewer-tab-close"
              onClick={() => onCloseTab(item.path)}
              aria-label={`Close ${item.path}`}
            >
              ×
            </button>
          </div>
        ))}
      </div>

      {!tab ? (
        <div className="coding-viewer-empty" id="coding-ai-viewer-empty">
          <p>Open a file from the tree, a search result or an answer.</p>
          <p className="coding-viewer-hint">Ctrl+P (⌘P) finds a file by name.</p>
        </div>
      ) : (
        <>
          <div className="coding-viewer-toolbar">
            <span className="coding-viewer-path" id="coding-ai-viewer-path" title={tab.path}>
              {tab.path}
            </span>

            {tab.status === 'ready' && (
              <span className="coding-viewer-meta">
                {`${tab.lineCount} lines · ${formatBytes(tab.size)}`}
                {tab.size > MAX_HIGHLIGHT_BYTES ? ' · no highlighting' : ''}
              </span>
            )}

            <span className="coding-viewer-actions">
              {tab.status === 'ready' && (
                <form className="coding-viewer-range" onSubmit={handleRangeSubmit}>
                  <label htmlFor="coding-ai-line-range">Lines</label>
                  <input
                    id="coding-ai-line-range"
                    value={rangeInput}
                    onChange={(event) => setRangeInput(event.target.value)}
                    placeholder="10-20"
                    inputMode="numeric"
                    aria-describedby={rangeError ? 'coding-ai-line-range-error' : undefined}
                  />
                </form>
              )}

              <button
                type="button"
                className="coding-button"
                id="coding-ai-ask-file"
                onClick={() => onAskFile(tab.path)}
                disabled={tab.status !== 'ready'}
              >
                Ask about this file
              </button>

              <button
                type="button"
                className="coding-button"
                id="coding-ai-ask-lines"
                onClick={() => onAskLines(tab.path, selected.start, selected.end)}
                disabled={!selected}
              >
                {selected
                  ? `Ask about lines ${selected.start}–${selected.end}`
                  : 'Ask about lines'}
              </button>

              {repository && tab.commit && (
                <a
                  className="coding-button"
                  id="coding-ai-open-github"
                  href={gitHubFileUrl(
                    repository,
                    tab.commit,
                    tab.path,
                    selected?.start,
                    selected?.end
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={`${lineLabel(tab.path, selected?.start, selected?.end)} at ${shortCommit(tab.commit)}`}
                >
                  Open on GitHub
                </a>
              )}
            </span>
          </div>

          {rangeError && (
            <div className="coding-viewer-notice is-error" id="coding-ai-line-range-error" role="alert">
              {rangeError}
            </div>
          )}

          {tab.status === 'loading' && (
            <div className="coding-viewer-notice" id="coding-ai-viewer-loading">
              Loading file…
            </div>
          )}

          {tab.status === 'error' && (
            <div
              className="coding-viewer-notice is-error"
              id="coding-ai-viewer-error"
              data-reason={tab.reason || ''}
              role="alert"
            >
              {tab.reason === 'tooLarge'
                ? 'This file is over 1 MB, so Coding AI does not read or show it. Open it on GitHub instead.'
                : tab.reason === 'binary'
                  ? 'This is a binary file, so it is not shown. Open it on GitHub instead.'
                  : tab.error}
            </div>
          )}

          {tab.status === 'ready' && (
            <FileContent tab={tab} selection={selection} onSelectLines={onSelectLines} />
          )}
        </>
      )}
    </section>
  )
}

export default FileViewer
