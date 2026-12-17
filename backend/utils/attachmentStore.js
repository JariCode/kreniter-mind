const mongoose = require('mongoose')
const {
  classifyFile,
  contentMatchesType,
  getExtension,
} = require('./fileContent')

// Files kept with AI conversations (AI Assistant: aiAttachments.js, Coding
// AI: codingAttachments.js), each kind in its own GridFS bucket and model.
// The type comes from the file name's extension and the size from the
// decoded bytes, never from what the browser says, and the content must
// match its type.

const MAX_ATTACHMENT_NAME_LENGTH = 255

const DATA_URL_PATTERN = /^data:[^,]*;base64,([A-Za-z0-9+/]*={0,2})$/

// eslint-disable-next-line no-control-regex
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f-\u009f]/g
const DIRECTION_CHARACTERS = /[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g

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

// options:
//   bucketName   the GridFS bucket
//   Model        the attachment model ({ userId, conversationId,
//                messageId, kind, name, mimeType, size, gridFsId })
//   extensions   the file name extensions that may be attached
//   maxBytes     the largest file, after decoding
//   maxBytesForKind(kind)  optional, a smaller limit for one kind
//                (text, image, document); null for maxBytes
//   checkName(name)  optional, an error message for a name that must not
//                be attached, or null
//   classify(name)  optional, { kind, mimeType } for a name; by default
//                fileContent.js decides
//   checkContent(buffer, kind)  optional, an error message for content
//                that must not be attached, or null
//   label        used in log messages
function createAttachmentStore({
  bucketName,
  Model,
  extensions,
  maxBytes,
  maxBytesForKind = () => null,
  checkName = () => null,
  classify = (name) => classifyFile(name, null),
  checkContent = () => null,
  label,
}) {
  function getBucket() {
    const db = mongoose.connection.db

    if (!db) {
      throw new Error('Database connection is not ready')
    }

    return new mongoose.mongo.GridFSBucket(db, { bucketName })
  }

  // Checks the file a message body carries ({ name, data } with data as a
  // base64 data URL) and decodes it. Returns { error } or { name,
  // mimeType, kind, buffer, dataUrl }.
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

    const nameError = name ? checkName(name) : null

    if (nameError) {
      return { error: nameError }
    }

    if (!name || !extensions.includes(extension)) {
      return { error: 'This file type is not supported' }
    }

    const match = file.data.match(DATA_URL_PATTERN)

    if (!match) {
      return { error: 'Invalid file data' }
    }

    const base64 = match[1]
    const { kind, mimeType } = classify(name)
    const limit = Math.min(maxBytesForKind(kind) ?? maxBytes, maxBytes)

    // Checked before decoding, so an oversized body is never decoded
    if (Math.floor((base64.length * 3) / 4) > limit + 2) {
      return { error: 'File is too large' }
    }

    const buffer = Buffer.from(base64, 'base64')

    if (buffer.length > limit) {
      return { error: 'File is too large' }
    }

    if (buffer.length === 0) {
      return { error: 'File is empty' }
    }

    if (!contentMatchesType(buffer, mimeType)) {
      return { error: 'The file content does not match its type' }
    }

    const contentError = checkContent(buffer, kind)

    if (contentError) {
      return { error: contentError }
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

  // Stores the content in GridFS and creates its document. If creating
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
      return await Model.create({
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
          `Failed to remove an ${label} content after a failed save:`,
          cleanupError
        )
      })

      throw error
    }
  }

  // Deletes the given attachment documents (each { _id, gridFsId }) and
  // then their GridFS contents. A content that cannot be removed is
  // logged, not thrown, since its document is already gone.
  async function deleteAttachmentDocuments(userId, attachments) {
    if (attachments.length === 0) {
      return 0
    }

    await Model.deleteMany({
      userId,
      _id: { $in: attachments.map((attachment) => attachment._id) },
    })

    for (const attachment of attachments) {
      try {
        await deleteGridFsContent(attachment.gridFsId)
      } catch (error) {
        console.error(`Failed to delete an ${label} content:`, error)
      }
    }

    return attachments.length
  }

  // Deletes every attachment of one of the user's conversations
  async function deleteConversationAttachments(userId, conversationId) {
    const attachments = await Model.find(
      { userId, conversationId },
      '_id gridFsId'
    ).lean()

    return deleteAttachmentDocuments(userId, attachments)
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
    const attachments = await Model.find({ userId, conversationId })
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

  // Reads a stored content whole into a Buffer
  async function readAttachmentContent(gridFsId) {
    const chunks = []

    await new Promise((resolve, reject) => {
      getBucket()
        .openDownloadStream(gridFsId)
        .on('data', (chunk) => chunks.push(chunk))
        .on('error', reject)
        .on('end', resolve)
    })

    return Buffer.concat(chunks)
  }

  // Sends a stored attachment as a download with the same safe headers as
  // a Files download: the MIME type the server decided, a CSP that keeps
  // a file opened from its URL from running anything, and always a
  // download, never inline
  function sendAttachmentDownload(res, next, attachment) {
    res.setHeader('Content-Type', attachment.mimeType)
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'none'; style-src 'unsafe-inline'; sandbox"
    )
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${encodeURIComponent(attachment.name)}"`
    )
    res.setHeader('Cache-Control', 'private, no-store')

    const downloadStream = getBucket().openDownloadStream(attachment.gridFsId)

    downloadStream.on('error', next)
    downloadStream.pipe(res)
  }

  return {
    bucketName,
    maxBytes,
    getBucket,
    parseAttachmentUpload,
    saveAttachment,
    deleteGridFsContent,
    deleteAttachmentDocuments,
    deleteConversationAttachments,
    toClientAttachment,
    findAttachmentsByMessage,
    readAttachmentContent,
    sendAttachmentDownload,
  }
}

module.exports = {
  cleanAttachmentName,
  createAttachmentStore,
}
