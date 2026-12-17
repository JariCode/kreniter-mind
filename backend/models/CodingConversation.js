const mongoose = require('mongoose')

// A Coding AI conversation. It always belongs to one of the user's
// projects: the project's repositoryUrl is the repository the AI reads.
// Deleted together with the project (deleteActions.js).
const codingConversationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: true,
      index: true,
    },
    title: {
      type: String,
      default: 'New conversation',
      trim: true,
      maxlength: 200,
    },
  },
  { timestamps: true }
)

module.exports = mongoose.model(
  'CodingConversation',
  codingConversationSchema
)
