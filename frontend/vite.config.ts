import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const apiPort = process.env.EDUPREDICT_API_PORT ?? '8000'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // The browser calls /api on the same address; Vite forwards it to FastAPI.
  server: { port: 5173, proxy: { '/api': `http://127.0.0.1:${apiPort}` } },
})
