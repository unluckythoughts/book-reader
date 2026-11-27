import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import proxyPlugin from './proxy-plugin.js'
import { fileURLToPath, URL } from 'node:url'

export default defineConfig({
  plugins: [vue(), proxyPlugin()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  css: {
    preprocessorOptions: {
      less: { additionalData: `@import "@/styles/vars.less";` }
    }
  }
})
