const mongoose = require('mongoose')
const AIAttachment = require('../models/AIAttachment')
const {
  classifyFile,
  contentMatchesType,
  getExtension,
} = require('./fileContent')

// Files kept with AI Assistant conversations: what the user attaches to a
// message and the images the assistant generates. Content is in its own
// GridFS bucket, so the Files page's bucket is never touched.

const AI_ATTACHMENTS_BUCKET = 'aiAttachments'

// The largest file the user can attach to a message, after decoding
const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024

const MAX_ATTACHMENT_NAME_LENGTH = 255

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

const DATA_URL_PATTERN = /^data:[^,]*;base64,([A-Za-z0-9+/]*={0,2})$/

const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f-\u009f]/g
const DIRECTION_CHARACTERS = /[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g

function getBucket() {
  const db = mongoose.connection.db

  if (!db) {
    throw new Error('Database connection is not ready')
  }

  return new mongoose.mongo.GridFSBucket(db, {
    bucketName: AI_ATTACHMENTS_BUCKET,
  })
}

// A display name without path parts, control characters or direction
// overrides that could disguise the extension
function cleanAttachmentName(name) {
  const base = String(name)
    .split(/[/\\]/)
    .pop()
    .normalize('NFC')
    .replace(CONTROL_CHARACTERS, '')
    .replace(DIRECTION_CHARACTERS, '')
    .trim()

  if (base.length <= MAX_ATTACHMENT_NAME_LENGTH) {
    return base
  }

  const extension = getExtension(base)
  const suffix = extension ? `.${extension}` : ''

  return base.slice(0, MAX_ATTACHMENT_NAME_LENGTH - suffix.length) + suffix
}

// Checks the file a message body carries ({ name, data } with data as a
// base64 data URL) and decodes it. The type comes from the extension and
// the size from the decoded bytes, never from what the client says.
// Returns { error } or { name, mimeType, kind, buffer, dataUrl }.
function parseAttachmentUpload(file) {
  if (
    typeof file !== 'object' ||
    file === null ||
    typeof file.name !== 'string' ||
    typeof file.data !== 'string'
  ) {
    return { error: 'Invalid file data' }
  }

  const name = cleanAttachmentName(file.name)
  const extension = getExtension(name)

  if (!name || !ATTACHMENT_EXTENSIONS.includes(extension)) {
    return { error: 'This file type is not supported' }
  }

  const match = file.data.match(DATA_URL_PATTERN)

  if (!match) {
    return { error: 'Invalid file data' }
  }

  const base64 = match[1]

  // Checked before decoding, so an oversized body is never decoded
  if (Math.floor((base64.length * 3) / 4) > MAX_ATTACHMENT_BYTES + 2) {
    return { error: 'File is too large' }
  }

  const buffer = Buffer.from(base64, 'base64')

  if (buffer.length > MAX_ATTACHMENT_BYTES) {
    return { error: 'File is too large' }
  }

  if (buffer.length === 0) {
    return { error: 'File is empty' }
  }

  const { kind, mimeType } = classifyFile(name, null)

  if (!contentMatchesType(buffer, mimeType)) {
    return { error: 'The file content does not match its type' }
  }

  return {
    name,
    mimeType,
    kind,
    buffer,
    // Rebuilt with the server's own MIME type for the model
    dataUrl: `data:${mimeType};base64,${base64}`,
  }
}

async function deleteGridFsContent(gridFsId) {
  try {
    await getBucket().delete(gridFsId)
  } catch (error) {
    if (error.message && error.message.includes('FileNotFound')) {
      return
    }

    throw error
  }
}

// Stores the content in GridFS and creates its AIAttachment. If creating
// the document fails, the stored content is removed again so nothing is
// left without an owner.
async function saveAttachment({
  userId,
  conversationId,
  messageId,
  kind,
  name,
  mimeType,
  buffer,
}) {
  const uploadStream = getBucket().openUploadStream(name, {
    contentType: mimeType,
    metadata: { userId, conversationId, messageId },
  })

  await new Promise((resolve, reject) => {
    uploadStream.on('finish', resolve)
    uploadStream.on('error', reject)
    uploadStream.end(buffer)
  })

  try {
    return await AIAttachment.create({
      userId,
      conversationId,
      messageId,
      kind,
      name,
      mimeType,
      size: buffer.length,
      gridFsId: uploadStream.id,
    })
  } catch (error) {
    await deleteGridFsContent(uploadStream.id).catch((cleanupError) => {
      console.error(
        'Failed to remove an AI attachment content after a failed save:',
        cleanupError
      )
    })

    throw error
  }
}

// Deletes every attachment of one of the user's conversations: the
// documents first, then their GridFS contents. A content that cannot be
// removed is logged, not thrown, since its document is already gone.
async function deleteConversationAttachments(userId, conversationId) {
  const attachments = await AIAttachment.find(
    { userId, conversationId },
    '_id gridFsId'
  ).lean()

  if (attachments.length === 0) {
    return 0
  }

  await AIAttachment.deleteMany({
    userId,
    _id: { $in: attachments.map((attachment) => attachment._id) },
  })

  for (const attachment of attachments) {
    try {
      await deleteGridFsContent(attachment.gridFsId)
    } catch (error) {
      console.error(
        'Failed to delete an AI attachment content:',
        error
      )
    }
  }

  return attachments.length
}

// What the frontend gets of an attachment: never userId or gridFsId
function toClientAttachment(attachment) {
  return {
    _id: attachment._id,
    messageId: attachment.messageId,
    kind: attachment.kind,
    name: attachment.name,
    mimeType: attachment.mimeType,
    size: attachment.size,
    createdAt: attachment.createdAt,
  }
}

// The user's attachments of one conversation, by message id (string),
// oldest first
async function findAttachmentsByMessage(userId, conversationId) {
  const attachments = await AIAttachment.find({ userId, conversationId })
    .sort({ createdAt: 1 })
    .lean()

  const byMessage = new Map()

  for (const attachment of attachments) {
    const key = String(attachment.messageId)

    if (!byMessage.has(key)) {
      byMessage.set(key, [])
    }

    byMessage.get(key).push(toClientAttachment(attachment))
  }

  return byMessage
}

module.exports = {
  AI_ATTACHMENTS_BUCKET,
  MAX_ATTACHMENT_BYTES,
  getBucket,
  parseAttachmentUpload,
  saveAttachment,
  deleteConversationAttachments,
  toClientAttachment,
  findAttachmentsByMessage,
}
