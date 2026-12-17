import { useEffect, useRef, useState } from 'react'
import { languageForName } from './highlight'
import useHighlightedLines from './useHighlightedLines'
import { codeBlockFileName, downloadText } from '../../utils/safeFileName'
import './syntax.css'
import './CodeBlock.css'

// The kind of one line of a unified diff
function diffLineKind(line) {
  if (
    line.startsWith('+++') ||
    line.startsWith('---') ||
    line.startsWith('diff ') ||
    line.startsWith('index ')
  ) {
    return 'meta'
  }

  if (line.startsWith('@@')) {
    return 'hunk'
  }

  if (line.startsWith('+')) {
    return 'added'
  }

  if (line.startsWith('-')) {
    return 'removed'
  }

  return 'context'
}

const shortCommit = (commit) => String(commit || '').slice(0, 7)

// What a patch check found, as text
function patchCheckSummary(result) {
  if (result.applies) {
    return `Applies to ${shortCommit(result.commit)}`
  }

  if (result.error) {
    return `Not a usable diff: ${result.error}`
  }

  const failed = result.files.find((file) => file.status !== 'ok')

  return failed
    ? `Does not apply: ${failed.path}: ${failed.message || failed.status}`
    : 'Does not apply'
}

// A fenced code block of an AI answer, shown as text only. Code is
// highlighted by its language; a diff shows added lines green and removed
// lines red. Copy and Download give the code as text, so the user can make
// a suggested change themselves.
//
// options (Coding AI): filePath from the info string (```js src/app.js),
// onOpenPath(path) to open it in the file viewer, and checkPatch(diff) to
// check a diff against the repository.
function CodeBlock({ language, code, filePath = '', options = null }) {
  const [copyState, setCopyState] = useState('idle')
  const [patchState, setPatchState] = useState({ status: 'idle', result: null })
  const resetTimerRef = useRef(null)
  const text = code.replace(/\n$/, '')
  const isDiff = language === 'diff' || language === 'patch'
  const highlighted = useHighlightedLines(
    text,
    isDiff ? null : languageForName(language)
  )
  const canOpen =
    Boolean(filePath && options?.onOpenPath) &&
    (options.fileRefs || []).includes(filePath)

  useEffect(() => () => clearTimeout(resetTimerRef.current), [])

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(text)
      setCopyState('copied')
    } catch {
      setCopyState('failed')
    }

    clearTimeout(resetTimerRef.current)
    resetTimerRef.current = setTimeout(() => setCopyState('idle'), 2000)
  }

  function handleDownload() {
    // A checked diff is downloaded as the patch git apply accepts
    const content =
      isDiff && patchState.result?.applies ? patchState.result.patch : `${text}\n`

    downloadText(content, codeBlockFileName(filePath, language))
  }

  async function handleCheckPatch() {
    try {
      setPatchState({ status: 'checking', result: null })

      const result = await options.checkPatch(text)

      setPatchState({ status: 'done', result })
    } catch (error) {
      setPatchState({
        status: 'done',
        result: { applies: false, error: error.message, files: [] },
      })
    }
  }

  return (
    <div
      className={`code-block ${isDiff ? 'code-block-diff' : ''}`}
      data-testid="code-block"
    >
      <div className="code-block-header">
        <span className="code-block-title">
          <span className="code-block-language">{language || 'code'}</span>

          {filePath &&
            (canOpen ? (
              <button
                type="button"
                className="code-block-file code-block-file-link"
                onClick={() => options.onOpenPath(filePath)}
                title={`Open ${filePath}`}
              >
                {filePath}
              </button>
            ) : (
              <span className="code-block-file">{filePath}</span>
            ))}
        </span>

        <span className="code-block-actions">
          {isDiff && options?.checkPatch && (
            <button
              type="button"
              className="code-block-button"
              data-testid="code-block-check-patch"
              onClick={handleCheckPatch}
              disabled={patchState.status === 'checking'}
            >
              {patchState.status === 'checking' ? 'Checking…' : 'Check patch'}
            </button>
          )}

          <button
            type="button"
            className="code-block-button"
            data-testid="code-block-download"
            onClick={handleDownload}
            aria-label={isDiff ? 'Download patch' : 'Download code'}
          >
            {isDiff ? 'Download .patch' : 'Download'}
          </button>

          <button
            type="button"
            className="code-block-button code-block-copy"
            data-testid="code-block-copy"
            onClick={handleCopy}
            aria-label={isDiff ? 'Copy diff' : 'Copy code'}
          >
            {copyState === 'copied'
              ? 'Copied'
              : copyState === 'failed'
                ? 'Copy failed'
                : 'Copy'}
          </button>
        </span>
      </div>

      {patchState.status === 'done' && (
        <div
          className={`code-block-patch-status ${
            patchState.result.applies ? 'is-ok' : 'is-failed'
          }`}
          data-testid="code-block-patch-status"
          role="status"
        >
          {patchCheckSummary(patchState.result)}
        </div>
      )}

      <pre>
        {isDiff ? (
          <code>
            {text.split('\n').map((line, index) => (
              <span
                // Lines never move, so the index is a stable key
                key={index}
                className={`code-block-line code-block-line-${diffLineKind(
                  line
                )}`}
              >
                {line || ' '}
              </span>
            ))}
          </code>
        ) : highlighted ? (
          <code className="code-highlighted">
            {highlighted.map((tokens, index) => (
              <span key={index} className="code-block-line">
                {tokens.length === 0
                  ? ' '
                  : tokens.map((token, tokenIndex) => (
                      <span key={tokenIndex} className={token.className || undefined}>
                        {token.text}
                      </span>
                    ))}
              </span>
            ))}
          </code>
        ) : (
          <code>{text}</code>
        )}
      </pre>
    </div>
  )
}

export default CodeBlock
