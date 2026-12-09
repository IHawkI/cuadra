import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// base './' permite servir el build desde el WebView de Capacitor (file://)
export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: './',
})
