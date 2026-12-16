const express = require('express')
const mongoose = require('mongoose')
const AIAttachment = require('../models/AIAttachment')
const { getBucket } = require('../utils/aiAttachments')

// Downloads of AI conversation attachments. Mounted apart from /api/ai so a
// conversation with many images does not use up the AI rate limit just by
// being opened; the general API limit still applies.
const router = express.Router()

// Download an attachment
router.get('/:id/download', async (req, res, next) => {
  try {
    const { id } = req.params

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        error: 'Invalid attachment ID',
      })
    }

    const attachment = await AIAttachment.findOne({
      _id: id,
      userId: req.user._id,
    })

    if (!attachment) {
      return res.status(404).json({
        error: 'Attachment not found',
      })
    }

    // The same safe headers as a Files download: the MIME type the server
    // decided, helmet's nosniff, a CSP that keeps a file opened from its
    // URL from running anything, and always a download, never inline
    res.setHeader('Content-Type', attachment.mimeType)
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'none'; style-src 'unsafe-inline'; sandbox"
    )
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${encodeURIComponent(attachment.name)}"`
    )
    res.setHeader('Cache-Control', 'private, no-store')

    const downloadStream = getBucket().openDownloadStream(
      attachment.gridFsId
    )

    downloadStream.on('error', next)
    downloadStream.pipe(res)
  } catch (error) {
    next(error)
  }
})

module.exports = router
