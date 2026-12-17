const express = require('express')
const mongoose = require('mongoose')
const CodingAttachment = require('../models/CodingAttachment')
const { sendAttachmentDownload } = require('../utils/codingAttachments')

// Downloads of Coding AI attachments. Mounted apart from /api/coding-ai so
// opening a conversation does not use up the AI rate limit; the general
// API limit still applies.
const router = express.Router()

router.get('/:id/download', async (req, res, next) => {
  try {
    const { id } = req.params

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid attachment ID' })
    }

    const attachment = await CodingAttachment.findOne({
      _id: id,
      userId: req.user._id,
    })

    if (!attachment) {
      return res.status(404).json({ error: 'Attachment not found' })
    }

    sendAttachmentDownload(res, next, attachment)
  } catch (error) {
    next(error)
  }
})

module.exports = router
