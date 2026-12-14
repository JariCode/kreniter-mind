const express = require('express')
const User = require('../models/User')
const { validateSettings } = require('../utils/settingsValidation')

const router = express.Router()

// Get the current user's settings. A user who has never changed them gets
// the schema defaults.
router.get('/', (req, res) => {
  res.json(req.user.settings)
})

// Save the current user's settings
router.put('/', async (req, res, next) => {
  try {
    // Also covers a request without a JSON body (req.body is undefined)
    const validated = validateSettings(req.body)

    if (validated.error) {
      return res.status(400).json({ error: validated.error })
    }

    const user = await User.findOneAndUpdate(
      { _id: req.user._id },
      { $set: validated.fields },
      { returnDocument: 'after', runValidators: true }
    )

    // The account was deleted while the request was on its way
    if (!user) {
      return res.status(404).json({ error: 'User not found' })
    }

    res.json(user.settings)
  } catch (error) {
    next(error)
  }
})

module.exports = router
