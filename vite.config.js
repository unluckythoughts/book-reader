import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import proxyPlugin from './proxy-plugin.js'
import { fileURLToPath, URL } from 'node:url'
import { execSync } from 'node:child_process'

// Shown at the bottom of Settings. CI sets the run number (the APK's versionName is 1.0.<run>)
// and the commit; local builds read the commit from git.
const git = (cmd) => { try { return execSync(`git ${cmd}`, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() } catch { return '' } }
const BUILD = {
  version: process.env.GITHUB_RUN_NUMBER ? `1.0.${process.env.GITHUB_RUN_NUMBER}` : 'dev',
  sha: (process.env.GITHUB_SHA || git('rev-parse HEAD')).slice(0, 7) || 'unknown',
  dirty: !process.env.GITHUB_SHA && git('status --porcelain') !== '',
  date: new Date().toISOString()
}

export default defineConfig({
  plugins: [vue(), proxyPlugin()],
  define: { __BUILD__: JSON.stringify(BUILD) },
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  css: {
    preprocessorOptions: {
      less: { additionalData: `@import "@/styles/vars.less";` }
    }
  }
})
