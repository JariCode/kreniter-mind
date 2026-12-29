import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

// public/.htaccess is a template: the build puts the addresses that depend
// on the environment into its Content-Security-Policy.

function requireVariable(env, name) {
  const value = (env[name] || '').trim()

  if (!value) {
    throw new Error(
      `Build stopped: ${name} is not set. It is needed for the Content-Security-Policy in .htaccess.`
    )
  }

  return value
}

function apiOrigin(env) {
  const value = requireVariable(env, 'VITE_API_URL')

  if (!/^https?:\/\//.test(value) || !URL.canParse(value)) {
    throw new Error(
      'Build stopped: VITE_API_URL must be a full address, e.g. http://localhost:5000/api.'
    )
  }

  return new URL(value).origin
}

// A publishable key is pk_test_ or pk_live_ and the host of Clerk's Frontend
// API with a $ at the end, base64 encoded
function clerkOrigin(env) {
  const key = requireVariable(env, 'VITE_CLERK_PUBLISHABLE_KEY')
  let host = ''

  try {
    host = atob(key.replace(/^pk_(test|live)_/, ''))
  } catch {
    // Not base64: reported below
  }

  if (!/^pk_(test|live)_/.test(key) || !/^[a-z0-9-]+(\.[a-z0-9-]+)+\$$/i.test(host)) {
    throw new Error(
      'Build stopped: VITE_CLERK_PUBLISHABLE_KEY is not a valid Clerk publishable key.'
    )
  }

  return `https://${host.slice(0, -1)}`
}

// Writes dist/.htaccess. The variables are read before the build starts, so
// a missing one stops it at once.
export function htaccessPlugin(env) {
  const values = {
    __API_ORIGIN__: apiOrigin(env),
    __CLERK_ORIGIN__: clerkOrigin(env),
  }
  let config

  return {
    name: 'htaccess',
    configResolved(resolved) {
      config = resolved
    },
    writeBundle() {
      let text = readFileSync(join(config.publicDir, '.htaccess'), 'utf8')

      for (const [placeholder, value] of Object.entries(values)) {
        text = text.replaceAll(placeholder, value)
      }

      writeFileSync(
        join(config.root, config.build.outDir, '.htaccess'),
        text
      )
    },
  }
}

// The headers of a built .htaccess, for the preview server, which does not
// read the file itself
export function readBuiltHeaders(outDir) {
  const text = readFileSync(join(outDir, '.htaccess'), 'utf8')

  return Object.fromEntries(
    [...text.matchAll(/^\s*Header always set (\S+) "(.*)"$/gm)].map(
      ([, name, value]) => [name, value]
    )
  )
}
