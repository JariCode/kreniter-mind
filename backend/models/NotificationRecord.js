const mongoose = require('mongoose')
const { NOTIFICATION_TYPES } = require('../utils/settingsValidation')

// How long a notification is kept. MongoDB's TTL monitor removes older ones
// on its own (it runs about once a minute, so removal is not to the second).
const NOTIFICATION_RETENTION_DAYS = 30

// One notification the user has been given. The record is also what stops
// the same thing being notified twice: key is unique per user, so when two
// tabs (or a reloaded page, or two devices) check at the same moment, only
// one of them creates the record and shows the notification.
const notificationRecordSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },

    type: {
      type: String,
      enum: NOTIFICATION_TYPES,
      required: true,
    },

    // What was notified, e.g. "taskDue:<taskId>:2026-12-15". A new due
    // date or start time makes a new key, and so a new notification.
    key: {
      type: String,
      required: true,
      maxlength: 200,
    },

    // The task, calendar event or timer the notification is about
    refId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },

    // The text as it was shown, so the list still reads right after the
    // task or event is changed or deleted
    title: {
      type: String,
      required: true,
      maxlength: 200,
    },

    body: {
      type: String,
      default: '',
      maxlength: 300,
    },

    // When the thing happens: the due day, the event's start, or when the
    // timer passed the limit
    dueAt: {
      type: Date,
      required: true,
    },

    readAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (doc, ret) => {
        delete ret.userId
        delete ret.__v
        return ret
      },
    },
  }
)

notificationRecordSchema.index({ userId: 1, key: 1 }, { unique: true })
notificationRecordSchema.index({ userId: 1, createdAt: -1 })
notificationRecordSchema.index(
  { createdAt: 1 },
  { expireAfterSeconds: NOTIFICATION_RETENTION_DAYS * 24 * 60 * 60 }
)

module.exports = mongoose.model(
  'NotificationRecord',
  notificationRecordSchema
)
module.exports.NOTIFICATION_RETENTION_DAYS = NOTIFICATION_RETENTION_DAYS
