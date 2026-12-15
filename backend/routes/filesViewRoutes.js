const express = require('express')
const FilesView = require('../models/FilesView')
const {
  validateSelectedProjectId,
} = require('../utils/viewSelectionValidation')

const router = express.Router()

router.get('/', async (req, res, next) => {
  try {
    // One atomic upsert, so two requests at the same time (a fresh account,
    // or right after the app data was deleted) cannot both try to create
    // the row and fail on the unique userId index
    const filesView = await FilesView.findOneAndUpdate(
      { userId: req.user._id },
      {
        $setOnInsert: {
          selectedProjectId: null,
        },
      },
      {
        returnDocument: 'after',
        upsert: true,
        setDefaultsOnInsert: true,
      }
    )

    res.json(filesView)
  } catch (error) {
    next(error)
  }
})

router.put('/', async (req, res, next) => {
  try {
    // The Files view stores "No project" as the 'no-project' sentinel.
    const validation = await validateSelectedProjectId(
      req.user._id,
      req.body?.selectedProjectId,
      { allowNoProject: true }
    )

    if (validation.error) {
      return res.status(validation.status).json({
        error: validation.error,
      })
    }

    const { selectedProjectId } = validation

    const filesView =
      await FilesView.findOneAndUpdate(
        {
          userId: req.user._id,
        },
        {
          userId: req.user._id,
          selectedProjectId,
        },
        {
          returnDocument: 'after',
          upsert: true,
          runValidators: true,
          setDefaultsOnInsert: true,
        }
      )

    res.json(filesView)
  } catch (error) {
    next(error)
  }
})

module.exports = router
