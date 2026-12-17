const fs = require('fs')
const path = require('path')
const mongoose = require('mongoose')
const User = require('../models/User')
const Project = require('../models/Project')
const Task = require('../models/Task')
const BoardColumn = require('../models/BoardColumn')
const Note = require('../models/Note')
const TimeEntry = require('../models/TimeEntry')
const ActiveTimer = require('../models/ActiveTimer')
const Folder = require('../models/Folder')
const File = require('../models/File')
const CalendarEvent = require('../models/CalendarEvent')
const AIConversation = require('../models/AIConversation')
const AIMessage = require('../models/AIMessage')
const AIPendingAction = require('../models/AIPendingAction')
const AIAttachment = require('../models/AIAttachment')
const CodingConversation = require('../models/CodingConversation')
const CodingMessage = require('../models/CodingMessage')
const CodingAttachment = require('../models/CodingAttachment')
const DashboardLayout = require('../models/DashboardLayout')
const TasksView = require('../models/TasksView')
const TimeView = require('../models/TimeView')
const Timeline = require('../models/Timeline')
const ReportsView = require('../models/ReportsView')
const FilesView = require('../models/FilesView')
const CalendarView = require('../models/CalendarView')
const NotificationRecord = require('../models/NotificationRecord')

// The single list of every model that holds a user's data. Deleting the
// account (Clerk webhook), deleting the app data (Settings), the data
// download and its summary all read this list, so a model added here is
// covered by all of them at once. checkUserDataModels() below refuses to
// start the backend if a model with a userId field is missing from it.
//
// Each entry:
//   key      name in the download (data.json) and in the delete counts
//   label    shown to the user in the delete confirmation
//   kind     'content' (made by the user) or 'preference' (view choices,
//            layout, a running timer); both are deleted and downloaded
//   owner    how a document belongs to a user:
//            { field: 'userId' } -- directly, or
//            { via: 'conversationId', parent: 'aiConversations' } --
//            through a parent entry's documents; such documents are
//            nested under their parent in the download
//   gridFs   { bucketName, idField } when a document has content in GridFS;
//            such an entry must be owned directly by userId, and
//            exportUserData.js needs a path plan for it (CONTENT_PATH_PLANS)
//   selectedProject
//            the field holding a view's selected project; deleting that
//            project sets it back to null (deleteActions.js). Stored as a
//            String or an ObjectId, as the model's schema says.
//
// The account itself (User: clerkId and settings) is not in this list: it
// is kept when the app data is deleted, and new settings belong in
// User.settings, which the download always includes.
const USER_DATA_MODELS = [
  { key: 'projects', label: 'Projects', kind: 'content', model: Project, owner: { field: 'userId' } },
  { key: 'tasks', label: 'Tasks', kind: 'content', model: Task, owner: { field: 'userId' } },
  { key: 'boardColumns', label: 'Board columns', kind: 'content', model: BoardColumn, owner: { field: 'userId' } },
  { key: 'notes', label: 'Notes', kind: 'content', model: Note, owner: { field: 'userId' } },
  { key: 'timeEntries', label: 'Time entries', kind: 'content', model: TimeEntry, owner: { field: 'userId' } },
  { key: 'folders', label: 'Folders', kind: 'content', model: Folder, owner: { field: 'userId' } },
  {
    key: 'files',
    label: 'Files',
    kind: 'content',
    model: File,
    owner: { field: 'userId' },
    gridFs: { bucketName: 'files', idField: 'gridFsId' },
  },
  { key: 'calendarEvents', label: 'Calendar events', kind: 'content', model: CalendarEvent, owner: { field: 'userId' } },
  { key: 'aiConversations', label: 'AI conversations', kind: 'content', model: AIConversation, owner: { field: 'userId' } },
  {
    key: 'aiMessages',
    label: 'AI messages',
    kind: 'content',
    model: AIMessage,
    owner: { via: 'conversationId', parent: 'aiConversations' },
  },
  { key: 'aiPendingActions', label: 'AI actions', kind: 'content', model: AIPendingAction, owner: { field: 'userId' } },
  {
    key: 'aiAttachments',
    label: 'AI attachments',
    kind: 'content',
    model: AIAttachment,
    owner: { field: 'userId' },
    gridFs: { bucketName: 'aiAttachments', idField: 'gridFsId' },
  },
  { key: 'codingConversations', label: 'Coding AI conversations', kind: 'content', model: CodingConversation, owner: { field: 'userId' } },
  {
    key: 'codingMessages',
    label: 'Coding AI messages',
    kind: 'content',
    model: CodingMessage,
    owner: { via: 'conversationId', parent: 'codingConversations' },
  },
  {
    key: 'codingAttachments',
    label: 'Coding AI attachments',
    kind: 'content',
    model: CodingAttachment,
    owner: { field: 'userId' },
    gridFs: { bucketName: 'codingAttachments', idField: 'gridFsId' },
  },
  // Made by the app, but they repeat the titles of the user's tasks and
  // events, so they are listed with the content in the delete confirmation
  { key: 'notifications', label: 'Notifications', kind: 'content', model: NotificationRecord, owner: { field: 'userId' } },
  { key: 'activeTimers', label: 'Running timer', kind: 'preference', model: ActiveTimer, owner: { field: 'userId' } },
  { key: 'dashboardLayouts', label: 'Dashboard layout', kind: 'preference', model: DashboardLayout, owner: { field: 'userId' } },
  { key: 'tasksViews', label: 'Tasks view', kind: 'preference', model: TasksView, owner: { field: 'userId' }, selectedProject: 'selectedProjectId' },
  { key: 'timeViews', label: 'Time view', kind: 'preference', model: TimeView, owner: { field: 'userId' }, selectedProject: 'selectedProjectId' },
  { key: 'timelines', label: 'Timeline view', kind: 'preference', model: Timeline, owner: { field: 'userId' }, selectedProject: 'selectedProjectId' },
  { key: 'reportsViews', label: 'Reports view', kind: 'preference', model: ReportsView, owner: { field: 'userId' }, selectedProject: 'selectedProjectId' },
  { key: 'filesViews', label: 'Files view', kind: 'preference', model: FilesView, owner: { field: 'userId' }, selectedProject: 'selectedProjectId' },
  { key: 'calendarViews', label: 'Calendar view', kind: 'preference', model: CalendarView, owner: { field: 'userId' } },
]

const ACCOUNT_MODEL = User

function getEntry(key) {
  return USER_DATA_MODELS.find((entry) => entry.key === key)
}

// The query that finds a user's documents of one entry. Entries owned
// through a parent need the parent's ids, which the caller reads first
// (parentIds: key -> array of ids), because the parent documents may be
// deleted in the same transaction.
function ownerFilter(entry, userId, parentIds = {}) {
  if (entry.owner.field) {
    return { [entry.owner.field]: userId }
  }

  return { [entry.owner.via]: { $in: parentIds[entry.owner.parent] || [] } }
}

// Reads the ids of every parent entry that some other entry is owned
// through, for ownerFilter.
async function readParentIds(userId, session = null) {
  const parentKeys = [
    ...new Set(
      USER_DATA_MODELS.filter((entry) => entry.owner.via).map(
        (entry) => entry.owner.parent
      )
    ),
  ]

  const parentIds = {}

  for (const key of parentKeys) {
    const parent = getEntry(key)
    const query = parent.model.find(ownerFilter(parent, userId), '_id')

    if (session) {
      query.session(session)
    }

    parentIds[key] = (await query).map((document) => document._id)
  }

  return parentIds
}

// Sets every view's selected project back to null where it is the given
// project, inside the given transaction. The views are the USER_DATA_MODELS
// entries marked with selectedProject.
function resetSelectedProject(userId, projectId, session) {
  return Promise.all(
    USER_DATA_MODELS.filter((entry) => entry.selectedProject).map(
      (entry) => {
        const field = entry.selectedProject
        const value =
          entry.model.schema.path(field).instance === 'ObjectId'
            ? projectId
            : String(projectId)

        return entry.model.updateMany(
          { [entry.owner.field]: userId, [field]: value },
          { $set: { [field]: null } },
          { session }
        )
      }
    )
  )
}

// Checks the list above against every model in backend/models. Loads every
// model file first, so a model no route uses yet is checked too. Returns a
// list of problems; empty means the list is complete.
function findUserDataModelProblems() {
  const modelsDir = path.join(__dirname, '..', 'models')

  for (const fileName of fs.readdirSync(modelsDir)) {
    if (fileName.endsWith('.js')) {
      require(path.join(modelsDir, fileName))
    }
  }

  const registered = new Set(
    USER_DATA_MODELS.map((entry) => entry.model.modelName)
  )
  const problems = []

  for (const name of mongoose.modelNames()) {
    const model = mongoose.model(name)

    if (model === ACCOUNT_MODEL) {
      continue
    }

    if (model.schema.path('userId') && !registered.has(name)) {
      problems.push(
        `Model ${name} has a userId field but is not in USER_DATA_MODELS (backend/utils/userDataModels.js)`
      )
    }
  }

  const keys = new Set()

  for (const entry of USER_DATA_MODELS) {
    if (keys.has(entry.key)) {
      problems.push(`USER_DATA_MODELS has the key ${entry.key} twice`)
    }

    keys.add(entry.key)

    if (entry.owner.via) {
      const parent = getEntry(entry.owner.parent)

      if (!parent || !parent.owner.field) {
        problems.push(
          `USER_DATA_MODELS entry ${entry.key} must be owned through an entry owned directly by userId`
        )
      }
    } else if (!entry.model.schema.path(entry.owner.field)) {
      problems.push(
        `Model ${entry.model.modelName} has no ${entry.owner.field} field`
      )
    }

    // The download and the delete only find GridFS contents of entries
    // owned directly by userId
    if (entry.gridFs && !entry.owner.field) {
      problems.push(
        `USER_DATA_MODELS entry ${entry.key} has GridFS contents but is not owned directly by userId`
      )
    }

    // A view whose selected project is not marked would keep pointing at
    // a deleted project
    if (entry.model.schema.path('selectedProjectId') && !entry.selectedProject) {
      problems.push(
        `USER_DATA_MODELS entry ${entry.key} has a selectedProjectId field but no selectedProject marking`
      )
    }

    if (entry.selectedProject) {
      if (!entry.model.schema.path(entry.selectedProject)) {
        problems.push(
          `Model ${entry.model.modelName} has no ${entry.selectedProject} field`
        )
      }

      if (!entry.owner.field) {
        problems.push(
          `USER_DATA_MODELS entry ${entry.key} has selectedProject but is not owned directly by userId`
        )
      }
    }
  }

  return problems
}

module.exports = {
  USER_DATA_MODELS,
  ACCOUNT_MODEL,
  ownerFilter,
  readParentIds,
  resetSelectedProject,
  findUserDataModelProblems,
}
