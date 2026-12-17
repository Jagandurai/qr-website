import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import mediaPlugin from './media-plugin.js'
export default defineConfig({ base: './', plugins: [react(), tailwindcss(), mediaPlugin()] })
