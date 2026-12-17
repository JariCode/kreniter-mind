const { rateLimit, ipKeyGenerator } = require('express-rate-limit')
const { getAuth } = require('@clerk/express')

// Builds the rate limit key: the Clerk userId when available, otherwise the IP.
// clerkMiddleware runs before the limiters in server.js, so getAuth works here.
function userOrIpKeyGenerator(req) {
  const { userId } = getAuth(req)

  if (userId) {
    return userId
  }

  return ipKeyGenerator(req.ip)
}

// Reads a request limit from an environment variable. Falls back to the default
// when the value is missing or not a positive integer.
function limitFromEnv(name, defaultLimit) {
  const limit = Number(process.env[name])

  return Number.isInteger(limit) && limit > 0 ? limit : defaultLimit
}

// API rate limiting

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: limitFromEnv('RATE_LIMIT_GENERAL_MAX', 1000),
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: userOrIpKeyGenerator,
  message: {
    error: 'Too many requests. Please try again later.',
  },
})

// AI routes rate limiting

const aiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: limitFromEnv('RATE_LIMIT_AI_MAX', 60),
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: userOrIpKeyGenerator,
  message: {
    error: 'Too many requests. Please try again later.',
  },
})

// AI image generation rate limiting

const aiImageLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: userOrIpKeyGenerator,
  message: {
    error: 'Too many requests. Please try again later.',
  },
})

// Coding AI messages: each one may clone a repository and run several
// model rounds, so a lower limit than the other AI routes. Comes on top
// of aiLimiter.

const codingAiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: limitFromEnv('RATE_LIMIT_CODING_AI_MAX', 30),
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: userOrIpKeyGenerator,
  message: {
    error: 'Too many requests. Please try again later.',
  },
})

// The Coding AI page's file browser: no AI, but a request may clone a
// repository, so a limit of its own instead of only the general one.
// Comes on top of apiLimiter.

const codingRepoLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: limitFromEnv('RATE_LIMIT_CODING_REPO_MAX', 300),
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: userOrIpKeyGenerator,
  message: {
    error: 'Too many requests. Please try again later.',
  },
})

// Data download and app data deletion: heavy and rarely needed, so a much
// lower limit than the other routes. Comes on top of apiLimiter.

const dataLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: limitFromEnv('RATE_LIMIT_DATA_MAX', 5),
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: userOrIpKeyGenerator,
  message: {
    error: 'Too many requests. Please try again later.',
  },
})

// Clerk webhook rate limiting. No Clerk user on these requests, so the key
// is always the IP.

const webhookLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 100,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: (req) => ipKeyGenerator(req.ip),
  message: {
    error: 'Too many requests. Please try again later.',
  },
})

module.exports = {
  apiLimiter,
  aiLimiter,
  aiImageLimiter,
  codingAiLimiter,
  codingRepoLimiter,
  dataLimiter,
  webhookLimiter,
}
