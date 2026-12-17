import { memo, useMemo } from 'react'
import AI from '../../components/AI/AI'
import AssistantMarkdown from '../../components/AI/AssistantMarkdown'
import MessageAttachment from '../../components/AI/MessageAttachment'
import { downloadCodingAttachment } from '../../api/codingAi'
import { lineLabel, shortCommit } from './codingFormat'

// One source of an answer as text: what the AI read, never its content
function sourceLabel(source) {
  switch (source.tool) {
    case 'read_file':
      return lineLabel(source.path, source.startLine, source.endLine)
    case 'search_code':
      return `Searched "${source.query}"${source.path && source.path !== '/' ? ` in ${source.path}` : ''}`
    case 'find_files':
      return `Found files "${source.query}"`
    case 'list_files':
      return `Listed ${source.path || '/'}`
    case 'read_attachment':
      return `Attachment ${source.name}`
    case 'get_repository_info':
      return 'Repository info'
    default:
      return source.tool
  }
}

// What the AI read for an answer, folded by default. Files open in the
// viewer.
function AnswerSources({ sources, onOpenPath }) {
  // The same part of a file read twice is listed once
  const unique = []
  const seen = new Set()

  for (const source of sources) {
    const key = `${source.tool}|${source.path}|${source.query}|${source.startLine}|${source.endLine}|${source.name}`

    if (!seen.has(key)) {
      seen.add(key)
      unique.push(source)
    }
  }

  const fileCount = new Set(
    unique.filter((source) => source.tool === 'read_file').map((source) => source.path)
  ).size

  return (
    <details className="coding-sources" data-testid="coding-ai-sources">
      <summary>
        {`Sources: ${fileCount} ${fileCount === 1 ? 'file' : 'files'}, ${unique.length} ${
          unique.length === 1 ? 'step' : 'steps'
        }`}
      </summary>
      <ul>
        {unique.map((source, index) => (
          <li key={index} data-tool={source.tool}>
            {source.tool === 'read_file' ? (
              <button
                type="button"
                className="coding-link-button"
                onClick={() => onOpenPath(source.path, source.startLine, source.endLine)}
              >
                {sourceLabel(source)}
              </button>
            ) : (
              <span>{sourceLabel(source)}</span>
            )}
          </li>
        ))}
      </ul>
    </details>
  )
}

function CodingMessage({ message, currentCommit, onOpenPath, checkPatch }) {
  const codeOptions = useMemo(
    () => ({ fileRefs: message.fileRefs || [], onOpenPath, checkPatch }),
    [message.fileRefs, onOpenPath, checkPatch]
  )

  if (message.role === 'assistant') {
    const changed =
      message.commit && currentCommit && message.commit !== currentCommit

    return (
      <div className="assistant-message assistant-message-assistant coding-ai-message" data-message-id={message._id}>
        <div className="assistant-message-icon">
          <AI />
        </div>

        <div className="assistant-message-body">
          {changed && (
            <div className="coding-commit-notice" data-testid="coding-ai-commit-notice" role="note">
              {`Repository has changed since this answer (${shortCommit(message.commit)} → ${shortCommit(currentCommit)}). Line numbers and code may differ now.`}
            </div>
          )}

          <div className="assistant-message-content">
            <AssistantMarkdown codeBlocks codeOptions={codeOptions}>
              {message.content}
            </AssistantMarkdown>
          </div>

          {message.sources?.length > 0 && (
            <AnswerSources sources={message.sources} onOpenPath={onOpenPath} />
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="assistant-message assistant-message-user coding-ai-message" data-message-id={message._id}>
      <div className="assistant-message-user-body">
        <div className="assistant-message-content">{message.content}</div>

        {message.references?.length > 0 && (
          <div className="coding-message-references">
            {message.references.map((reference) => {
              const label = lineLabel(reference.path, reference.startLine, reference.endLine)

              return (
                <button
                  key={label}
                  type="button"
                  className="coding-chip is-reference coding-chip-label"
                  data-testid="coding-ai-message-reference"
                  onClick={() => onOpenPath(reference.path, reference.startLine, reference.endLine)}
                  title={message.commit ? `${label} at ${shortCommit(message.commit)}` : label}
                >
                  {label}
                </button>
              )
            })}
          </div>
        )}

        {message.attachments?.length > 0 && (
          <div className="assistant-message-attachments">
            {message.attachments.map((attachment) => (
              <MessageAttachment
                key={attachment._id}
                attachment={attachment}
                download={downloadCodingAttachment}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

export default memo(CodingMessage)
