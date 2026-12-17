import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ mode }) => ({
  base: mode === 'development' ? '/' : '/my-works/secplus-easy-en/',
  plugins: [react(), tailwindcss()],
}))
