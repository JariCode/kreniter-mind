const mongoose = require('mongoose')

// A column on a task board. Every project has its own board, and each user
// has one more board (projectId: null) for tasks without a project. The
// column is the task's status, and its category (stored only here) says
// whether the tasks in it are not started, in progress or completed;
// it is derived from the column's position only when the column is created,
// and after that only changes when the user changes it.
const boardColumnSchema = new mongoose.Schema(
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
      default: null,
    },

    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 50,
    },

    color: {
      type: String,
      required: true,
      match: /^#[0-9a-fA-F]{6}$/,
    },

    order: {
      type: Number,
      required: true,
      min: 0,
    },

    category: {
      type: String,
      enum: ['todo', 'in-progress', 'completed'],
      required: true,
    },
  },
  {
    timestamps: true,
  }
)

boardColumnSchema.index({ userId: 1, projectId: 1, order: 1 })

module.exports = mongoose.model('BoardColumn', boardColumnSchema)
