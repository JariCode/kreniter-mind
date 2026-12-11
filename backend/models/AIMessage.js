const mongoose = require('mongoose')

const aiMessageSchema = new mongoose.Schema(
  {
    conversationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AIConversation',
      required: true,
      index: true,
    },
    role: {
      type: String,
      enum: ['user', 'assistant'],
      required: true,
    },
    content: {
      type: String,
      required: true,
      trim: true,
    },

    // Set on the message the app posts when a pending action is resolved
    // (confirmed, cancelled, expired or failed). Such a message is a record
    // written by the app, not by the model, and is passed to the model as
    // one (see buildModelInput in aiRoutes.js).
    actionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AIPendingAction',
      default: null,
    },
  },
  { timestamps: true }
)

module.exports = mongoose.model(
  'AIMessage',
  aiMessageSchema
)