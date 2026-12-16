const mongoose = require('mongoose')

// A file kept with an AI Assistant conversation: a file the user attached
// to a message, or an image the assistant generated. The content is in the
// 'aiAttachments' GridFS bucket, apart from the Files page's own bucket.
// Owned directly by userId (not only through the conversation), so the
// data download can include the content and every query can be scoped to
// the user.
const aiAttachmentSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    conversationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AIConversation',
      required: true,
      index: true,
    },
    // The user message the file was attached to, or the assistant reply
    // the image was generated for
    messageId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AIMessage',
      required: true,
      index: true,
    },
    kind: {
      type: String,
      enum: ['upload', 'generated_image'],
      required: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    // Decided by the server from the file name's extension, never taken
    // from the client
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

module.exports = mongoose.model('AIAttachment', aiAttachmentSchema)
