const mongoose = require('mongoose')

// A file the user attached to a Coding AI question: code, a log, an error
// message pasted as text, or a screenshot. The content is in the
// 'codingAttachments' GridFS bucket. Owned directly by userId, so every
// query can be scoped to the user and the data download can include the
// content.
const codingAttachmentSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    conversationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CodingConversation',
      required: true,
      index: true,
    },
    messageId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CodingMessage',
      required: true,
      index: true,
    },
    // upload: a file the user picked; pasted: text the user pasted and
    // turned into an attachment
    kind: {
      type: String,
      enum: ['upload', 'pasted'],
      required: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    // Decided by the server from the file name's extension
    mimeType: {
      type: String,
      required: true,
    },
    // Counted by the server from the decoded content
    size: {
      type: Number,
      required: true,
    },
    gridFsId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
  },
  { timestamps: true }
)

module.exports = mongoose.model('CodingAttachment', codingAttachmentSchema)
