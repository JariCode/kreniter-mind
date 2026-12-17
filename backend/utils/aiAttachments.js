const AIAttachment = require('../models/AIAttachment')
const { createAttachmentStore } = require('./attachmentStore')

// Files kept with AI Assistant conversations: what the user attaches to a
// message and the images the assistant generates. Content is in its own
// GridFS bucket, so the Files page's bucket is never touched. The checks
// and the storage are shared with Coding AI (attachmentStore.js).

const AI_ATTACHMENTS_BUCKET = 'aiAttachments'

// The largest file the user can attach to a message, after decoding
const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024

// The file types the user can attach, the same list as the AI page
// (Assistant.jsx). Each one's MIME type comes from fileContent.js.
const ATTACHMENT_EXTENSIONS = [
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

const store = createAttachmentStore({
  bucketName: AI_ATTACHMENTS_BUCKET,
  Model: AIAttachment,
  extensions: ATTACHMENT_EXTENSIONS,
  maxBytes: MAX_ATTACHMENT_BYTES,
  label: 'AI attachment',
})

module.exports = {
  AI_ATTACHMENTS_BUCKET,
  MAX_ATTACHMENT_BYTES,
  getBucket: store.getBucket,
  parseAttachmentUpload: store.parseAttachmentUpload,
  saveAttachment: store.saveAttachment,
  deleteConversationAttachments: store.deleteConversationAttachments,
  toClientAttachment: store.toClientAttachment,
  findAttachmentsByMessage: store.findAttachmentsByMessage,
}
