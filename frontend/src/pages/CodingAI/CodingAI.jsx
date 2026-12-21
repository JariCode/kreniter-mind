import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import AI from '../../components/AI/AI'
import {
  checkCodingPatch,
  createCodingConversation,
  deleteCodingConversation,
  getCodingConversation,
  getCodingConversations,
  getCodingProjects,
  sendCodingMessage,
} from '../../api/codingAi'
import { getRepoFile } from '../../api/codingRepo'
import CodingMessage from './CodingMessage'
import Composer from './Composer'
import { MAX_REFERENCES } from './codingLimits'
import FileTree from './FileTree'
import FileViewer from './FileViewer'
import QuickOpen from './QuickOpen'
import RepoSearch from './RepoSearch'
import { lineLabel, shortCommit } from './codingFormat'
import { getPendingAnswer, trackPendingAnswer } from './pendingAnswers'
import useStickToBottom from '../../components/AI/useStickToBottom'
import '../AI/Assistant.css'
import './CodingAI.css'

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

// Coding AI: questions about the code of a project's public GitHub
// repository, in an editor-like page: the repository's files on the left,
// the conversation in the middle and open files on the right. The AI and
// the file browser only read the repository (from the server's clone);
// suggested changes come as diffs the user applies themselves. Nothing is
// kept in the browser's storage: everything lives in this page's state.
function CodingAI() {
  const [projects, setProjects] = useState([])
  const [projectsLoading, setProjectsLoading] = useState(true)
  const [selectedProjectId, setSelectedProjectId] = useState('')
  const [conversations, setConversations] = useState([])
  const [conversationsLoading, setConversationsLoading] = useState(false)
  const [activeConversation, setActiveConversation] = useState(null)
  const [messages, setMessages] = useState([])
  const [messagesLoading, setMessagesLoading] = useState(false)
  const [input, setInput] = useState('')
  const [references, setReferences] = useState([])
  const [attachments, setAttachments] = useState([])
  const [sending, setSending] = useState(false)
  const [statusText, setStatusText] = useState('')
  const [error, setError] = useState('')
  const [repoSummary, setRepoSummary] = useState(null)
  const [treeRefreshKey, setTreeRefreshKey] = useState(0)
  const [explorerMode, setExplorerMode] = useState('files')
  const [tabs, setTabs] = useState([])
  const [activePath, setActivePath] = useState('')
  const [selection, setSelection] = useState(null)
  const [quickOpenOpen, setQuickOpenOpen] = useState(false)
  // Below 1100 px one pane is shown at a time
  const [activePane, setActivePane] = useState('chat')

  const messagesContainerRef = useRef(null)
  const isConversationSwitchRef = useRef(false)
  const isNearBottomRef = useRef(true)
  const textareaRef = useRef(null)
  const abortControllerRef = useRef(null)
  // The project being shown, so a slow answer for a project the user has
  // already left is ignored
  const loadingProjectRef = useRef('')
  const repoSummaryRef = useRef(null)
  // The paths of the open tabs, so opening a file twice at once makes one
  // tab
  const openPathsRef = useRef(new Set())
  const isMountedRef = useRef(true)
  // The conversation being shown, for an answer that arrives later
  const activeConversationIdRef = useRef('')
  // Grows with every conversation load and switch; see loadConversation
  const loadRequestRef = useRef(0)

  const selectedProject = projects.find(
    (project) => project._id === selectedProjectId
  )
  const canAsk = Boolean(selectedProject?.supported)
  const currentCommit = repoSummary?.commit || ''

  // Waits for an answer that was asked before the page was left (or in
  // another conversation's view) and shows it when it arrives. The Stop
  // button stops it as usual.
  const followPendingAnswer = useCallback(async (conversationId, pendingAnswer) => {
    abortControllerRef.current = pendingAnswer.controller
    setSending(true)

    try {
      await pendingAnswer.promise
    } catch {
      // A stopped or failed answer: the conversation is read again below
    }

    if (abortControllerRef.current === pendingAnswer.controller) {
      abortControllerRef.current = null
    }

    if (!isMountedRef.current) {
      return
    }

    setSending(false)

    if (pendingAnswer.controller.signal.aborted) {
      setStatusText('Stopped. No answer was saved.')
      await wait(800)
    }

    if (activeConversationIdRef.current !== String(conversationId)) {
      return
    }

    try {
      const data = await getCodingConversation(conversationId)

      if (activeConversationIdRef.current === String(conversationId)) {
        setMessages(data.messages)
        setActiveConversation(data.conversation)
        setConversations((current) =>
          current.map((item) => (item._id === data.conversation._id ? data.conversation : item))
        )
      }
    } catch (loadError) {
      setError(loadError.message)
    }
  }, [])

  // Only the latest conversation load is shown, and only while its project
  // is still the chosen one, so a slow answer cannot open a conversation
  // the user has already left
  const loadConversation = useCallback(async (conversationId) => {
    const request = ++loadRequestRef.current
    const projectId = loadingProjectRef.current

    function isStale() {
      return (
        loadRequestRef.current !== request ||
        loadingProjectRef.current !== projectId
      )
    }

    try {
      setMessagesLoading(true)
      setError('')

      const data = await getCodingConversation(conversationId)

      if (isStale()) {
        return
      }

      isConversationSwitchRef.current = true
      activeConversationIdRef.current = String(data.conversation._id)
      setActiveConversation(data.conversation)
      setMessages(data.messages)

      const pendingAnswer = getPendingAnswer(conversationId)

      if (pendingAnswer) {
        followPendingAnswer(conversationId, pendingAnswer)
      }
    } catch (loadError) {
      if (!isStale()) {
        setError(loadError.message)
      }
    } finally {
      if (loadRequestRef.current === request) {
        setMessagesLoading(false)
      }
    }
  }, [followPendingAnswer])

  const loadProjectConversations = useCallback(
    async (projectId) => {
      loadingProjectRef.current = projectId
      // A conversation load still on its way belongs to the old project
      loadRequestRef.current += 1
      setMessagesLoading(false)
      isConversationSwitchRef.current = true
      setActiveConversation(null)
      setMessages([])
      setConversations([])

      if (!projectId) {
        return
      }

      try {
        setConversationsLoading(true)
        setError('')

        const data = await getCodingConversations(projectId)

        if (loadingProjectRef.current !== projectId) {
          return
        }

        setConversations(data)

        if (data.length > 0) {
          await loadConversation(data[0]._id)
        }
      } catch (loadError) {
        setError(loadError.message)
      } finally {
        if (loadingProjectRef.current === projectId) {
          setConversationsLoading(false)
        }
      }
    },
    [loadConversation]
  )

  // Only the latest load is shown, so a stale answer cannot switch back to
  // the first project after the user has chosen another one
  useEffect(() => {
    let ignore = false

    async function loadProjects() {
      try {
        const data = await getCodingProjects()

        if (ignore) {
          return
        }

        setProjects(data)

        // The first project Coding AI can read, if any
        const firstSupported = data.find((project) => project.supported)

        if (firstSupported) {
          setSelectedProjectId(firstSupported._id)
          await loadProjectConversations(firstSupported._id)
        }
      } catch (loadError) {
        if (!ignore) {
          setError(loadError.message)
        }
      } finally {
        if (!ignore) {
          setProjectsLoading(false)
        }
      }
    }

    loadProjects()

    return () => {
      ignore = true
    }
  }, [loadProjectConversations])

  useEffect(() => {
    activeConversationIdRef.current = activeConversation?._id
      ? String(activeConversation._id)
      : ''
  }, [activeConversation])

  // Leaving the page does not stop an answer (pendingAnswers.js); only the
  // Stop button does. Set the flag on mount too: StrictMode runs the
  // cleanup right after the first mount in development
  useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
    }
  }, [])

  // Ctrl+P / ⌘P: go to file
  useEffect(() => {
    function handleKeyDown(event) {
      if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'p') {
        if (!canAsk) {
          return
        }

        event.preventDefault()
        setQuickOpenOpen(true)
      }
    }

    window.addEventListener('keydown', handleKeyDown)

    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [canAsk])

  // A switched or freshly loaded conversation starts at its end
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

  // A new message scrolls down smoothly, unless the user has scrolled up
  // to read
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

    if (lastMessage?.role === 'user' || isNearBottomRef.current) {
      container.scrollTo({ top: container.scrollHeight, behavior: 'smooth' })
    }
  }, [messages, sending])

  const handleSummary = useCallback((summary) => {
    repoSummaryRef.current = summary
    setRepoSummary(summary)
  }, [])

  // A newer commit seen in an answer or a file: the status bar and the
  // change notices follow it
  const noteCommit = useCallback((commit) => {
    if (!commit || repoSummaryRef.current?.commit === commit) {
      return
    }

    const summary = { ...(repoSummaryRef.current || {}), commit }

    repoSummaryRef.current = summary
    setRepoSummary(summary)
  }, [])

  function focusInput() {
    requestAnimationFrame(() => textareaRef.current?.focus({ preventScroll: true }))
  }

  function resetWorkspace() {
    openPathsRef.current = new Set()
    setTabs([])
    setActivePath('')
    setSelection(null)
    setReferences([])
    setAttachments([])
    setRepoSummary(null)
    repoSummaryRef.current = null
    setQuickOpenOpen(false)
    setStatusText('')
  }

  function handleProjectChange(event) {
    const projectId = event.target.value

    setSelectedProjectId(projectId)
    setInput('')
    resetWorkspace()
    loadProjectConversations(projectId)
  }

  function handleConversationChange(event) {
    const conversationId = event.target.value

    if (conversationId) {
      loadConversation(conversationId)
    }
  }

  async function handleNewConversation() {
    if (!canAsk) {
      return
    }

    const projectId = selectedProjectId

    try {
      setError('')

      const conversation = await createCodingConversation(projectId)

      // Another project was chosen meanwhile: the conversation is saved
      // in its own project and shows there
      if (loadingProjectRef.current !== projectId) {
        return
      }

      setConversations((current) => [conversation, ...current])
      // A conversation load still on its way must not replace this one
      loadRequestRef.current += 1
      setMessagesLoading(false)
      isConversationSwitchRef.current = true
      setActiveConversation(conversation)
      setMessages([])
      setActivePane('chat')
      focusInput()
    } catch (createError) {
      setError(createError.message)
    }
  }

  async function handleDeleteConversation() {
    const conversationId = activeConversation?._id

    if (!conversationId) {
      return
    }

    try {
      setError('')

      await deleteCodingConversation(conversationId)

      const remaining = conversations.filter(
        (conversation) => conversation._id !== conversationId
      )

      setConversations(remaining)

      if (remaining.length > 0) {
        await loadConversation(remaining[0]._id)
      } else {
        loadRequestRef.current += 1
        setMessagesLoading(false)
        isConversationSwitchRef.current = true
        setActiveConversation(null)
        setMessages([])
      }
    } catch (deleteError) {
      setError(deleteError.message)
    }
  }

  // Opens a repository file in the viewer (or switches to its tab), with
  // the given lines selected and scrolled to
  const openFile = useCallback(
    async (path, startLine = null, endLine = null) => {
      const projectId = loadingProjectRef.current

      setActivePath(path)
      setActivePane('viewer')

      if (startLine) {
        setSelection({ path, start: startLine, end: endLine || startLine })
      }

      if (openPathsRef.current.has(path)) {
        setTabs((current) =>
          current.map((tab) =>
            tab.path === path
              ? { ...tab, revealLine: startLine, revealKey: Date.now() }
              : tab
          )
        )

        return
      }

      openPathsRef.current.add(path)
      setTabs((current) => [
        ...current,
        { path, status: 'loading', revealLine: startLine, revealKey: Date.now() },
      ])

      try {
        const data = await getRepoFile(projectId, path)

        if (loadingProjectRef.current !== projectId) {
          return
        }

        noteCommit(data.commit)
        setTabs((current) =>
          current.map((tab) =>
            tab.path === path
              ? {
                  ...tab,
                  status: 'ready',
                  content: data.content,
                  lineCount: data.lineCount,
                  size: data.size,
                  commit: data.commit,
                }
              : tab
          )
        )
      } catch (loadError) {
        if (loadingProjectRef.current !== projectId) {
          return
        }

        setTabs((current) =>
          current.map((tab) =>
            tab.path === path
              ? {
                  ...tab,
                  status: 'error',
                  error: loadError.message,
                  reason: loadError.data?.reason || null,
                  commit: repoSummaryRef.current?.commit || null,
                }
              : tab
          )
        )
      }
    },
    [noteCommit]
  )

  function closeTab(path) {
    openPathsRef.current.delete(path)

    const index = tabs.findIndex((tab) => tab.path === path)
    const remaining = tabs.filter((tab) => tab.path !== path)

    setTabs(remaining)

    if (activePath === path) {
      setActivePath(remaining[Math.min(index, remaining.length - 1)]?.path || '')
    }

    if (selection?.path === path) {
      setSelection(null)
    }
  }

  function selectLines(path, start, end) {
    setSelection({ path, start, end })
  }

  function addReference(reference) {
    const label = lineLabel(reference.path, reference.startLine, reference.endLine)

    setActivePane('chat')

    if (references.some((item) => lineLabel(item.path, item.startLine, item.endLine) === label)) {
      focusInput()
      return
    }

    if (references.length >= MAX_REFERENCES) {
      setError(`At most ${MAX_REFERENCES} file references per message.`)
      return
    }

    setReferences([...references, reference])
    focusInput()
  }

  const checkPatch = useCallback(
    async (diff) => {
      if (!activeConversation?._id) {
        throw new Error('Open a conversation first.')
      }

      const result = await checkCodingPatch(activeConversation._id, diff)

      noteCommit(result.commit)

      return result
    },
    [activeConversation?._id, noteCommit]
  )

  async function handleSend() {
    const content = input.trim()

    if ((!content && attachments.length === 0) || sending || !canAsk) {
      return
    }

    const projectId = selectedProjectId
    const sentReferences = references
    const sentAttachments = attachments
    let conversation = activeConversation
    const controller = new AbortController()

    abortControllerRef.current = controller

    try {
      setSending(true)
      setError('')
      setStatusText('')

      if (!conversation) {
        conversation = await createCodingConversation(projectId)
        setConversations((current) => [conversation, ...current])
        // A conversation load still on its way must not replace this one
        loadRequestRef.current += 1
        setMessagesLoading(false)
        setActiveConversation(conversation)
      }

      const pendingMessage = {
        _id: `coding-pending-${Date.now()}`,
        role: 'user',
        content: content || sentAttachments.map((file) => `[File: ${file.name}]`).join(' '),
        references: sentReferences,
      }

      setMessages((current) => [...current, pendingMessage])
      setInput('')
      setReferences([])
      setAttachments([])

      const request = sendCodingMessage(
        conversation._id,
        {
          content,
          references: sentReferences.map(({ path, startLine, endLine }) => ({
            path,
            startLine,
            endLine,
          })),
          files: sentAttachments.map(({ name, data: fileData, pasted }) => ({
            name,
            data: fileData,
            pasted,
          })),
        },
        { signal: controller.signal }
      )

      // Goes on if the page is left; coming back shows it (pendingAnswers.js)
      trackPendingAnswer(conversation._id, request, controller)

      const data = await request

      // The page was left, or the user switched to another project
      // meanwhile: the answer is saved and shows when the conversation is
      // opened again. The same goes for another conversation of the
      // project that was opened while the question was on its way.
      if (
        !isMountedRef.current ||
        loadingProjectRef.current !== projectId ||
        activeConversationIdRef.current !== String(conversation._id)
      ) {
        return
      }

      noteCommit(data.repository?.commit)
      setMessages((current) => [
        ...current.filter((message) => message._id !== pendingMessage._id),
        data.userMessage,
        data.assistantMessage,
      ])
      setActiveConversation(data.conversation)
      setConversations((current) => [
        data.conversation,
        ...current.filter((item) => item._id !== data.conversation._id),
      ])
    } catch (sendError) {
      const stopped = controller.signal.aborted

      if (
        !isMountedRef.current ||
        loadingProjectRef.current !== projectId ||
        (conversation &&
          activeConversationIdRef.current !== String(conversation._id))
      ) {
        return
      }

      if (stopped) {
        setStatusText('Stopped. No answer was saved.')
        // The server saves the question before it asks the AI; give it a
        // moment to finish that
        await wait(800)
      } else {
        setError(sendError.message)
      }

      if (!conversation) {
        setInput(content)
        setReferences(sentReferences)
        setAttachments(sentAttachments)
        return
      }

      // The question may or may not have been saved (a repository or file
      // error is found before it is): show what the server has, and give
      // the question back if it was not saved
      try {
        const data = await getCodingConversation(conversation._id)
        const lastUser = [...data.messages].reverse().find((message) => message.role === 'user')
        const saved =
          lastUser &&
          (lastUser.content === content ||
            (!content && lastUser.attachments?.length === sentAttachments.length))

        setMessages(data.messages)
        setConversations((current) =>
          current.map((item) => (item._id === data.conversation._id ? data.conversation : item))
        )

        if (!saved) {
          setInput(content)
          setReferences(sentReferences)
          setAttachments(sentAttachments)
        }
      } catch {
        setMessages((current) =>
          current.filter((message) => !String(message._id).startsWith('coding-pending-'))
        )
        setInput(content)
        setReferences(sentReferences)
        setAttachments(sentAttachments)
      }
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null
      }

      setSending(false)
    }
  }

  function handleStop() {
    abortControllerRef.current?.abort()
  }

  const supportedProjects = projects.filter((project) => project.supported)
  const unsupportedProjects = projects.filter((project) => !project.supported)
  const repository = selectedProject?.supported ? selectedProject.repository : ''

  return (
    <main className={`coding-ide is-pane-${activePane}`} id="coding-ai-page">
      <header className="coding-ide-topbar">
        <h1 className="coding-ide-title" id="coding-ai-title">
          Coding AI
        </h1>

        <label className="coding-ide-field" htmlFor="coding-ai-project-select">
          <span className="coding-visually-hidden">Project</span>
          <select
            id="coding-ai-project-select"
            value={selectedProjectId}
            onChange={handleProjectChange}
            disabled={projectsLoading || sending}
          >
            <option value="">
              {projectsLoading ? 'Loading projects…' : 'Choose a project'}
            </option>

            {supportedProjects.map((project) => (
              <option key={project._id} value={project._id}>
                {project.name}
              </option>
            ))}

            {unsupportedProjects.length > 0 && (
              <optgroup label="No public GitHub repository">
                {unsupportedProjects.map((project) => (
                  <option key={project._id} value={project._id}>
                    {project.name}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </label>

        {repository && (
          <a
            className="coding-ide-repository"
            id="coding-ai-repository"
            href={`https://github.com/${repository}`}
            target="_blank"
            rel="noopener noreferrer"
            title="Open the repository on GitHub"
          >
            {repository}
            {repoSummary?.defaultBranch && (
              <span className="coding-ide-branch">{`@${repoSummary.defaultBranch}`}</span>
            )}
            {currentCommit && (
              <span className="coding-ide-commit" id="coding-ai-commit">
                {` · ${shortCommit(currentCommit)}`}
              </span>
            )}
          </a>
        )}

        <span className="coding-ide-spacer" />

        <label className="coding-ide-field" htmlFor="coding-ai-conversation-select">
          <span className="coding-visually-hidden">Conversation</span>
          <select
            id="coding-ai-conversation-select"
            value={activeConversation?._id || ''}
            onChange={handleConversationChange}
            disabled={!selectedProjectId || conversationsLoading || sending}
          >
            {!activeConversation && (
              <option value="">
                {conversationsLoading
                  ? 'Loading…'
                  : conversations.length === 0
                    ? 'No conversations yet'
                    : 'Choose a conversation'}
              </option>
            )}
            {conversations.map((conversation) => (
              <option key={conversation._id} value={conversation._id}>
                {`${conversation.title || 'New conversation'} · ${new Date(
                  conversation.updatedAt
                ).toLocaleDateString('fi-FI')}`}
              </option>
            ))}
          </select>
        </label>

        <button
          type="button"
          className="coding-button"
          id="coding-ai-new-conversation"
          onClick={handleNewConversation}
          disabled={!canAsk || sending}
        >
          New
        </button>

        <button
          type="button"
          className="coding-button"
          id="coding-ai-delete-conversation"
          onClick={handleDeleteConversation}
          disabled={!activeConversation || sending}
          aria-label="Delete conversation"
          title="Delete conversation"
        >
          Delete
        </button>

        <span className="coding-ide-badge" id="coding-ai-readonly-badge" title="Coding AI only reads the repository">
          Read-only
        </span>
      </header>

      <nav className="coding-ide-pane-tabs" aria-label="Coding AI panes">
        {[
          ['files', 'Files'],
          ['chat', 'Chat'],
          ['viewer', 'Viewer'],
        ].map(([pane, label]) => (
          <button
            key={pane}
            type="button"
            id={`coding-ai-pane-${pane}`}
            className={activePane === pane ? 'is-active' : ''}
            aria-pressed={activePane === pane}
            onClick={() => setActivePane(pane)}
          >
            {label}
          </button>
        ))}
      </nav>

      <div className="coding-ide-panes">
        <aside className="coding-explorer" id="coding-ai-explorer" aria-label="Repository">
          <div className="coding-explorer-header">
            <div className="coding-explorer-modes" role="group" aria-label="Explorer">
              <button
                type="button"
                id="coding-ai-explorer-files"
                className={explorerMode === 'files' ? 'is-active' : ''}
                aria-pressed={explorerMode === 'files'}
                onClick={() => setExplorerMode('files')}
              >
                Files
              </button>
              <button
                type="button"
                id="coding-ai-explorer-search"
                className={explorerMode === 'search' ? 'is-active' : ''}
                aria-pressed={explorerMode === 'search'}
                onClick={() => setExplorerMode('search')}
                disabled={!canAsk}
              >
                Search
              </button>
            </div>

            <button
              type="button"
              className="coding-icon-button"
              id="coding-ai-quick-open-button"
              onClick={() => setQuickOpenOpen(true)}
              disabled={!canAsk}
              title="Go to file (Ctrl+P)"
              aria-label="Go to file"
            >
              ⌕
            </button>
            <button
              type="button"
              className="coding-icon-button"
              id="coding-ai-refresh-tree"
              onClick={() => setTreeRefreshKey((key) => key + 1)}
              disabled={!canAsk}
              title="Reload the file list (checks for new commits)"
              aria-label="Reload the file list"
            >
              ↻
            </button>
          </div>

          <div className="coding-explorer-body">
            {!selectedProject ? (
              <div className="coding-tree-note">Choose a project.</div>
            ) : !canAsk ? (
              <div className="coding-tree-note is-error" id="coding-ai-project-help">
                {`${selectedProject.reason} Add the repository URL to the project on the Projects page.`}
              </div>
            ) : explorerMode === 'search' ? (
              <RepoSearch projectId={selectedProjectId} onOpenFile={openFile} />
            ) : (
              <FileTree
                key={selectedProjectId}
                projectId={selectedProjectId}
                activePath={activePath}
                onOpenFile={openFile}
                onSummary={handleSummary}
                refreshKey={treeRefreshKey}
              />
            )}
          </div>
        </aside>

        <section className="coding-chat" id="coding-ai-chat" aria-label="Conversation">
          {/* The same turning Kreniter figure behind the conversation as in
              the AI Assistant (Assistant.css .assistant-chat-center) */}
          {messages.length > 0 && (
            <div className="assistant-chat-center" aria-hidden="true">
              <AI />
            </div>
          )}

          <div
            className="coding-chat-messages"
            id="coding-ai-messages"
            ref={messagesContainerRef}
          >
            {messagesLoading ? (
              <div className="assistant-loading">Loading conversation…</div>
            ) : messages.length === 0 ? (
              <div className="coding-chat-empty" id="coding-ai-empty">
                <div className="assistant-empty-entity">
                  <AI />
                </div>

                {projectsLoading ? (
                  <h2>Loading projects…</h2>
                ) : supportedProjects.length === 0 ? (
                  <>
                    <h2>No repository to read yet</h2>
                    <p>
                      Add a public GitHub repository URL to a project on the
                      Projects page, e.g. https://github.com/owner/repository.
                    </p>
                  </>
                ) : !canAsk ? (
                  <>
                    <h2>Choose a project</h2>
                    <p>Pick a project with a public GitHub repository.</p>
                  </>
                ) : (
                  <>
                    <h2>What would you like to know about the code?</h2>
                    <p>
                      Ask how something works, where a bug comes from, or how
                      to change it. Select lines in a file to ask about them.
                      Suggested changes come as diffs you can check and apply
                      yourself.
                    </p>
                  </>
                )}
              </div>
            ) : (
              <div className="assistant-message-list">
                {messages.map((message) => (
                  <CodingMessage
                    key={message._id}
                    message={message}
                    currentCommit={currentCommit}
                    onOpenPath={openFile}
                    checkPatch={checkPatch}
                  />
                ))}

                {sending && (
                  <div className="assistant-message assistant-message-assistant" id="coding-ai-thinking">
                    <div className="assistant-message-icon">
                      <AI />
                    </div>

                    <div className="coding-ai-thinking">
                      <div className="assistant-typing">
                        <span />
                        <span />
                        <span />
                      </div>
                      <span className="coding-ai-thinking-text">Reading the repository…</span>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {error && (
            <div className="coding-chat-error" id="coding-ai-error" role="alert">
              {error}
            </div>
          )}

          <Composer
            value={input}
            onChange={setInput}
            references={references}
            onRemoveReference={(index) =>
              setReferences((current) => current.filter((_, itemIndex) => itemIndex !== index))
            }
            onOpenReference={(reference) =>
              openFile(reference.path, reference.startLine, reference.endLine)
            }
            attachments={attachments}
            onAttachmentsChange={setAttachments}
            disabled={!canAsk}
            sending={sending}
            placeholder={
              canAsk
                ? 'Ask about the code…'
                : 'Choose a project with a public GitHub repository'
            }
            onSend={handleSend}
            onStop={handleStop}
            textareaRef={textareaRef}
          />
        </section>

        <FileViewer
          tabs={tabs}
          activePath={activePath}
          repository={repository}
          selection={selection}
          onSelectTab={setActivePath}
          onCloseTab={closeTab}
          onSelectLines={selectLines}
          onAskFile={(path) => addReference({ path, startLine: null, endLine: null })}
          onAskLines={(path, startLine, endLine) => addReference({ path, startLine, endLine })}
        />
      </div>

      <footer className="coding-ide-status" id="coding-ai-status-bar">
        <span id="coding-ai-status" role="status">
          {sending ? 'Coding AI is reading the repository…' : statusText || 'Ready'}
        </span>
        <span className="coding-ide-status-note" id="coding-ai-readonly-note">
          Read-only: Coding AI never changes the repository or runs code.
        </span>
        {repoSummary?.fileCount !== undefined && (
          <span className="coding-ide-status-meta">
            {`${repoSummary.fileCount} files${
              repoSummary.filesOver1MB ? ` · ${repoSummary.filesOver1MB} over 1 MB` : ''
            }`}
          </span>
        )}
      </footer>

      {quickOpenOpen && canAsk && (
        <QuickOpen
          projectId={selectedProjectId}
          onOpenFile={openFile}
          onClose={() => setQuickOpenOpen(false)}
        />
      )}
    </main>
  )
}

export default CodingAI
