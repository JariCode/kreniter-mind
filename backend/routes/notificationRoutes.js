const express = require('express')
const mongoose = require('mongoose')
const NotificationRecord = require('../models/NotificationRecord')
const {
  findNotificationCandidates,
  claimNotifications,
} = require('../utils/notificationCandidates')

// The signed-in user's notifications. Every route acts on the user's own
// records only.
const router = express.Router()

const LIST_LIMIT = 50
const MAX_READ_IDS = 100

function countUnread(userId) {
  return NotificationRecord.countDocuments({ userId, readAt: null })
}

// The latest notifications, for the list in the header
router.get('/', async (req, res, next) => {
  try {
    const [notifications, unreadCount] = await Promise.all([
      NotificationRecord.find({ userId: req.user._id })
        .sort({ createdAt: -1 })
        .limit(LIST_LIMIT)
        .select('-userId -__v')
        .lean(),
      countUnread(req.user._id),
    ])

    res.json({ notifications, unreadCount })
  } catch (error) {
    next(error)
  }
})

// Creates the notifications that are due now and returns only those this
// request created; the browser shows them. Called by every open tab about
// once a minute: a notification another tab already created is not
// returned again. Nothing is created while notifications are off.
router.post('/check', async (req, res, next) => {
  try {
    const candidates = await findNotificationCandidates(
      req.user._id,
      req.user.settings?.notifications,
      new Date()
    )

    const created = await claimNotifications(req.user._id, candidates)

    res.json({
      created,
      unreadCount: await countUnread(req.user._id),
    })
  } catch (error) {
    next(error)
  }
})

// Marks notifications read: { ids: [...] } or { all: true }
router.patch('/read', async (req, res, next) => {
  try {
    const { ids, all } = req.body || {}
    const filter = { userId: req.user._id, readAt: null }

    if (all === true) {
      // Every unread one
    } else if (
      Array.isArray(ids) &&
      ids.length > 0 &&
      ids.length <= MAX_READ_IDS &&
      ids.every(
        (id) => typeof id === 'string' && mongoose.Types.ObjectId.isValid(id)
      )
    ) {
      filter._id = { $in: ids }
    } else {
      return res.status(400).json({ error: 'Invalid notification IDs' })
    }

    await NotificationRecord.updateMany(filter, {
      $set: { readAt: new Date() },
    })

    res.json({ unreadCount: await countUnread(req.user._id) })
  } catch (error) {
    next(error)
  }
})

module.exports = router
