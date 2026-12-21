import {
  Fragment,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import AI from '../../components/AI/AI'
import AssistantMarkdown from '../../components/AI/AssistantMarkdown'
import ActionConfirmCard from '../../components/AI/ActionConfirmCard'
import MessageAttachment from '../../components/AI/MessageAttachment'
import {
  getConversations,
  getConversation,
  createConversation,
  sendMessage,
  transcribeAudio,
  generateSpeech,
  deleteConversation,
} from '../../api/ai'
import { useTimeTracker } from '../../components/TimeTracker/useTimeTracker'
import { TIMER_ACTION_TYPES } from '../../utils/timerActionTypes'
import { COLUMN_ACTION_TYPES } from '../../utils/taskCategories'
import { useBoardColumns } from '../../components/BoardColumns/useBoardColumns'
import useStickToBottom from '../../components/AI/useStickToBottom'
import './Assistant.css'

// A message sent with only a file is saved as "[File: name]"; its
// attachment already shows the file, so that text is not shown as well
function isFileOnlyMessage(message) {
  return (
    message.attachments?.length === 1 &&
    message.content === `[File: ${message.attachments[0].name}]`
  )
}

function Assistant() {
  const { refreshActiveTimer } = useTimeTracker()
  const { refreshColumns } = useBoardColumns()
  const [conversations, setConversations] = useState([])
  const [activeConversation, setActiveConversation] = useState(null)
  const [messages, setMessages] = useState([])
  const [pendingActions, setPendingActions] = useState([])
  const [input, setInput] = useState('')

  const [loading, setLoading] = useState(true)
  const [messagesLoading, setMessagesLoading] = useState(false)
  const [sending, setSending] = useState(false)
  const [recording, setRecording] = useState(false)
  const [playingMessageId, setPlayingMessageId] = useState(null)
  const [speechLoadingMessageId, setSpeechLoadingMessageId] = useState(null)
  const [transcribing, setTranscribing] = useState(false)
  const [attachedFile, setAttachedFile] = useState(null)
  const [dragging, setDragging] = useState(false)
  const [conversationsOpen, setConversationsOpen] = useState(false)
  const [error, setError] = useState('')
  const messagesContainerRef = useRef(null)
  // Set right before a conversation is loaded/switched/cleared, so the
  // scroll effects below know to jump to the bottom instantly instead of
  // treating it as a new message that should scroll smoothly.
  const isConversationSwitchRef = useRef(false)
  // Tracks whether the user is currently scrolled near the bottom of the
  // message list, updated on every scroll (including programmatic ones).
  const isNearBottomRef = useRef(true)
  const mediaRecorderRef = useRef(null)
  const audioRef = useRef(null)
  const audioUrlRef = useRef(null)
  const audioChunksRef = useRef([])
  const fileInputRef = useRef(null)
  const textareaRef = useRef(null)
  // The conversation on screen, so an answer is only shown in the
  // conversation it was asked in
  const activeConversationIdRef = useRef('')
  // Grows with every conversation load and switch; a load only shows its
  // result when it is still the latest
  const loadRequestRef = useRef(0)

  useEffect(() => {
    activeConversationIdRef.current = activeConversation?._id
      ? String(activeConversation._id)
      : ''
  }, [activeConversation])

  // Only the latest load is shown, so a stale answer cannot switch back to
  // the first conversation after the user has opened another one
  useEffect(() => {
    let ignore = false

    async function loadConversations() {
      try {
        const data = await getConversations()

        if (ignore) {
          return
        }

        setConversations(data)

        if (data.length > 0) {
          await loadConversation(data[0]._id)
        }
      } catch (error) {
        if (!ignore) {
          setError(error.message)
        }
      } finally {
        if (!ignore) {
          setLoading(false)
        }
      }
    }

    loadConversations()

    return () => {
      ignore = true
    }
  }, [])

  // Jumps to the bottom of the message list instantly, before the browser
  // paints, so a freshly loaded or switched conversation never flashes its
  // beginning first. Only acts when isConversationSwitchRef was armed by
  // loadConversation/handleNewConversation/handleDeleteConversation.
  useLayoutEffect(() => {
    const container = messagesContainerRef.current

    if (!container || !isConversationSwitchRef.current) {
      return
    }

    container.scrollTop = container.scrollHeight
    // Content that loads later (images, highlighted code) keeps it there
    isNearBottomRef.current = true
  }, [messages])

  useStickToBottom(messagesContainerRef, isNearBottomRef)

  // Scrolls to the bottom smoothly when a new message-like event happens
  // (the user's own message, an assistant reply, an action-confirmation
  // result message, or the typing indicator appearing). The user's own
  // message always scrolls down; anything else only does if the user
  // was already near the bottom, so scrolling up to read history is not
  // interrupted.
  useEffect(() => {
    const container = messagesContainerRef.current

    if (!container) {
      return
    }

    if (isConversationSwitchRef.current) {
      isConversationSwitchRef.current = false
      return
    }

    const lastMessage = messages[messages.length - 1]
    const isOwnMessage = lastMessage?.role === 'user'

    if (isOwnMessage || isNearBottomRef.current) {
      container.scrollTo({
        top: container.scrollHeight,
        behavior: 'smooth',
      })
    }
  }, [messages, sending])

  // Keep the message input focused on page load, when a send or transcription
  // finishes, and when the active conversation changes. Only on pointer
  // devices, so the on-screen keyboard does not pop up on mobile.
  useEffect(() => {
    if (!window.matchMedia('(pointer: fine)').matches) {
      return
    }

    requestAnimationFrame(() => {
      const textarea = textareaRef.current

      if (textarea && !textarea.disabled) {
        textarea.focus({
          preventScroll: true,
        })
      }
    })
  }, [sending, transcribing, activeConversation])

  async function loadConversation(conversationId) {
    const request = ++loadRequestRef.current

    try {
      setMessagesLoading(true)
      setError('')

      const data = await getConversation(
        conversationId
      )

      if (loadRequestRef.current !== request) {
        return
      }

      isConversationSwitchRef.current = true
      setActiveConversation(data.conversation)
      setMessages(data.messages)
      setPendingActions(data.pendingActions || [])
      setConversationsOpen(false)
    } catch (error) {
      if (loadRequestRef.current === request) {
        setError(error.message)
      }
    } finally {
      if (loadRequestRef.current === request) {
        setMessagesLoading(false)
      }
    }
  }

  async function handleNewConversation() {
    // Not before the conversations have loaded: the first load would then
    // switch away from the new conversation
    if (loading) {
      return
    }

    try {
      setError('')

      const conversation =
        await createConversation()

      setConversations((current) => [
        conversation,
        ...current,
      ])

      // A conversation load still on its way must not replace this one
      loadRequestRef.current += 1
      setMessagesLoading(false)
      isConversationSwitchRef.current = true
      setActiveConversation(conversation)
      setMessages([])
      setPendingActions([])
      setConversationsOpen(false)
    } catch (error) {
      setError(error.message)
    }
  }

  async function handleDeleteConversation(
    conversationId
  ) {
    try {
      setError('')

      await deleteConversation(conversationId)

      const remaining =
        conversations.filter(
          (conversation) =>
            conversation._id !== conversationId
        )

      setConversations(remaining)

      if (
        activeConversation?._id ===
        conversationId
      ) {
        if (remaining.length > 0) {
          await loadConversation(
            remaining[0]._id
          )
        } else {
          loadRequestRef.current += 1
          setMessagesLoading(false)
          isConversationSwitchRef.current = true
          setActiveConversation(null)
          setMessages([])
          setPendingActions([])
        }
      }
    } catch (error) {
      setError(error.message)
    }
  }

  function processFile(file) {
    if (!file) {
      return
    }

    const maxSize = 10 * 1024 * 1024

    if (file.size > maxSize) {
      setError('File is too large. Maximum size is 10 MB.')
      return
    }

    const allowedExtensions = [
      'pdf',
      'doc',
      'docx',
      'rtf',
      'odt',
      'ppt',
      'pptx',
      'xls',
      'xlsx',
      'csv',
      'tsv',
      'txt',
      'md',
      'json',
      'xml',
      'html',
      'css',
      'js',
      'jsx',
      'ts',
      'tsx',
      'py',
      'java',
      'c',
      'cpp',
      'h',
      'hpp',
      'php',
      'sql',
      'jpg',
      'jpeg',
      'png',
      'gif',
      'webp',
    ]

    const extension =
      file.name.split('.').pop()?.toLowerCase() || ''

    if (!allowedExtensions.includes(extension)) {
      setError('This file type is not supported.')
      return
    }

    setError('')

    const reader = new FileReader()

    reader.onload = () => {
      setAttachedFile({
        name: file.name,
        type: file.type || 'application/octet-stream',
        size: file.size,
        data: reader.result,
      })
    }

    reader.onerror = () => {
      setError('Could not read the selected file.')
    }

    reader.readAsDataURL(file)
  }

  function handleFileChange(event) {
    processFile(event.target.files?.[0])
    event.target.value = ''
  }

  function handleDragEnter(event) {
    event.preventDefault()
    event.stopPropagation()
    setDragging(true)
  }

  function handleDragOver(event) {
    event.preventDefault()
    event.stopPropagation()
  }

  function handleDragLeave(event) {
    event.preventDefault()
    event.stopPropagation()

    if (
      !event.currentTarget.contains(
        event.relatedTarget
      )
    ) {
      setDragging(false)
    }
  }

  function handleDrop(event) {
    event.preventDefault()
    event.stopPropagation()
    setDragging(false)
    processFile(event.dataTransfer.files?.[0])
  }

  function removeAttachedFile() {
    setAttachedFile(null)
  }

  async function handleSubmit(event) {
    event.preventDefault()

    const content = input.trim()

    if (
      (!content && !attachedFile) ||
      sending ||
      transcribing ||
      // Not before the conversations have loaded: the first load would
      // then switch away from the conversation the message goes to
      loading
    ) {
      return
    }

    try {
      setError('')

      let conversation =
        activeConversation

      if (!conversation) {
        conversation =
          await createConversation()

        setConversations((current) => [
          conversation,
          ...current,
        ])

        // A conversation load still on its way must not replace this one
        loadRequestRef.current += 1
        setMessagesLoading(false)
        setActiveConversation(conversation)
      }

      setInput('')
      setSending(true)

      const fileForMessage = attachedFile
      setAttachedFile(null)

      // Shown until the server answers; the attached file's name is shown
      // as a placeholder, and the saved attachment replaces it then
      const userMessage = {
        _id: `temp-user-${Date.now()}`,
        role: 'user',
        content:
          content ||
          `📎 ${fileForMessage.name}`,
        pendingFileName:
          content && fileForMessage ? fileForMessage.name : null,
      }

      setMessages((current) => [
        ...current,
        userMessage,
      ])

      const data = await sendMessage(
        conversation._id,
        content,
        fileForMessage
      )

      const assistantMessage =
        data.assistantMessage

      // The user may have opened another conversation meanwhile. The
      // server has saved the answer in its own conversation, so it is
      // only shown when that conversation is still on screen.
      const stillOpen =
        activeConversationIdRef.current === String(conversation._id)

      if (stillOpen) {
        setMessages((current) => [
          ...current.filter(
            (message) =>
              message._id !== userMessage._id &&
              // Already there when the conversation was opened again
              // after the server saved the message
              message._id !== data.userMessage?._id &&
              message._id !== assistantMessage?._id
          ),
          data.userMessage,
          assistantMessage,
        ])
      }

      if (stillOpen && data.pendingActions?.length > 0) {
        setPendingActions((current) => [
          ...current,
          ...data.pendingActions,
        ])
      }

      setConversations((current) =>
        current.map((item) =>
          item._id === conversation._id
            ? {
                ...item,
                title:
                  conversation.title ===
                    'New conversation'
                    ? (
                        content ||
                        fileForMessage?.name ||
                        'File attachment'
                      ).slice(0, 60)
                    : item.title,
                updatedAt: new Date().toISOString(),
              }
            : item
        )
      )
    } catch (error) {
      setError(error.message)
    } finally {
      setSending(false)
    }
  }

  function handleActionUpdate(updatedAction, message) {
    setPendingActions((current) =>
      current.map((action) =>
        action._id === updatedAction._id
          ? updatedAction
          : action
      )
    )

    // Added the same way a new message from sendMessage is: appending to
    // messages already triggers the existing scroll-into-view effect.
    if (message) {
      setMessages((current) => [...current, message])
    }

    // Timer actions change state the TimeTracker context already holds, so
    // re-sync it immediately instead of waiting for a reload.
    if (
      TIMER_ACTION_TYPES.includes(updatedAction.type) &&
      updatedAction.status === 'executed'
    ) {
      refreshActiveTimer()
    }

    // Likewise for actions that add board columns, so every view shows
    // the new columns at once.
    if (
      COLUMN_ACTION_TYPES.includes(updatedAction.type) &&
      updatedAction.status === 'executed'
    ) {
      refreshColumns().catch((refreshError) => {
        console.error(
          'Failed to refresh board columns:',
          refreshError
        )
      })
    }
  }

  async function handleStartRecording() {
    if (
      recording ||
      sending ||
      transcribing ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      return
    }

    try {
      setError('')

      const stream =
        await navigator.mediaDevices.getUserMedia({
          audio: true,
        })

      const mediaRecorder =
        new MediaRecorder(stream)

      mediaRecorderRef.current =
        mediaRecorder

      audioChunksRef.current = []

      mediaRecorder.ondataavailable = (
        event
      ) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(
            event.data
          )
        }
      }

      mediaRecorder.onstop = async () => {
        try {
          setTranscribing(true)

          const audioBlob =
            new Blob(
              audioChunksRef.current,
              {
                type:
                  mediaRecorder.mimeType ||
                  'audio/webm',
              }
            )

          const reader =
            new FileReader()

          reader.onloadend = async () => {
            try {
              const result =
                await transcribeAudio(
                  reader.result
                )

              if (result.text) {
                setInput((current) =>
                  current
                    ? `${current} ${result.text}`
                    : result.text
                )
              }
            } catch (error) {
              setError(error.message)
            } finally {
              setTranscribing(false)
            }
          }

          reader.readAsDataURL(audioBlob)
        } catch (error) {
          setError(error.message)
          setTranscribing(false)
        } finally {
          stream
            .getTracks()
            .forEach((track) =>
              track.stop()
            )
        }
      }

      mediaRecorder.start()
      setRecording(true)
    } catch {
      setError(
        'Microphone access was denied or unavailable.'
      )
    }
  }

  function handleStopRecording() {
    if (
      !mediaRecorderRef.current ||
      !recording
    ) {
      return
    }

    mediaRecorderRef.current.stop()
    mediaRecorderRef.current = null
    setRecording(false)
  }

  async function handlePlayMessage(message) {
    if (speechLoadingMessageId === message._id) {
      return
    }

    if (playingMessageId === message._id) {
      audioRef.current?.pause()
      audioRef.current = null
      setPlayingMessageId(null)
      return
    }

    if (audioRef.current) {
      audioRef.current.pause()
      audioRef.current = null
    }

    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current)
      audioUrlRef.current = null
    }

    try {
      setError('')
      setSpeechLoadingMessageId(message._id)

      const audioBlob = await generateSpeech(message.content)
      const audioUrl = URL.createObjectURL(audioBlob)
      audioUrlRef.current = audioUrl

      const audio = new Audio(audioUrl)
      audioRef.current = audio

      audio.onended = () => {
        setPlayingMessageId(null)
        audioRef.current = null

        if (audioUrlRef.current) {
          URL.revokeObjectURL(audioUrlRef.current)
          audioUrlRef.current = null
        }
      }

      audio.onerror = () => {
        setPlayingMessageId(null)
        audioRef.current = null

        if (audioUrlRef.current) {
          URL.revokeObjectURL(audioUrlRef.current)
          audioUrlRef.current = null
        }

        setError('Speech playback failed.')
      }

      setPlayingMessageId(message._id)
      await audio.play()
    } catch (error) {
      setError(error.message)
      setPlayingMessageId(null)
    } finally {
      setSpeechLoadingMessageId(null)
    }
  }

  function handleKeyDown(event) {
    if (
      event.key === 'Enter' &&
      !event.shiftKey
    ) {
      event.preventDefault()
      handleSubmit(event)
    }
  }

  return (
    <main className="assistant-page">
      <div className="assistant-header">
        <div>
          <div className="assistant-kicker">
            WORKSPACE
          </div>

          <h1 className="assistant-title">
            AI Assistant
          </h1>

          <p className="assistant-description">
            Work with Kreniter across your
            projects, tasks and notes.
          </p>
        </div>

        <button
          type="button"
          className="assistant-new-button"
          onClick={handleNewConversation}
          disabled={loading}
        >
          <span>+</span>
          New conversation
        </button>
      </div>

      <section className="assistant-workspace">
        {conversationsOpen && (
          <button
            type="button"
            className="assistant-conversations-overlay"
            aria-label="Close conversations"
            onClick={() => setConversationsOpen(false)}
          />
        )}

        <button
          type="button"
          className="assistant-conversations-toggle"
          onClick={() =>
            setConversationsOpen((current) => !current)
          }
          aria-label={
            conversationsOpen
              ? 'Close conversations'
              : 'Open conversations'
          }
          aria-expanded={conversationsOpen}
        >
          ☰
        </button>

        <aside className={`assistant-conversations ${conversationsOpen ? 'is-mobile-open' : ''}`}>
          <div className="assistant-sidebar-header">
            <span>CONVERSATIONS</span>
          </div>

          <div className="assistant-conversation-list">
            {loading ? (
              <div className="assistant-sidebar-empty">
                Loading...
              </div>
            ) : conversations.length === 0 ? (
              <div className="assistant-sidebar-empty">
                No conversations yet.
              </div>
            ) : (
              conversations.map(
                (conversation) => (
                  <div
                    key={conversation._id}
                    className={`assistant-conversation ${
                      activeConversation?._id ===
                      conversation._id
                        ? 'is-active'
                        : ''
                    }`}
                  >
                    <button
                      type="button"
                      className="assistant-conversation-button"
                      onClick={() =>
                        loadConversation(
                          conversation._id
                        )
                      }
                    >
                      <span className="assistant-conversation-title">
                        {conversation.title ||
                          'New conversation'}
                      </span>

                      <span className="assistant-conversation-date">
                        {new Date(
                          conversation.updatedAt
                        ).toLocaleDateString(
                          'fi-FI'
                        )}
                      </span>
                    </button>

                    <button
                      type="button"
                      className="assistant-delete-button"
                      onClick={() =>
                        handleDeleteConversation(
                          conversation._id
                        )
                      }
                      aria-label="Delete conversation"
                    >
                      ×
                    </button>
                  </div>
                )
              )
            )}
          </div>
        </aside>

        <section
          className={`assistant-chat ${
            dragging ? 'is-dragging' : ''
          }`}
          onDragEnter={handleDragEnter}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
        >
          {dragging && (
            <div className="assistant-drop-overlay">
              <div className="assistant-drop-overlay-content">
                <span>📎</span>
                Drop file to attach
              </div>
            </div>
          )}

          {messages.length > 0 && (
            <div className="assistant-chat-center">
              <AI />
            </div>
          )}

          <div
            className="assistant-messages"
            ref={messagesContainerRef}
          >
            {messagesLoading ? (
              <div className="assistant-loading">
                Loading conversation...
              </div>
            ) : messages.length === 0 ? (
              <div className="assistant-empty">
                <div className="assistant-empty-entity">
                  <AI />
                </div>

                <h2>
                  What are you working on today?
                </h2>

                <p>
                  Ask Kreniter about your
                  projects, tasks or ideas.
                </p>
              </div>
            ) : (
              <div className="assistant-message-list">
                {messages.map((message) => (
                  <Fragment key={message._id}>
                  <div
                    className={`assistant-message assistant-message-${message.role}`}
                  >
                    {message.role ===
                      'assistant' && (
                      <div className="assistant-message-icon">
                        <AI />
                      </div>
                    )}

                    {message.role ===
                      'assistant' ? (
                      <div className="assistant-message-body">
                        <div className="assistant-message-content">
                          <AssistantMarkdown>
                            {message.content}
                          </AssistantMarkdown>
                        </div>

                        {message.attachments?.map(
                          (attachment) => (
                            <MessageAttachment
                              key={attachment._id}
                              attachment={attachment}
                            />
                          )
                        )}

                        <button
                          type="button"
                          className="assistant-play-button"
                          onClick={() =>
                            handlePlayMessage(message)
                          }
                          disabled={
                            speechLoadingMessageId ===
                            message._id
                          }
                          aria-label={
                            playingMessageId ===
                            message._id
                              ? 'Stop playback'
                              : 'Play message'
                          }
                        >
                          {speechLoadingMessageId ===
                          message._id
                            ? '···'
                            : playingMessageId ===
                                message._id
                              ? '⏸'
                              : '▶'}
                        </button>
                      </div>
                    ) : (
                      <div className="assistant-message-user-body">
                        {!isFileOnlyMessage(message) && (
                          <div className="assistant-message-content">
                            {message.content}
                          </div>
                        )}

                        {message.pendingFileName && (
                          <div className="assistant-attachment-file">
                            <span
                              className="assistant-file-preview-icon"
                              aria-hidden="true"
                            >
                              📎
                            </span>
                            <span className="assistant-file-preview-name">
                              {message.pendingFileName}
                            </span>
                          </div>
                        )}

                        {message.attachments?.map(
                          (attachment) => (
                            <MessageAttachment
                              key={attachment._id}
                              attachment={attachment}
                            />
                          )
                        )}
                      </div>
                    )}
                  </div>

                  {pendingActions
                    .filter(
                      (action) =>
                        String(action.messageId) ===
                        String(message._id)
                    )
                    .map((action) => (
                      <ActionConfirmCard
                        key={action._id}
                        action={action}
                        onUpdate={handleActionUpdate}
                      />
                    ))}
                  </Fragment>
                ))}

                {sending && (
                  <div className="assistant-message assistant-message-assistant">
                    <div className="assistant-message-icon">
                      <AI />
                    </div>

                    <div className="assistant-typing">
                      <span />
                      <span />
                      <span />
                    </div>
                  </div>
                )}

              </div>
            )}
          </div>

          {error && (
            <div className="assistant-error">
              {error}
            </div>
          )}

          <form
            className="assistant-input-area"
            onSubmit={handleSubmit}
          >
            <input
              ref={fileInputRef}
              type="file"
              className="assistant-file-input"
              accept=".pdf,.doc,.docx,.rtf,.odt,.ppt,.pptx,.xls,.xlsx,.csv,.tsv,.txt,.md,.json,.xml,.html,.css,.js,.jsx,.ts,.tsx,.py,.java,.c,.cpp,.h,.hpp,.php,.sql,.jpg,.jpeg,.png,.gif,.webp"
              onChange={handleFileChange}
            />

            {attachedFile && (
              <div className="assistant-file-preview">
                <span className="assistant-file-preview-icon">
                  📎
                </span>

                <span className="assistant-file-preview-name">
                  {attachedFile.name}
                </span>

                <button
                  type="button"
                  className="assistant-file-remove"
                  onClick={removeAttachedFile}
                  disabled={sending}
                  aria-label="Remove attached file"
                >
                  ×
                </button>
              </div>
            )}

            <div className="assistant-input-wrapper">
              <button
                type="button"
                className="assistant-file-button"
                aria-label="Attach file"
                onClick={() =>
                  fileInputRef.current?.click()
                }
                disabled={
                  sending ||
                  recording ||
                  transcribing
                }
              >
                📎
              </button>

              <textarea
                ref={textareaRef}
                value={input}
                onChange={(event) =>
                  setInput(event.target.value)
                }
                onKeyDown={handleKeyDown}
                placeholder="Ask Kreniter anything..."
                aria-label="Message Kreniter"
                rows={1}
                disabled={
                  sending || recording || transcribing
                }
              />

              <button
                type="button"
                className={`assistant-mic-button ${
                  recording
                    ? 'is-recording'
                    : ''
                }`}
                onClick={
                  recording
                    ? handleStopRecording
                    : handleStartRecording
                }
                disabled={sending || transcribing}
                aria-label={
                  recording
                    ? 'Stop recording'
                    : 'Start voice input'
                }
              >
                {recording ? '■' : '🎤'}
              </button>

              <button
                type="submit"
                className="assistant-send-button"
                disabled={
                  sending ||
                  recording ||
                  transcribing ||
                  loading ||
                  (!input.trim() && !attachedFile)
                }
                aria-label="Send message"
              >
                →
              </button>
            </div>

            <div className="assistant-input-hint">
              Enter to send · Shift + Enter
              for a new line
            </div>
          </form>
        </section>
      </section>
    </main>
  )
}

export default Assistant