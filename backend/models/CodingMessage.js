const mongoose = require('mongoose')

// Lines of a repository file the user added to a question as context. Only
// where they are: the content is read from the clone when the question is
// asked and is never stored.
const referenceSchema = new mongoose.Schema(
  {
    path: { type: String, required: true, maxlength: 1000 },
    startLine: { type: Number, default: null, min: 1 },
    endLine: { type: Number, default: null, min: 1 },
  },
  { _id: false }
)

// What the AI read to answer: a tool and its arguments, never content
const sourceSchema = new mongoose.Schema(
  {
    tool: { type: String, required: true },
    path: { type: String, default: null },
    query: { type: String, default: null },
    startLine: { type: Number, default: null },
    endLine: { type: Number, default: null },
    name: { type: String, default: null },
  },
  { _id: false }
)

// One message of a Coding AI conversation. Belongs to the user through its
// conversation (userDataModels.js).
const codingMessageSchema = new mongoose.Schema(
  {
    conversationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CodingConversation',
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
    // The repository commit the question was asked about and the answer
    // read
    commit: {
      type: String,
      default: null,
    },
    // User messages: repository lines added as context
    references: {
      type: [referenceSchema],
      default: undefined,
    },
    // Assistant messages: what the AI read
    sources: {
      type: [sourceSchema],
      default: undefined,
    },
    // Assistant messages: repository paths mentioned in the answer that
    // exist in the repository, so the page can link them
    fileRefs: {
      type: [String],
      default: undefined,
    },
  },
  { timestamps: true }
)

module.exports = mongoose.model('CodingMessage', codingMessageSchema)
