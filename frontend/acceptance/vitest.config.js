import { mergeConfig } from 'vite'
import frontend from '../vite.config.js'

// This check requires both the frontend and backend packages to be installed.
export default mergeConfig(frontend, {
  test: { include: ['acceptance/*.check.jsx'], environment: 'jsdom' },
})
