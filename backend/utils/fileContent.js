const mongoose = require('mongoose')

// Reading the content of a stored file (Files or an AI attachment) for the
// AI Assistant, and the file types it understands. The MIME type is always
// decided here from the file name's extension, never taken from a client.

// Text files: read in parts and given to the model as text
const TEXT_MIME_TYPES = {
  txt: 'text/plain',
  md: 'text/markdown',
  markdown: 'text/markdown',
  csv: 'text/csv',
  tsv: 'text/tab-separated-values',
  json: 'application/json',
  xml: 'application/xml',
  yaml: 'text/yaml',
  yml: 'text/yaml',
  log: 'text/plain',
  ini: 'text/plain',
  toml: 'text/plain',
  html: 'text/html',
  htm: 'text/html',
  css: 'text/css',
  svg: 'image/svg+xml',
  js: 'text/javascript',
  mjs: 'text/javascript',
  cjs: 'text/javascript',
  jsx: 'text/plain',
  ts: 'text/plain',
  tsx: 'text/plain',
  py: 'text/plain',
  java: 'text/plain',
  c: 'text/plain',
  cpp: 'text/plain',
  h: 'text/plain',
  hpp: 'text/plain',
  php: 'text/plain',
  sql: 'text/plain',
  sh: 'text/plain',
  rb: 'text/plain',
  go: 'text/plain',
  rs: 'text/plain',
}

// Images: given to the model as input_image
const IMAGE_MIME_TYPES = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
}

// PDF and Office documents: given to the model as input_file, and OpenAI
// extracts their text
const DOCUMENT_MIME_TYPES = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  rtf: 'application/rtf',
  odt: 'application/vnd.oasis.opendocument.text',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
}

// When the name has no known extension, a text MIME type stored with the
// file still marks it as text
const TEXT_MIME_TYPE_PATTERN =
  /^(text\/[a-z0-9.+-]+|application\/(json|xml|javascript))$/i

// One part of a text file, in bytes. About 6 000 tokens of English text.
const TEXT_CHUNK_BYTES = 24 * 1024

// The largest image, PDF or Office document given to the model
const MAX_BINARY_FILE_BYTES = 10 * 1024 * 1024

function getExtension(name) {
  const lastDot = String(name || '').lastIndexOf('.')

  if (lastDot <= 0) {
    return ''
  }

  return name.slice(lastDot + 1).toLowerCase()
}

// { kind: 'text' | 'image' | 'document', mimeType } or null when the AI
// cannot read this type
function classifyFile(name, storedMimeType) {
  const extension = getExtension(name)

  if (TEXT_MIME_TYPES[extension]) {
    return { kind: 'text', mimeType: TEXT_MIME_TYPES[extension] }
  }

  if (IMAGE_MIME_TYPES[extension]) {
    return { kind: 'image', mimeType: IMAGE_MIME_TYPES[extension] }
  }

  if (DOCUMENT_MIME_TYPES[extension]) {
    return { kind: 'document', mimeType: DOCUMENT_MIME_TYPES[extension] }
  }

  if (
    typeof storedMimeType === 'string' &&
    TEXT_MIME_TYPE_PATTERN.test(storedMimeType)
  ) {
    return { kind: 'text', mimeType: 'text/plain' }
  }

  return null
}

// The extensions read_file supports, for its error message
function supportedExtensions() {
  return [
    ...Object.keys(TEXT_MIME_TYPES),
    ...Object.keys(IMAGE_MIME_TYPES),
    ...Object.keys(DOCUMENT_MIME_TYPES),
  ]
}

// Checks the first bytes of formats that have a fixed signature, so a file
// renamed to .png or .pdf is not sent to the model as one. Office formats
// and RTF have no single reliable signature and are left to OpenAI.
function contentMatchesType(buffer, mimeType) {
  const startsWith = (bytes, offset = 0) =>
    bytes.every((byte, index) => buffer[offset + index] === byte)

  switch (mimeType) {
    case 'image/png':
      return startsWith([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    case 'image/jpeg':
      return startsWith([0xff, 0xd8, 0xff])
    case 'image/gif':
      return startsWith([0x47, 0x49, 0x46, 0x38])
    case 'image/webp':
      return (
        startsWith([0x52, 0x49, 0x46, 0x46]) &&
        startsWith([0x57, 0x45, 0x42, 0x50], 8)
      )
    case 'application/pdf':
      return startsWith([0x25, 0x50, 0x44, 0x46, 0x2d])
    default:
      return true
  }
}

function getBucket(bucketName) {
  const db = mongoose.connection.db

  if (!db) {
    throw new Error('Database connection is not ready')
  }

  return new mongoose.mongo.GridFSBucket(db, { bucketName })
}

// Reads bytes [start, end) of a GridFS file, never more than that, so a big
// file is never loaded whole into memory
async function readGridFsRange(bucketName, gridFsId, start, end) {
  if (end <= start) {
    return Buffer.alloc(0)
  }

  const stream = getBucket(bucketName).openDownloadStream(gridFsId, {
    start,
    end,
  })

  const chunks = []
  let length = 0

  for await (const chunk of stream) {
    chunks.push(chunk)
    length += chunk.length
  }

  return Buffer.concat(chunks, length).subarray(0, end - start)
}

// The length of a stored GridFS file, or null when its content is missing
async function getGridFsLength(bucketName, gridFsId) {
  const [stored] = await getBucket(bucketName)
    .find({ _id: gridFsId }, { projection: { length: 1 } })
    .limit(1)
    .toArray()

  return stored ? stored.length : null
}

function isContinuationByte(byte) {
  return (byte & 0xc0) === 0x80
}

// How many bytes a UTF-8 character starting with this byte has, or 0 when
// the byte cannot start one
function utf8SequenceLength(byte) {
  if (byte < 0x80) return 1
  if ((byte & 0xe0) === 0xc0) return 2
  if ((byte & 0xf0) === 0xe0) return 3
  if ((byte & 0xf8) === 0xf0) return 4
  return 0
}

// Number of bytes to drop from the end so the buffer does not end in the
// middle of a character
function incompleteTailLength(buffer) {
  for (let back = 1; back <= Math.min(4, buffer.length); back += 1) {
    const byte = buffer[buffer.length - back]

    if (!isContinuationByte(byte)) {
      const needed = utf8SequenceLength(byte)

      return needed > back ? back : 0
    }
  }

  return 0
}

const utf8Decoder = new TextDecoder('utf-8', { fatal: true })

// One part of a text file, starting at byte offset. Parts end on whole
// characters, and nextOffset is where the next part starts (null at the
// end). Returns { error } when the content is not UTF-8 text.
async function readTextChunk(bucketName, gridFsId, totalBytes, offset) {
  if (totalBytes === 0) {
    return { content: '', offset: 0, nextOffset: null, truncated: false }
  }

  if (offset >= totalBytes) {
    return {
      error: `offset is past the end of the file (${totalBytes} bytes)`,
    }
  }

  const end = Math.min(offset + TEXT_CHUNK_BYTES, totalBytes)
  const raw = await readGridFsRange(bucketName, gridFsId, offset, end)

  // An offset the model picked itself may point inside a character
  let skip = 0

  while (skip < 3 && skip < raw.length && isContinuationByte(raw[skip])) {
    skip += 1
  }

  let part = raw.subarray(skip)

  if (end < totalBytes) {
    part = part.subarray(0, part.length - incompleteTailLength(part))
  }

  // Nothing left means the bytes cannot be text, and an empty part would
  // give the same nextOffset again
  if (part.length === 0 || part.includes(0)) {
    return { error: 'This file is not a text file' }
  }

  let content

  try {
    content = utf8Decoder.decode(part)
  } catch {
    return { error: 'This file is not UTF-8 text' }
  }

  if (offset === 0 && content.charCodeAt(0) === 0xfeff) {
    content = content.slice(1)
  }

  const consumed = offset + skip + part.length
  const nextOffset = consumed < totalBytes ? consumed : null

  return {
    content,
    offset: offset + skip,
    nextOffset,
    truncated: nextOffset !== null,
  }
}

// The whole content of an image or document as a data URL with the given
// MIME type. Returns { error } when it is too large or does not match the
// type.
async function readBinaryAsDataUrl(bucketName, gridFsId, totalBytes, mimeType) {
  if (totalBytes > MAX_BINARY_FILE_BYTES) {
    return {
      error: `This file is too large to read (${totalBytes} bytes, at most ${MAX_BINARY_FILE_BYTES})`,
    }
  }

  if (totalBytes === 0) {
    return { error: 'This file is empty' }
  }

  const buffer = await readGridFsRange(bucketName, gridFsId, 0, totalBytes)

  if (!contentMatchesType(buffer, mimeType)) {
    return { error: 'The content of this file does not match its type' }
  }

  return {
    dataUrl: `data:${mimeType};base64,${buffer.toString('base64')}`,
  }
}

module.exports = {
  TEXT_MIME_TYPES,
  IMAGE_MIME_TYPES,
  DOCUMENT_MIME_TYPES,
  TEXT_CHUNK_BYTES,
  MAX_BINARY_FILE_BYTES,
  getExtension,
  classifyFile,
  supportedExtensions,
  contentMatchesType,
  getGridFsLength,
  readTextChunk,
  readBinaryAsDataUrl,
}
