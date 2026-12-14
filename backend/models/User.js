const mongoose = require('mongoose')
const { THEMES, DEFAULT_THEME } = require('../utils/settingsValidation')

const userSchema = new mongoose.Schema(
  {
    clerkId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },

    // The app's own settings. Name, email and password stay in Clerk.
    settings: {
      appearance: {
        theme: {
          type: String,
          enum: THEMES,
          default: DEFAULT_THEME,
        },
      },
    },
  },
  {
    timestamps: true,
  }
)

module.exports = mongoose.model('User', userSchema)