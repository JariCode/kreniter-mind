import { useMemo } from 'react'
import ReactMarkdown from 'react-markdown'
import CodeBlock from './CodeBlock'

// Only fully-qualified http(s) links are ever turned into clickable
// anchors. new URL() without a base throws for relative or scheme-less
// hrefs, so those are rejected along with javascript:, data:, mailto:, etc.
function isAllowedLinkHref(href) {
  if (typeof href !== 'string') {
    return false
  }

  try {
    const url = new URL(href)

    return url.protocol === 'http:' || url.protocol === 'https:'
  } catch {
    return false
  }
}

function MarkdownLink({ href, children }) {
  if (!isAllowedLinkHref(href)) {
    return <span>{children}</span>
  }

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
    >
      {children}
    </a>
  )
}

// The file path of a code block's info string (```js src/app.js): its
// first word after the language, if it looks like a relative path
function codeBlockPath(meta) {
  const first = String(meta || '').trim().split(/\s+/)[0] || ''

  return /^[\w.@+-]+(\/[\w.@+-]+)*$/.test(first) && !first.startsWith('.')
    ? first
    : ''
}

// A fenced code block (<pre><code class="language-x">) as a CodeBlock,
// with a Copy button and colored diff lines
function MarkdownCodeBlock({ children, node, options }) {
  const codeElement = Array.isArray(children) ? children[0] : children
  const className = codeElement?.props?.className || ''
  const content = codeElement?.props?.children
  const code = Array.isArray(content) ? content.join('') : String(content ?? '')
  const language = className.match(/language-([\w+-]+)/)?.[1] || ''
  const filePath = codeBlockPath(node?.children?.[0]?.data?.meta)

  return (
    <CodeBlock
      language={language}
      code={code}
      filePath={filePath}
      options={options}
    />
  )
}

// `src/app.js`, `src/app.js:42` or `src/app.js:42-50`
const PATH_REFERENCE = /^([\w.@+-]+(?:\/[\w.@+-]+)*)(?::(\d+)(?:-(\d+))?)?$/

// Inline code. A repository path the answer mentions (one of the
// message's fileRefs, which the server checked exist) opens in the file
// viewer.
function MarkdownInlineCode({ children, options }) {
  const text = Array.isArray(children) ? children.join('') : String(children ?? '')
  const match = text.match(PATH_REFERENCE)

  if (match && options?.onOpenPath && (options.fileRefs || []).includes(match[1])) {
    const startLine = match[2] ? Number(match[2]) : null
    const endLine = match[3] ? Number(match[3]) : startLine

    return (
      <button
        type="button"
        className="assistant-path-link"
        data-testid="assistant-path-link"
        onClick={() => options.onOpenPath(match[1], startLine, endLine)}
        title={`Open ${text}`}
      >
        <code>{text}</code>
      </button>
    )
  }

  return <code>{children}</code>
}

const markdownComponents = {
  a: MarkdownLink,
}

const codeBlockMarkdownComponents = {
  a: MarkdownLink,
  pre: MarkdownCodeBlock,
}

// Renders an assistant reply as markdown, without raw HTML (no rehype-raw),
// without images, and with links opening only on click in a new tab. With
// codeBlocks, fenced code blocks get a Copy button and diffs are colored
// (Coding AI). codeOptions (Coding AI): { fileRefs, onOpenPath, checkPatch }
// for path links, opening code block files and checking diffs.
function AssistantMarkdown({ children, codeBlocks = false, codeOptions = null }) {
  const components = useMemo(() => {
    if (!codeBlocks) {
      return markdownComponents
    }

    if (!codeOptions) {
      return codeBlockMarkdownComponents
    }

    return {
      a: MarkdownLink,
      pre: (props) => <MarkdownCodeBlock {...props} options={codeOptions} />,
      code: (props) => <MarkdownInlineCode {...props} options={codeOptions} />,
    }
  }, [codeBlocks, codeOptions])

  return (
    <ReactMarkdown components={components} disallowedElements={['img']}>
      {children}
    </ReactMarkdown>
  )
}

export default AssistantMarkdown
