import { useRef, useState } from 'react'
import { formatBytes, lineLabel } from './codingFormat'
import {
  ACCEPT,
  MAX_ATTACHMENTS,
  MAX_MESSAGE_CHARS,
  PASTE_ATTACHMENT_CHARS,
  attachmentProblem,
} from './codingLimits'

function readAsDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()

    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(new Error('The file could not be read.'))
    reader.readAsDataURL(blob)
  })
}

let nextAttachmentId = 1

// The message box. references: repository lines added as context;
// attachments: files to send ({ id, name, size, data, pasted }). onSend
// gets { content, references, files }; onStop stops waiting for the
// answer.
function Composer({
  value,
  onChange,
  references,
  onRemoveReference,
  onOpenReference,
  attachments,
  onAttachmentsChange,
  disabled,
  sending,
  placeholder,
  onSend,
  onStop,
  textareaRef,
}) {
  const [problem, setProblem] = useState('')
  // A long paste that may become an attachment: { text }; after it did:
  // { text, previousValue, attachmentId, done: true }
  const [pasteOffer, setPasteOffer] = useState(null)
  const fileInputRef = useRef(null)

  async function addFiles(fileList) {
    const files = [...fileList]
    const room = MAX_ATTACHMENTS - attachments.length

    if (files.length > room) {
      setProblem(`At most ${MAX_ATTACHMENTS} files per message.`)
      return
    }

    for (const file of files) {
      const issue = attachmentProblem(file.name, file.size)

      if (issue) {
        setProblem(issue)
        return
      }
    }

    try {
      const added = await Promise.all(
        files.map(async (file) => ({
          id: nextAttachmentId++,
          name: file.name,
          size: file.size,
          data: await readAsDataUrl(file),
          pasted: false,
        }))
      )

      setProblem('')
      onAttachmentsChange([...attachments, ...added])
    } catch (error) {
      setProblem(error.message)
    }
  }

  function handleFileInput(event) {
    addFiles(event.target.files)
    event.target.value = ''
  }

  function handlePaste(event) {
    const text = event.clipboardData?.getData('text/plain') || ''

    if (text.length > PASTE_ATTACHMENT_CHARS) {
      setPasteOffer({ text })
    }
  }

  async function handlePasteToAttachment() {
    const { text } = pasteOffer
    const blob = new Blob([text], { type: 'text/plain' })
    const issue =
      attachments.length >= MAX_ATTACHMENTS
        ? `At most ${MAX_ATTACHMENTS} files per message.`
        : attachmentProblem('pasted.txt', blob.size)

    if (issue) {
      setProblem(issue)
      return
    }

    const index = value.lastIndexOf(text)
    const nextValue =
      index === -1 ? value : value.slice(0, index) + value.slice(index + text.length)
    const attachment = {
      id: nextAttachmentId++,
      name: 'pasted.txt',
      size: blob.size,
      data: await readAsDataUrl(blob),
      pasted: true,
    }

    onAttachmentsChange([...attachments, attachment])
    onChange(nextValue)
    setProblem('')
    setPasteOffer({ text, previousValue: value, attachmentId: attachment.id, done: true })
  }

  function handlePasteUndo() {
    onAttachmentsChange(
      attachments.filter((attachment) => attachment.id !== pasteOffer.attachmentId)
    )
    onChange(pasteOffer.previousValue)
    setPasteOffer(null)
  }

  const canSend =
    !disabled &&
    !sending &&
    (value.trim().length > 0 || attachments.length > 0) &&
    value.length <= MAX_MESSAGE_CHARS

  function handleSubmit(event) {
    event.preventDefault()

    if (!canSend) {
      return
    }

    setPasteOffer(null)
    onSend()
  }

  function handleKeyDown(event) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      handleSubmit(event)
    }
  }

  return (
    <form className="coding-composer" id="coding-ai-form" onSubmit={handleSubmit}>
      {(references.length > 0 || attachments.length > 0) && (
        <div className="coding-composer-chips" id="coding-ai-composer-chips">
          {references.map((reference, index) => {
            const label = lineLabel(reference.path, reference.startLine, reference.endLine)

            return (
              <span key={label} className="coding-chip is-reference" data-testid="coding-ai-reference-chip">
                <button
                  type="button"
                  className="coding-chip-label"
                  onClick={() => onOpenReference(reference)}
                  title={`Open ${label}`}
                >
                  {label}
                </button>
                <button
                  type="button"
                  className="coding-chip-remove"
                  onClick={() => onRemoveReference(index)}
                  aria-label={`Remove ${label}`}
                  disabled={sending}
                >
                  ×
                </button>
              </span>
            )
          })}

          {attachments.map((attachment) => (
            <span key={attachment.id} className="coding-chip is-attachment" data-testid="coding-ai-attachment-chip">
              <span className="coding-chip-label">
                {`${attachment.name} · ${formatBytes(attachment.size)}`}
              </span>
              <button
                type="button"
                className="coding-chip-remove"
                onClick={() =>
                  onAttachmentsChange(attachments.filter((item) => item.id !== attachment.id))
                }
                aria-label={`Remove ${attachment.name}`}
                disabled={sending}
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}

      {pasteOffer && (
        <div className="coding-composer-offer" id="coding-ai-paste-offer" role="status">
          {pasteOffer.done ? (
            <>
              <span>The pasted text is attached as pasted.txt.</span>
              <button type="button" className="coding-link-button" id="coding-ai-paste-undo" onClick={handlePasteUndo}>
                Undo
              </button>
            </>
          ) : (
            <>
              <span>{`You pasted ${pasteOffer.text.length.toLocaleString('en')} characters.`}</span>
              <button
                type="button"
                className="coding-link-button"
                id="coding-ai-paste-to-attachment"
                onClick={handlePasteToAttachment}
              >
                Add as attachment (pasted.txt)
              </button>
              <button
                type="button"
                className="coding-link-button"
                onClick={() => setPasteOffer(null)}
                aria-label="Keep the pasted text in the message"
              >
                Keep in message
              </button>
            </>
          )}
        </div>
      )}

      {problem && (
        <div className="coding-composer-problem" id="coding-ai-attachment-error" role="alert">
          {problem}
        </div>
      )}

      <div className="coding-composer-box">
        <textarea
          ref={textareaRef}
          id="coding-ai-input"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          placeholder={placeholder}
          aria-label="Message Coding AI"
          rows={3}
          maxLength={MAX_MESSAGE_CHARS}
          disabled={disabled || sending}
          spellCheck="true"
        />

        <div className="coding-composer-actions">
          <input
            ref={fileInputRef}
            type="file"
            id="coding-ai-file-input"
            className="coding-visually-hidden"
            accept={ACCEPT}
            multiple
            onChange={handleFileInput}
            tabIndex={-1}
            aria-hidden="true"
          />
          <button
            type="button"
            className="coding-button"
            id="coding-ai-attach"
            onClick={() => fileInputRef.current?.click()}
            disabled={disabled || sending || attachments.length >= MAX_ATTACHMENTS}
            title="Attach code, a log or a screenshot (at most 3)"
          >
            Attach
          </button>

          {sending ? (
            <button
              type="button"
              className="coding-button is-danger"
              id="coding-ai-stop"
              onClick={onStop}
            >
              Stop
            </button>
          ) : (
            <button
              type="submit"
              className="coding-button is-primary"
              id="coding-ai-send"
              disabled={!canSend}
            >
              Send
            </button>
          )}
        </div>
      </div>

      <div className="coding-composer-hint">
        Enter to send · Shift + Enter for a new line · Ctrl+P to go to a file
      </div>
    </form>
  )
}

export default Composer
