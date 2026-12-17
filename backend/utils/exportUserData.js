const mongoose = require('mongoose')
const yazl = require('yazl')
const {
  USER_DATA_MODELS,
  ACCOUNT_MODEL,
  ownerFilter,
  readParentIds,
} = require('./userDataModels')

// The data download (a zip with data.json and the Files contents) and the
// summary shown before deleting the app data. Both go through
// USER_DATA_MODELS, so a model added there is in the download and the
// summary without changes here.

const EXPORT_FORMAT = 'kreniter-mind-export'
const EXPORT_FORMAT_VERSION = 1

// Fields that only tie a document to the account or to storage inside the
// app. They mean nothing outside it, so the download leaves them out.
const INTERNAL_FIELDS = ['__v', 'userId', 'clerkId']

const NO_PROJECT_FOLDER = 'No project'
const MAX_SEGMENT_LENGTH = 120
const MAX_FOLDER_DEPTH = 64

// --------------------------------------------------------------------
// Safe names inside the zip
// --------------------------------------------------------------------

// Characters a name must not bring into a path: control characters,
// direction overrides that could disguise an extension, and the
// separators and characters Windows does not allow in names.
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f-\u009f]/g
const DIRECTION_CHARACTERS = /[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g
const UNSAFE_CHARACTERS = /[/\\:*?"<>|]/g
const RESERVED_WINDOWS_NAMES = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i

// Splits "Report.pdf" into "Report" and ".pdf". A name that is only dots
// before its last dot, or has a long or odd "extension", has none.
function splitExtension(segment) {
  const dot = segment.lastIndexOf('.')
  const extension = dot > 0 ? segment.slice(dot) : ''

  if (!/^\.[^.\s]{1,15}$/.test(extension) || /^\.*$/.test(segment.slice(0, dot))) {
    return { base: segment, extension: '' }
  }

  return { base: segment.slice(0, dot), extension }
}

// Turns a project, folder or file name into one safe path segment: never
// empty, never "." or "..", no separators, so a segment can only name
// something inside its own folder. Keeps the extension when shortening.
function toSafeSegment(name) {
  let segment = String(name ?? '')
    .normalize('NFC')
    .replace(CONTROL_CHARACTERS, '')
    .replace(DIRECTION_CHARACTERS, '')
    .replace(UNSAFE_CHARACTERS, '_')
    .trim()
    // Windows drops trailing dots and spaces, which would turn ".." into ""
    .replace(/[. ]+$/, '')

  if (!segment || /^\.+$/.test(segment)) {
    segment = '_'
  }

  if (RESERVED_WINDOWS_NAMES.test(segment)) {
    segment = `_${segment}`
  }

  if (segment.length > MAX_SEGMENT_LENGTH) {
    const { base, extension } = splitExtension(segment)

    segment = base.slice(0, MAX_SEGMENT_LENGTH - extension.length) + extension
  }

  return segment
}

// Gives each name a path that is free in the zip, comparing without case
// (as Windows and macOS do): "Report.pdf", "Report (2).pdf", ...
function createPathReserver() {
  const taken = new Set()

  // Folders get the number at the end, files before the extension
  return function reserve(folderPath, segment, { isFolder = false } = {}) {
    const { base, extension } = isFolder
      ? { base: segment, extension: '' }
      : splitExtension(segment)

    let candidate = segment

    for (let number = 2; ; number += 1) {
      const fullPath = folderPath ? `${folderPath}/${candidate}` : candidate

      if (!taken.has(fullPath.toLowerCase())) {
        taken.add(fullPath.toLowerCase())
        return fullPath
      }

      candidate = `${base} (${number})${extension}`
    }
  }
}

// Path checks yazl also makes; checked here too, so an unsafe path is
// never even handed over.
function assertSafeZipPath(zipPath) {
  if (
    zipPath.startsWith('/') ||
    /^[a-zA-Z]:/.test(zipPath) ||
    zipPath.includes('\\') ||
    zipPath.split('/').some((part) => part === '' || part === '.' || part === '..')
  ) {
    throw new Error('Unsafe path in the data download')
  }
}

// --------------------------------------------------------------------
// Reading the data
// --------------------------------------------------------------------

function withoutFields(document, fields) {
  const copy = { ...document }

  for (const field of fields) {
    delete copy[field]
  }

  return copy
}

// Every USER_DATA_MODELS entry's documents, as plain objects
async function readAllUserData(userId) {
  const parentIds = await readParentIds(userId)
  const documentsByKey = {}

  for (const entry of USER_DATA_MODELS) {
    documentsByKey[entry.key] = await entry.model
      .find(ownerFilter(entry, userId, parentIds))
      .sort({ _id: 1 })
      .lean()
  }

  return documentsByKey
}

// Where each file goes in the zip: files/<project>/<folders>/<name>. Every
// part is a safe segment, and the project and folder names come from the
// user's own projects and folders only.
function planFilePaths(projects, folders, files) {
  const reserve = createPathReserver()

  const projectFolders = new Map()

  for (const project of projects) {
    projectFolders.set(
      String(project._id),
      reserve('files', toSafeSegment(project.name), { isFolder: true })
    )
  }

  const noProjectFolder = reserve('files', NO_PROJECT_FOLDER, {
    isFolder: true,
  })

  const foldersById = new Map(
    folders.map((folder) => [String(folder._id), folder])
  )

  // Folder names from the file's folder up to the top, stopping at a
  // missing parent, a loop or an unreasonable depth
  function folderSegments(folderId) {
    const segments = []
    const seen = new Set()

    let current = folderId ? foldersById.get(String(folderId)) : null

    while (current && !seen.has(String(current._id))) {
      if (segments.length >= MAX_FOLDER_DEPTH) {
        break
      }

      seen.add(String(current._id))
      segments.unshift(toSafeSegment(current.name))

      current = current.parentFolderId
        ? foldersById.get(String(current.parentFolderId))
        : null
    }

    return segments
  }

  const paths = new Map()

  for (const file of files) {
    const root =
      (file.projectId && projectFolders.get(String(file.projectId))) ||
      noProjectFolder

    const folderPath = [root, ...folderSegments(file.folderId)].join('/')
    const zipPath = reserve(folderPath, toSafeSegment(file.name))

    assertSafeZipPath(zipPath)
    paths.set(String(file._id), zipPath)
  }

  return paths
}

const AI_ATTACHMENTS_FOLDER = 'ai-attachments'
const CODING_ATTACHMENTS_FOLDER = 'coding-ai-attachments'
const UNKNOWN_CONVERSATION_FOLDER = 'Unknown conversation'

// Where each attachment of an AI conversation goes in the zip:
// <rootFolder>/<conversation title>/<name>, e.g.
// ai-attachments/<title>/<name>. Two conversations with the same title get
// their own folders ("Title", "Title (2)").
function planConversationAttachmentPaths(
  rootFolder,
  conversations,
  attachments
) {
  const reserve = createPathReserver()

  const conversationFolders = new Map()

  for (const conversation of conversations) {
    conversationFolders.set(
      String(conversation._id),
      reserve(rootFolder, toSafeSegment(conversation.title), {
        isFolder: true,
      })
    )
  }

  let unknownFolder = null
  const paths = new Map()

  for (const attachment of attachments) {
    let folderPath = conversationFolders.get(
      String(attachment.conversationId)
    )

    if (!folderPath) {
      unknownFolder =
        unknownFolder ||
        reserve(rootFolder, UNKNOWN_CONVERSATION_FOLDER, {
          isFolder: true,
        })
      folderPath = unknownFolder
    }

    const zipPath = reserve(folderPath, toSafeSegment(attachment.name))

    assertSafeZipPath(zipPath)
    paths.set(String(attachment._id), zipPath)
  }

  return paths
}

// The zip path plan of every USER_DATA_MODELS entry with GridFS contents,
// by entry key. Each takes every entry's documents by key and returns a Map
// of document id -> zip path.
const CONTENT_PATH_PLANS = {
  files: (documentsByKey) =>
    planFilePaths(
      documentsByKey.projects || [],
      documentsByKey.folders || [],
      documentsByKey.files || []
    ),
  aiAttachments: (documentsByKey) =>
    planConversationAttachmentPaths(
      AI_ATTACHMENTS_FOLDER,
      documentsByKey.aiConversations || [],
      documentsByKey.aiAttachments || []
    ),
  codingAttachments: (documentsByKey) =>
    planConversationAttachmentPaths(
      CODING_ATTACHMENTS_FOLDER,
      documentsByKey.codingConversations || [],
      documentsByKey.codingAttachments || []
    ),
}

// Checked when the backend loads, so an entry with GridFS contents can never
// be added without deciding where its contents go in the download
for (const entry of USER_DATA_MODELS) {
  if (entry.gridFs && !CONTENT_PATH_PLANS[entry.key]) {
    throw new Error(
      `USER_DATA_MODELS entry ${entry.key} has GridFS contents but no path plan in CONTENT_PATH_PLANS (backend/utils/exportUserData.js)`
    )
  }
}

function getBucket(bucketName) {
  const db = mongoose.connection.db

  if (!db) {
    throw new Error('Database connection is not ready')
  }

  return new mongoose.mongo.GridFSBucket(db, { bucketName })
}

// The GridFS contents that exist, by id, with their length
async function findGridFsContents(bucketName, ids) {
  if (ids.length === 0) {
    return new Map()
  }

  const stored = await getBucket(bucketName)
    .find({ _id: { $in: ids } }, { projection: { _id: 1, length: 1 } })
    .toArray()

  return new Map(stored.map((file) => [String(file._id), file.length]))
}

// --------------------------------------------------------------------
// Building the download
// --------------------------------------------------------------------

// Reads everything and decides what goes into the zip. Returns data.json's
// content and the GridFS contents to add, with their paths.
async function prepareExport(userId) {
  // Not lean: a full document fills in the settings' defaults, so the
  // export shows every setting, also those the user never changed
  const accountDocument = await ACCOUNT_MODEL.findById(userId)
  const account = accountDocument ? accountDocument.toObject() : null
  const documentsByKey = await readAllUserData(userId)

  const contents = []
  const data = {}

  for (const entry of USER_DATA_MODELS) {
    if (entry.owner.via) {
      continue
    }

    let storedContents = new Map()
    let contentPaths = new Map()

    if (entry.gridFs) {
      contentPaths = CONTENT_PATH_PLANS[entry.key](documentsByKey)

      storedContents = await findGridFsContents(
        entry.gridFs.bucketName,
        documentsByKey[entry.key].map(
          (document) => document[entry.gridFs.idField]
        )
      )
    }

    data[entry.key] = documentsByKey[entry.key].map((document) => {
      const exported = withoutFields(document, INTERNAL_FIELDS)

      if (entry.gridFs) {
        const contentId = document[entry.gridFs.idField]
        const length = storedContents.get(String(contentId))
        const zipPath = contentPaths.get(String(document._id))

        delete exported[entry.gridFs.idField]

        if (length === undefined || !zipPath) {
          exported.contentMissing = true
        } else {
          exported.exportPath = zipPath
          contents.push({
            bucketName: entry.gridFs.bucketName,
            id: contentId,
            length,
            zipPath,
            mtime: document.updatedAt || document.createdAt,
          })
        }
      }

      return exported
    })
  }

  // Documents owned through a parent go under their parent document
  for (const entry of USER_DATA_MODELS) {
    if (!entry.owner.via) {
      continue
    }

    const byParent = new Map()

    for (const document of documentsByKey[entry.key]) {
      const parentId = String(document[entry.owner.via])

      if (!byParent.has(parentId)) {
        byParent.set(parentId, [])
      }

      byParent
        .get(parentId)
        .push(withoutFields(document, [...INTERNAL_FIELDS, entry.owner.via]))
    }

    for (const parent of data[entry.owner.parent]) {
      parent[entry.key] = byParent.get(String(parent._id)) || []
    }
  }

  const exportedAt = new Date()

  const dataJson = {
    format: EXPORT_FORMAT,
    formatVersion: EXPORT_FORMAT_VERSION,
    exportedAt: exportedAt.toISOString(),
    account: account
      ? withoutFields(account, [...INTERNAL_FIELDS, '_id'])
      : null,
    data,
  }

  return { dataJson, contents, exportedAt }
}

function exportFileName(date) {
  return `kreniter-mind-export-${date.toISOString().slice(0, 10)}.zip`
}

// Streams the user's zip to the response. Everything is read and checked
// before the first byte is sent, so a failure there is an ordinary error
// response; a failure while streaming ends the response, which the browser
// reports as a failed download.
async function sendUserDataExport(userId, res) {
  const { dataJson, contents, exportedAt } = await prepareExport(userId)

  const zip = new yazl.ZipFile()
  let currentStream = null
  let failed = false

  function fail(error) {
    if (failed) {
      return
    }

    failed = true
    console.error('Failed to stream the data download:', error)

    if (currentStream) {
      currentStream.destroy()
    }

    res.destroy(error)
  }

  zip.on('error', fail)

  zip.addBuffer(
    Buffer.from(JSON.stringify(dataJson, null, 2), 'utf8'),
    'data.json',
    { mtime: exportedAt }
  )

  for (const content of contents) {
    zip.addReadStreamLazy(
      content.zipPath,
      { size: content.length, mtime: content.mtime || exportedAt },
      (callback) => {
        const stream = getBucket(content.bucketName).openDownloadStream(
          content.id
        )

        currentStream = stream
        stream.on('error', fail)
        callback(null, stream)
      }
    )
  }

  zip.end()

  res.setHeader('Content-Type', 'application/zip')
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${exportFileName(exportedAt)}"`
  )
  res.setHeader('Cache-Control', 'no-store')

  // The browser went away: stop reading from the database
  res.on('close', () => {
    if (!res.writableFinished && currentStream) {
      currentStream.destroy()
    }
  })

  zip.outputStream.on('error', fail)
  zip.outputStream.pipe(res)
}

// --------------------------------------------------------------------
// Summary for the delete confirmation
// --------------------------------------------------------------------

async function getUserDataSummary(userId) {
  const parentIds = await readParentIds(userId)

  const counts = await Promise.all(
    USER_DATA_MODELS.map((entry) =>
      entry.model.countDocuments(ownerFilter(entry, userId, parentIds))
    )
  )

  return {
    items: USER_DATA_MODELS.map((entry, index) => ({
      key: entry.key,
      label: entry.label,
      kind: entry.kind,
      count: counts[index],
    })),
  }
}

module.exports = {
  sendUserDataExport,
  getUserDataSummary,
  // For tests
  toSafeSegment,
  planFilePaths,
  planAiAttachmentPaths: (conversations, attachments) =>
    planConversationAttachmentPaths(
      AI_ATTACHMENTS_FOLDER,
      conversations,
      attachments
    ),
  planConversationAttachmentPaths,
}
