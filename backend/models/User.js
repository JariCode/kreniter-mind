const mongoose = require('mongoose')
const {
  THEMES,
  DEFAULT_THEME,
  ASSISTANT_CAPABILITIES,
  SPEECH_VOICES,
  DEFAULT_SPEECH_VOICE,
} = require('../utils/settingsValidation')

// Every capability is a Boolean that is on by default
const assistantCapabilitiesSchema = Object.fromEntries(
  ASSISTANT_CAPABILITIES.map((capability) => [
    capability,
    { type: Boolean, default: true },
  ])
)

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

      // What the AI Assistant may do. The backend enforces these: a turned
      // off feature is never offered to the model or carried out.
      ai: {
        assistant: {
          capabilities: assistantCapabilitiesSchema,

          // The voice answers are read aloud with
          voice: {
            type: String,
            enum: SPEECH_VOICES,
            default: DEFAULT_SPEECH_VOICE,
          },
        },
      },
    },
  },
  {
    timestamps: true,
  }
)

module.exports = mongoose.model('User', userSchema)