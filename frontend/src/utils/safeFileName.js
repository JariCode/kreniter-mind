// File names for downloads made in the browser (code blocks of AI
// answers). The name comes from text the AI wrote, so it is reduced to a
// plain base name that is safe on every system.

const MAX_FILE_NAME_LENGTH = 100

// eslint-disable-next-line no-control-regex
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f-\u009f]/g
const DIRECTION_CHARACTERS = /[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g
const RESERVED_CHARACTERS = /[<>:"/\\|?*]/g
// Names Windows will not create, with or without an extension
const RESERVED_NAMES = /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i

// The usual file extension of a code block's language
const LANGUAGE_EXTENSIONS = {
  javascript: 'js',
  js: 'js',
  jsx: 'jsx',
  typescript: 'ts',
  ts: 'ts',
  tsx: 'tsx',
  json: 'json',
  html: 'html',
  xml: 'xml',
  css: 'css',
  scss: 'scss',
  markdown: 'md',
  md: 'md',
  python: 'py',
  py: 'py',
  java: 'java',
  c: 'c',
  cpp: 'cpp',
  'c++': 'cpp',
  csharp: 'cs',
  cs: 'cs',
  go: 'go',
  rust: 'rs',
  rs: 'rs',
  ruby: 'rb',
  rb: 'rb',
  php: 'php',
  bash: 'sh',
  sh: 'sh',
  shell: 'sh',
  zsh: 'sh',
  sql: 'sql',
  yaml: 'yml',
  yml: 'yml',
  toml: 'toml',
  ini: 'ini',
  kotlin: 'kt',
  kt: 'kt',
  swift: 'swift',
  dockerfile: 'dockerfile',
  diff: 'patch',
  patch: 'patch',
  text: 'txt',
  plaintext: 'txt',
  txt: 'txt',
}

export function extensionForLanguage(language) {
  return LANGUAGE_EXTENSIONS[String(language || '').toLowerCase()] || 'txt'
}

// A safe download name: the base name only (no folders), without control,
// direction or reserved characters and leading dots, at most 100
// characters with its extension kept. fallback when nothing is left.
export function safeFileName(name, fallback = 'snippet.txt') {
  let base = String(name ?? '')
    .split(/[/\\]/)
    .pop()
    .normalize('NFC')
    .replace(CONTROL_CHARACTERS, '')
    .replace(DIRECTION_CHARACTERS, '')
    .replace(RESERVED_CHARACTERS, '')
    .trim()
    .replace(/^[.\s]+/, '')
    .replace(/[.\s]+$/, '')

  if (!base || RESERVED_NAMES.test(base)) {
    return fallback
  }

  if (base.length > MAX_FILE_NAME_LENGTH) {
    const dot = base.lastIndexOf('.')
    const extension = dot > 0 && base.length - dot <= 12 ? base.slice(dot) : ''

    base = base.slice(0, MAX_FILE_NAME_LENGTH - extension.length) + extension
  }

  return base
}

// The download name of a code block: its file path's name when it has one,
// otherwise snippet.<extension> (changes.patch for a diff)
export function codeBlockFileName(filePath, language) {
  const extension = extensionForLanguage(language)
  const fallback = extension === 'patch' ? 'changes.patch' : `snippet.${extension}`

  if (extension === 'patch') {
    return fallback
  }

  return filePath ? safeFileName(filePath, fallback) : fallback
}

// Saves text as a file through a temporary object URL, released right
// after the click. Always text/plain: the browser never opens it as a
// page.
export function downloadText(text, fileName) {
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')

  link.href = url
  link.download = fileName
  link.rel = 'noopener'
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}
