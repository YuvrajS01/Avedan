/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { offlineApp } from './vite.offline'

export default defineConfig({
  plugins: [react(), offlineApp()],
  test: {
    environment: 'jsdom',
    setupFiles: './src/tests/setup.ts',
  },
})
