import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const apiPort = process.env.EDUPREDICT_API_PORT ?? '8000'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // The browser calls /api on the same address; Vite forwards it to FastAPI.
  // The dev server may read the frontend and the docs folder, nothing else (not the database).
  server: { port: 5173, fs: { allow: ['.', '../docs'] }, proxy: { '/api': `http://127.0.0.1:${apiPort}` } },
})
