const express = require('express')
const CalendarView = require('../models/CalendarView')
const { CALENDAR_VIEWS } = require('../models/CalendarView')

const router = express.Router()

router.get('/', async (req, res, next) => {
  try {
    // One atomic upsert, so two requests at the same time (a fresh account,
    // or right after the app data was deleted) cannot both try to create
    // the row and fail on the unique userId index
    const calendarView = await CalendarView.findOneAndUpdate(
      { userId: req.user._id },
      {
        $setOnInsert: {
          view: 'month',
        },
      },
      {
        returnDocument: 'after',
        upsert: true,
        setDefaultsOnInsert: true,
      }
    )

    res.json(calendarView)
  } catch (error) {
    next(error)
  }
})

router.put('/', async (req, res, next) => {
  try {
    const view = req.body?.view

    if (!CALENDAR_VIEWS.includes(view)) {
      return res.status(400).json({
        error: 'Invalid view',
      })
    }

    const calendarView =
      await CalendarView.findOneAndUpdate(
        {
          userId: req.user._id,
        },
        {
          userId: req.user._id,
          view,
        },
        {
          returnDocument: 'after',
          upsert: true,
          runValidators: true,
          setDefaultsOnInsert: true,
        }
      )

    res.json(calendarView)
  } catch (error) {
    next(error)
  }
})

module.exports = router
