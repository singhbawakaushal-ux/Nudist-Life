import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { galleryUpload } from './server/galleryUpload.js'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), galleryUpload()],
})
