import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { htaccessPlugin, readBuiltHeaders } from './htaccess.js'

// https://vite.dev/config/
export default defineConfig(({ command, mode, isPreview }) => {
  const env = loadEnv(mode, '.', '')
  const basePath = env.VITE_BASE_PATH || '/'

  return {
    plugins: [react(), command === 'build' && htaccessPlugin(env)],
    // The dev server (npm run dev) stays at the root for local development and tests.
    base: command === 'build' || isPreview ? basePath : '/',
    // The same security headers as in production, from the built .htaccess
    preview: isPreview ? { headers: readBuiltHeaders('dist') } : undefined,
  }
})
