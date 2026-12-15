const express = require('express')
const CalendarView = require('../models/CalendarView')
const { CALENDAR_VIEWS } = require('../models/CalendarView')

const router = express.Router()

router.get('/', async (req, res, next) => {
  try {
    let calendarView = await CalendarView.findOne({
      userId: req.user._id,
    })

    if (!calendarView) {
      calendarView = await CalendarView.create({
        userId: req.user._id,
        view: 'month',
      })
    }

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
