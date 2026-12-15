const express = require('express')
const { dataLimiter } = require('../middleware/rateLimiter')
const { deleteAppData } = require('../utils/deleteUserData')
const {
  sendUserDataExport,
  getUserDataSummary,
} = require('../utils/exportUserData')

// Settings > Data. Every route acts on the signed-in user's own data only.
const router = express.Router()

// What the app holds for the user, for the delete confirmation
router.get('/summary', async (req, res, next) => {
  try {
    res.json(await getUserDataSummary(req.user._id))
  } catch (error) {
    next(error)
  }
})

// All of the user's data as one zip: data.json and the Files contents
router.get('/export', dataLimiter, async (req, res, next) => {
  try {
    await sendUserDataExport(req.user._id, res)
  } catch (error) {
    next(error)
  }
})

// Deletes all app data but keeps the account and its settings. Deleting
// the account itself is done in Clerk.
router.delete('/', dataLimiter, async (req, res, next) => {
  try {
    const deleted = await deleteAppData(req.user._id)

    res.json({ deleted })
  } catch (error) {
    next(error)
  }
})

module.exports = router
