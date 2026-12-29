require('dotenv').config()

const express = require('express')
const cors = require('cors')
const helmet = require('helmet')
const { clerkMiddleware } = require('@clerk/express')

const connectDatabase = require('./utils/database')
const {
  apiLimiter,
  aiLimiter,
  codingRepoLimiter,
  webhookLimiter,
} = require('./middleware/rateLimiter')
const authMiddleware = require('./middleware/authMiddleware')
const sanitize = require('./middleware/sanitize')
const { findUserDataModelProblems } = require('./utils/userDataModels')

const projectRoutes = require('./routes/projectRoutes')
const taskRoutes = require('./routes/taskRoutes')
const boardColumnRoutes = require('./routes/boardColumnRoutes')
const noteRoutes = require('./routes/noteRoutes')
const timeEntryRoutes = require('./routes/timeEntryRoutes')
const userRoutes = require('./routes/userRoutes')
const settingsRoutes = require('./routes/settingsRoutes')
const dashboardLayoutRoutes = require('./routes/dashboardLayoutRoutes')
const activeTimerRoutes = require('./routes/activeTimerRoutes')
const timelineRoutes = require('./routes/timelineRoutes')
const tasksViewRoutes = require('./routes/tasksViewRoutes')
const timeViewRoutes = require('./routes/timeViewRoutes')
const filesViewRoutes = require('./routes/filesViewRoutes')
const calendarViewRoutes = require('./routes/calendarViewRoutes')
const dataRoutes = require('./routes/dataRoutes')
const aiRoutes = require('./routes/aiRoutes')
const aiAttachmentRoutes = require('./routes/aiAttachmentRoutes')
const codingAiRoutes = require('./routes/codingAiRoutes')
const codingRepoRoutes = require('./routes/codingRepoRoutes')
const codingAttachmentRoutes = require('./routes/codingAttachmentRoutes')
const { resetRepositoryCache } = require('./coding/gitRepositoryCache')
const folderRoutes = require('./routes/folderRoutes')
const fileRoutes = require('./routes/fileRoutes')
const reportsViewRoutes = require('./routes/reportsViewRoutes')
const calendarEventRoutes = require('./routes/calendarEventRoutes')
const calendarRoutes = require('./routes/calendarRoutes')
const notificationRoutes = require('./routes/notificationRoutes')
const webhookRoutes = require('./routes/webhookRoutes')

const app = express()
const PORT = process.env.PORT || 5000

// Thrown by the CORS origin check below so the error handler can tell a
// disallowed origin apart from any other error reaching it.
class CorsOriginError extends Error {
  constructor(message) {
    super(message)
    this.name = 'CorsOriginError'
  }
}

// Allowed frontend origins
const allowedOrigins = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean)

// Trust the reverse proxy used in production
app.set('trust proxy', 1)

// Security
app.disable('x-powered-by')

app.use(helmet())

// This is a JSON-only API with no browser UI, so deny every browser
// feature helmet doesn't already cover via Permissions-Policy.
app.use((req, res, next) => {
  res.setHeader(
    'Permissions-Policy',
    'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()'
  )
  next()
})

// API responses hold the user's data, so the browser must not keep them in
// its cache
app.use('/api', (req, res, next) => {
  res.setHeader('Cache-Control', 'no-store')
  next()
})

// Allowed clock difference between Clerk and this server when verifying
// session tokens (iat/nbf/exp). Clerk's default is 5000 ms, which is too
// tight when the host clock drifts a few seconds behind.
const DEFAULT_CLERK_CLOCK_SKEW_MS = 30000
const parsedClockSkew = Number(process.env.CLERK_CLOCK_SKEW_MS)
const clerkClockSkewInMs =
  Number.isFinite(parsedClockSkew) && parsedClockSkew >= 0
    ? parsedClockSkew
    : DEFAULT_CLERK_CLOCK_SKEW_MS

app.use(clerkMiddleware({ clockSkewInMs: clerkClockSkewInMs }))

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) {
        return callback(null, true)
      }

      if (allowedOrigins.includes(origin)) {
        return callback(null, true)
      }

      return callback(
        new CorsOriginError('Origin not allowed by CORS')
      )
    },
  })
)

// Clerk webhooks: mounted before the app-wide body parsers below, since
// signature verification needs the exact raw request body. Not behind
// authMiddleware -- the caller is Clerk, not a signed-in user.
app.use('/api/webhooks', webhookLimiter, webhookRoutes)

// Rate limiting
app.use('/api', apiLimiter)

// AI routes accept base64-encoded file/audio attachments up to 10MB raw.
// Base64 encoding inflates that by roughly a third, so this scoped, larger
// limit is mounted ahead of the global one below -- it lets a request body
// that size actually finish parsing, so the attachment/audio size checks in
// aiRoutes.js run and return their specific error instead of the generic
// one below. The underlying request stream is fully consumed by the time
// this runs, so the stricter global parser skips re-parsing for these
// routes instead of double-reading it.
app.use(
  '/api/ai',
  express.json({
    limit: '15mb',
  })
)

// Coding AI questions carry up to three attachments (screenshots up to 5 MB
// each, text up to 1 MB), base64 encoded
app.use(
  '/api/coding-ai',
  express.json({
    limit: '21mb',
  })
)

// Request body limits
app.use(
  express.json({
    limit: '10mb',
  })
)

app.use(
  express.urlencoded({
    extended: false,
    limit: '10mb',
  })
)

// NoSQL injection protection
app.use(sanitize)

// Health check
app.get('/', (req, res) => {
  res.json({
    message: 'Kreniter Mind API is running',
  })
})

app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
  })
})

// Routes
app.use('/api/projects', authMiddleware, projectRoutes)
app.use('/api/tasks', authMiddleware, taskRoutes)
app.use('/api/board-columns', authMiddleware, boardColumnRoutes)
app.use('/api/notes', authMiddleware, noteRoutes)
app.use('/api/time-entries', authMiddleware, timeEntryRoutes)
app.use('/api/users', authMiddleware, userRoutes)
app.use('/api/settings', authMiddleware, settingsRoutes)
app.use('/api/dashboard-layout', authMiddleware, dashboardLayoutRoutes)
app.use('/api/active-timer', authMiddleware, activeTimerRoutes)
app.use('/api/timeline', authMiddleware, timelineRoutes)
app.use('/api/tasks-view', authMiddleware, tasksViewRoutes)
app.use('/api/time-view', authMiddleware, timeViewRoutes)
app.use('/api/ai', aiLimiter, authMiddleware, aiRoutes)
// Not under /api/ai: opening a conversation loads its attachments, which
// must not count against the AI rate limit (see aiAttachmentRoutes.js)
app.use('/api/ai-attachments', authMiddleware, aiAttachmentRoutes)
// Same AI rate limit as /api/ai; sending a message has its own lower limit
// on top (codingAiRoutes.js)
app.use('/api/coding-ai', aiLimiter, authMiddleware, codingAiRoutes)
// The Coding AI page's file browser: no AI, so not under the AI limit
app.use('/api/coding-repo', codingRepoLimiter, authMiddleware, codingRepoRoutes)
app.use('/api/coding-ai-attachments', authMiddleware, codingAttachmentRoutes)
app.use('/api/folders', authMiddleware, folderRoutes)
app.use('/api/files', authMiddleware, fileRoutes)
app.use('/api/reports-view', authMiddleware, reportsViewRoutes)
app.use('/api/files-view', authMiddleware, filesViewRoutes)
app.use('/api/calendar-view', authMiddleware, calendarViewRoutes)
app.use('/api/data', authMiddleware, dataRoutes)
app.use('/api/calendar-events', authMiddleware, calendarEventRoutes)
app.use('/api/calendar', authMiddleware, calendarRoutes)
app.use('/api/notifications', authMiddleware, notificationRoutes)

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    error: 'Route not found',
  })
})

// Error handler
app.use((err, req, res, next) => {
  // Bad input from the client, not a server fault -- return 400 with a
  // generic message instead of Mongoose's own text, which would leak
  // field/model names. Not logged as an error since it isn't one.
  if (err.name === 'CastError') {
    return res.status(400).json({
      error: 'Invalid ID',
    })
  }

  if (err.name === 'ValidationError') {
    return res.status(400).json({
      error: 'Invalid input',
    })
  }

  // Malformed JSON body -- a client mistake, not a server fault.
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({
      error: 'Invalid JSON',
    })
  }

  // Body over the express.json()/urlencoded() size limit.
  if (err.type === 'entity.too.large') {
    return res.status(413).json({
      error: 'Request too large',
    })
  }

  // Multer's upload size limit, raised in fileRoutes.js. Multer cleans up
  // the partial temp file on disk itself before raising this.
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({
      error: 'File is too large. Maximum size is 100 MB.',
    })
  }

  // Disallowed CORS origin, raised as CorsOriginError above.
  if (err.name === 'CorsOriginError') {
    return res.status(403).json({
      error: 'Origin not allowed',
    })
  }

  console.error(err)

  res.status(500).json({
    error: 'Internal server error',
  })
})

// Start server after database connection
async function startServer() {
  // Every model with user data must be in USER_DATA_MODELS, or deleting
  // and downloading the data would silently leave it out
  const modelProblems = findUserDataModelProblems()

  if (modelProblems.length > 0) {
    modelProblems.forEach((problem) => console.error(`ERROR: ${problem}`))
    console.error(
      'Backend not started: add the models above to USER_DATA_MODELS in backend/utils/userDataModels.js'
    )
    process.exit(1)
  }

  await connectDatabase()

  // Coding AI's repository clones from an earlier run (or a half-made
  // one) are removed; the cache starts empty
  try {
    await resetRepositoryCache()
  } catch (error) {
    console.error('Coding AI cache could not be reset:', error.code)
  }

  app.listen(PORT, () => {
    console.log(`Kreniter Mind backend running on port ${PORT}`)
  })
}

startServer()