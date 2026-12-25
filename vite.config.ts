import { existsSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig, type Connect, type Plugin } from 'vite'
import { tutorHandler } from './server/handler.ts'

// Lets ANTHROPIC_API_KEY live in .env; only the server side reads it.
if (existsSync('.env')) process.loadEnvFile('.env')

const mount = ({ middlewares }: { middlewares: Connect.Server }) => {
  middlewares.use('/api/tutor', (req, res) => void tutorHandler(req, res))
}

/** Serves the AI tutor endpoint from `vite` and `vite preview`, so the app needs no second process. */
const tutorApi: Plugin = { name: 'tutor-api', configureServer: mount, configurePreviewServer: mount }

// A relative base plus hash routing lets the build run from any static host or subfolder.
export default defineConfig({ base: './', plugins: [react(), tutorApi], server: { watch: { ignored: ['**/data/**'] } } })
