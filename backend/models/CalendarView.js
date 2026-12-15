const mongoose = require('mongoose')

// The views the Calendar page can show
const CALENDAR_VIEWS = ['month', 'week', 'day']

const calendarViewSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    view: {
      type: String,
      enum: CALENDAR_VIEWS,
      default: 'month',
    },
  },
  { timestamps: true }
)

const CalendarView = mongoose.model('CalendarView', calendarViewSchema)

module.exports = CalendarView
module.exports.CALENDAR_VIEWS = CALENDAR_VIEWS
