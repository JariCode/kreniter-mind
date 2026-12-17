// Syntax highlighting for Coding AI (lowlight, highlight.js grammars). It is
// loaded with a dynamic import the first time code is shown, so it is not in
// the app's main bundle. The result is a list of lines of plain-text tokens
// with class names: React renders them as text, never as HTML.

// Files larger than this are shown without highlighting
export const MAX_HIGHLIGHT_BYTES = 200 * 1024
// So are files with a line longer than this: highlight.js slows down
// sharply on one very long token (20 000 characters already take a
// second), which would freeze the page
const MAX_HIGHLIGHT_LINE_CHARS = 5000

// The registered languages, each with the grammar module that defines it
const GRAMMARS = {
  javascript: () => import('highlight.js/lib/languages/javascript'),
  typescript: () => import('highlight.js/lib/languages/typescript'),
  xml: () => import('highlight.js/lib/languages/xml'),
  css: () => import('highlight.js/lib/languages/css'),
  scss: () => import('highlight.js/lib/languages/scss'),
  json: () => import('highlight.js/lib/languages/json'),
  markdown: () => import('highlight.js/lib/languages/markdown'),
  python: () => import('highlight.js/lib/languages/python'),
  java: () => import('highlight.js/lib/languages/java'),
  c: () => import('highlight.js/lib/languages/c'),
  cpp: () => import('highlight.js/lib/languages/cpp'),
  csharp: () => import('highlight.js/lib/languages/csharp'),
  go: () => import('highlight.js/lib/languages/go'),
  rust: () => import('highlight.js/lib/languages/rust'),
  ruby: () => import('highlight.js/lib/languages/ruby'),
  php: () => import('highlight.js/lib/languages/php'),
  bash: () => import('highlight.js/lib/languages/bash'),
  sql: () => import('highlight.js/lib/languages/sql'),
  yaml: () => import('highlight.js/lib/languages/yaml'),
  ini: () => import('highlight.js/lib/languages/ini'),
  kotlin: () => import('highlight.js/lib/languages/kotlin'),
  swift: () => import('highlight.js/lib/languages/swift'),
  diff: () => import('highlight.js/lib/languages/diff'),
  dockerfile: () => import('highlight.js/lib/languages/dockerfile'),
}

// File extensions (and a few whole names) -> language
const EXTENSION_LANGUAGES = {
  js: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  jsx: 'javascript',
  ts: 'typescript',
  mts: 'typescript',
  cts: 'typescript',
  tsx: 'typescript',
  html: 'xml',
  htm: 'xml',
  xml: 'xml',
  svg: 'xml',
  vue: 'xml',
  css: 'css',
  scss: 'scss',
  json: 'json',
  md: 'markdown',
  markdown: 'markdown',
  py: 'python',
  java: 'java',
  c: 'c',
  h: 'c',
  cc: 'cpp',
  cpp: 'cpp',
  cxx: 'cpp',
  hpp: 'cpp',
  cs: 'csharp',
  go: 'go',
  rs: 'rust',
  rb: 'ruby',
  php: 'php',
  sh: 'bash',
  bash: 'bash',
  zsh: 'bash',
  sql: 'sql',
  yml: 'yaml',
  yaml: 'yaml',
  ini: 'ini',
  toml: 'ini',
  cfg: 'ini',
  kt: 'kotlin',
  kts: 'kotlin',
  swift: 'swift',
  diff: 'diff',
  patch: 'diff',
}

const FILE_NAME_LANGUAGES = {
  dockerfile: 'dockerfile',
  makefile: 'bash',
}

// Names used for code block languages -> language
const LANGUAGE_ALIASES = {
  js: 'javascript',
  jsx: 'javascript',
  javascript: 'javascript',
  node: 'javascript',
  ts: 'typescript',
  tsx: 'typescript',
  typescript: 'typescript',
  html: 'xml',
  xml: 'xml',
  svg: 'xml',
  css: 'css',
  scss: 'scss',
  json: 'json',
  md: 'markdown',
  markdown: 'markdown',
  py: 'python',
  python: 'python',
  java: 'java',
  c: 'c',
  cpp: 'cpp',
  'c++': 'cpp',
  cs: 'csharp',
  csharp: 'csharp',
  go: 'go',
  golang: 'go',
  rs: 'rust',
  rust: 'rust',
  rb: 'ruby',
  ruby: 'ruby',
  php: 'php',
  sh: 'bash',
  bash: 'bash',
  shell: 'bash',
  zsh: 'bash',
  console: 'bash',
  sql: 'sql',
  yml: 'yaml',
  yaml: 'yaml',
  ini: 'ini',
  toml: 'ini',
  kt: 'kotlin',
  kotlin: 'kotlin',
  swift: 'swift',
  diff: 'diff',
  patch: 'diff',
  dockerfile: 'dockerfile',
  docker: 'dockerfile',
}

// The language of a repository file, from its name only (never from its
// content), or null
export function languageForPath(path) {
  const name = String(path || '').split('/').pop().toLowerCase()

  if (FILE_NAME_LANGUAGES[name]) {
    return FILE_NAME_LANGUAGES[name]
  }

  const dot = name.lastIndexOf('.')

  return dot > 0 ? EXTENSION_LANGUAGES[name.slice(dot + 1)] || null : null
}

// The language of a code block's info string, or null
export function languageForName(language) {
  return LANGUAGE_ALIASES[String(language || '').toLowerCase()] || null
}

let lowlightPromise = null
const registered = new Map()

async function getLowlight() {
  if (!lowlightPromise) {
    lowlightPromise = import('lowlight').then(({ createLowlight }) =>
      createLowlight()
    )
  }

  return lowlightPromise
}

async function loadLanguage(language) {
  const lowlight = await getLowlight()

  if (!registered.has(language)) {
    registered.set(
      language,
      GRAMMARS[language]().then((module) => {
        lowlight.register(language, module.default)
      })
    )
  }

  await registered.get(language)

  return lowlight
}

// Flattens lowlight's tree into tokens { text, className } and splits
// them into lines
function treeToLines(tree) {
  const lines = [[]]

  function walk(node, classes) {
    if (node.type === 'text') {
      const parts = node.value.split('\n')

      parts.forEach((part, index) => {
        if (index > 0) {
          lines.push([])
        }

        if (part) {
          lines[lines.length - 1].push({
            text: part,
            className: classes.join(' '),
          })
        }
      })

      return
    }

    const own = node.properties?.className || []
    const next = own.length > 0 ? [...classes, ...own] : classes

    for (const child of node.children || []) {
      walk(child, next)
    }
  }

  walk(tree, [])

  return lines
}

// Highlights text as the given language: a list of lines, each a list of
// tokens { text, className }. null when the language is unknown, the text
// is too large, or highlighting fails; the caller then shows plain text.
export async function highlightLines(text, language) {
  if (!language || !GRAMMARS[language]) {
    return null
  }

  if (new Blob([text]).size > MAX_HIGHLIGHT_BYTES) {
    return null
  }

  if (text.split('\n').some((line) => line.length > MAX_HIGHLIGHT_LINE_CHARS)) {
    return null
  }

  try {
    const lowlight = await loadLanguage(language)

    return treeToLines(lowlight.highlight(language, text))
  } catch {
    return null
  }
}
