// The same limits the server checks (codingAttachments.js); checked here
// first so the user hears at once
export const MAX_ATTACHMENTS = 3
export const MAX_REFERENCES = 5
const MAX_TEXT_BYTES = 1024 * 1024
const MAX_IMAGE_BYTES = 5 * 1024 * 1024
export const MAX_MESSAGE_CHARS = 20000
// Pasting more than this offers to make it an attachment instead
export const PASTE_ATTACHMENT_CHARS = 2000

const TEXT_EXTENSIONS = [
  'txt', 'md', 'log', 'csv', 'tsv', 'json', 'xml', 'yaml', 'yml', 'toml',
  'ini', 'html', 'css', 'js', 'mjs', 'cjs', 'jsx', 'ts', 'tsx', 'py', 'java',
  'c', 'cpp', 'h', 'hpp', 'php', 'sql', 'sh', 'rb', 'go', 'rs', 'kt', 'swift',
  'cs', 'diff', 'patch',
]
const IMAGE_EXTENSIONS = ['png', 'jpg', 'jpeg', 'webp']
export const ACCEPT = [...TEXT_EXTENSIONS, ...IMAGE_EXTENSIONS]
  .map((extension) => `.${extension}`)
  .join(',')

const SECRET_NAME_PATTERNS = [/^\.env/i, /\.env$/i, /\.pem$/i, /\.key$/i, /^id_rsa/i]

const extensionOf = (name) => {
  const dot = name.lastIndexOf('.')

  return dot > 0 ? name.slice(dot + 1).toLowerCase() : ''
}

// An error message for a file that cannot be attached, or ''
export function attachmentProblem(name, size) {
  if (SECRET_NAME_PATTERNS.some((pattern) => pattern.test(name))) {
    return `${name}: this file may contain secrets (keys, passwords or tokens), so it cannot be attached. Copy only the part you need and remove any secrets from it.`
  }

  const extension = extensionOf(name)
  const isImage = IMAGE_EXTENSIONS.includes(extension)

  if (!isImage && !TEXT_EXTENSIONS.includes(extension)) {
    return `${name}: this file type is not supported. Attach code, text, logs or a screenshot (PNG, JPG, WebP).`
  }

  if (size === 0) {
    return `${name}: the file is empty.`
  }

  if (size > (isImage ? MAX_IMAGE_BYTES : MAX_TEXT_BYTES)) {
    return `${name}: the file is too large (at most ${isImage ? '5 MB for a screenshot' : '1 MB for text'}).`
  }

  return ''
}
