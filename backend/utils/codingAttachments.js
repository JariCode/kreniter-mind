const CodingAttachment = require('../models/CodingAttachment')
const { createAttachmentStore } = require('./attachmentStore')
const { classifyFile, getExtension } = require('./fileContent')

// Files attached to Coding AI questions: code, logs and error messages as
// text, and screenshots. Stored the same way as the AI Assistant's
// attachments (attachmentStore.js), in a bucket of their own.

const CODING_ATTACHMENTS_BUCKET = 'codingAttachments'

const MAX_TEXT_ATTACHMENT_BYTES = 1 * 1024 * 1024
const MAX_IMAGE_ATTACHMENT_BYTES = 5 * 1024 * 1024
const MAX_ATTACHMENTS_PER_MESSAGE = 3

// Text types fileContent.js does not know; read as plain text
const EXTRA_TEXT_EXTENSIONS = ['kt', 'swift', 'cs', 'diff', 'patch']

const ATTACHMENT_EXTENSIONS = [
  // code and text
  'txt', 'md', 'log', 'csv', 'tsv', 'json', 'xml', 'yaml', 'yml', 'toml',
  'ini', 'html', 'css', 'js', 'mjs', 'cjs', 'jsx', 'ts', 'tsx', 'py', 'java',
  'c', 'cpp', 'h', 'hpp', 'php', 'sql', 'sh', 'rb', 'go', 'rs',
  ...EXTRA_TEXT_EXTENSIONS,
  // screenshots
  'png', 'jpg', 'jpeg', 'webp',
]

// Names of files that usually hold secrets: refused, so they are never
// sent to the AI by mistake
const SECRET_NAME_PATTERNS = [
  /^\.env/i,
  /\.env$/i,
  /\.pem$/i,
  /\.key$/i,
  /^id_rsa/i,
]

const SECRET_NAME_MESSAGE =
  'This file may contain secrets (keys, passwords or tokens), so it cannot be attached. Copy only the part you need and remove any secrets from it.'

function checkName(name) {
  return SECRET_NAME_PATTERNS.some((pattern) => pattern.test(name))
    ? SECRET_NAME_MESSAGE
    : null
}

function classify(name) {
  const classified = classifyFile(name, null)

  if (classified) {
    return classified
  }

  return EXTRA_TEXT_EXTENSIONS.includes(getExtension(name))
    ? { kind: 'text', mimeType: 'text/plain' }
    : null
}

const utf8Decoder = new TextDecoder('utf-8', { fatal: true })

// A text attachment must be UTF-8 text, not a binary file renamed
function checkContent(buffer, kind) {
  if (kind !== 'text') {
    return null
  }

  if (buffer.includes(0)) {
    return 'This is not a text file'
  }

  try {
    utf8Decoder.decode(buffer)
  } catch {
    return 'This file is not UTF-8 text'
  }

  return null
}

const store = createAttachmentStore({
  bucketName: CODING_ATTACHMENTS_BUCKET,
  Model: CodingAttachment,
  extensions: ATTACHMENT_EXTENSIONS,
  maxBytes: MAX_IMAGE_ATTACHMENT_BYTES,
  maxBytesForKind: (kind) =>
    kind === 'text' ? MAX_TEXT_ATTACHMENT_BYTES : null,
  checkName,
  classify,
  checkContent,
  label: 'Coding AI attachment',
})

// Deletes the attachments of several of the user's conversations (a
// deleted project's)
async function deleteConversationsAttachments(userId, conversationIds) {
  if (conversationIds.length === 0) {
    return 0
  }

  const attachments = await CodingAttachment.find(
    { userId, conversationId: { $in: conversationIds } },
    '_id gridFsId'
  ).lean()

  return store.deleteAttachmentDocuments(userId, attachments)
}

module.exports = {
  CODING_ATTACHMENTS_BUCKET,
  MAX_TEXT_ATTACHMENT_BYTES,
  MAX_IMAGE_ATTACHMENT_BYTES,
  MAX_ATTACHMENTS_PER_MESSAGE,
  ATTACHMENT_EXTENSIONS,
  ...store,
  deleteConversationsAttachments,
}
