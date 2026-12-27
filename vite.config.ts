import { existsSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig, type Connect, type Plugin } from 'vite'
import { tutorHandler, writingHandler } from './server/handler.ts'

// Lets ANTHROPIC_API_KEY live in .env; only the server side reads it.
if (existsSync('.env')) process.loadEnvFile('.env')

const mount = ({ middlewares }: { middlewares: Connect.Server }) => {
  middlewares.use('/api/tutor', (req, res) => void tutorHandler(req, res))
  middlewares.use('/api/writing', (req, res) => void writingHandler(req, res))
}

/** Serves the AI endpoints from `vite` and `vite preview`, so the app needs no second process. */
const aiApi: Plugin = { name: 'ai-api', configureServer: mount, configurePreviewServer: mount }

// A relative base plus hash routing lets the build run from any static host or subfolder.
export default defineConfig({ base: './', plugins: [react(), aiApi], worker: { format: 'es' }, optimizeDeps: { include: ['@huggingface/transformers'] }, server: { watch: { ignored: ['**/data/**'] } } })
