import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import electron from 'vite-plugin-electron/simple'
import path from 'path'
import { fileURLToPath } from 'url'
import dotenv from 'dotenv'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

/** Optional `.env` for build-time or future main-process values. */
dotenv.config({ path: path.join(__dirname, '.env') })

/** Baked into the Electron main bundle so packaged installs work without `.env` beside the .exe. */
const embedReleaseOwner = (process.env.ZEUS_RELEASE_OWNER ?? '').trim()
const embedReleaseRepo = (process.env.ZEUS_RELEASE_REPO ?? '').trim()
const embedSecondReleaseOwner = (process.env.ZEUS_SECOND_RELEASE_OWNER ?? '').trim()
const embedSecondReleaseRepo = (process.env.ZEUS_SECOND_RELEASE_REPO ?? '').trim()
const embedAleUsername = (process.env.ZEUS_ALE_USERNAME ?? process.env.VITE_ALE_USERNAME ?? '').trim()
const embedAlePassword = (process.env.ZEUS_ALE_PASSWORD ?? process.env.VITE_ALE_PASSWORD ?? '').trim()

export default defineConfig({
  plugins: [
    react(),
    electron({
      main: {
        entry: 'electron/main.ts',
        vite: {
          define: {
            __ZEUS_EMBED_WORKSHOP_URL__: JSON.stringify(process.env.WORKSHOP_URL ?? 'https://proxmox.stalk-great.ts.net:8443'),
            __ZEUS_EMBED_RELEASE_OWNER__: JSON.stringify(embedReleaseOwner),
            __ZEUS_EMBED_RELEASE_REPO__: JSON.stringify(embedReleaseRepo),
            __ZEUS_EMBED_SECOND_RELEASE_OWNER__: JSON.stringify(embedSecondReleaseOwner),
            __ZEUS_EMBED_SECOND_RELEASE_REPO__: JSON.stringify(embedSecondReleaseRepo),
            __ZEUS_EMBED_ALE_USERNAME__: JSON.stringify(embedAleUsername),
            __ZEUS_EMBED_ALE_PASSWORD__: JSON.stringify(embedAlePassword),
          },
          build: {
            outDir: 'dist-electron',
            rollupOptions: {
              external: ['electron', 'electron-updater', 'node-pty', 'mysql2', 'mysql2/promise', 'pg', 'ssh2', 'ws', 'basic-ftp', '@mimasu/tdt', '@aws-sdk/client-s3', '@aws-sdk/lib-storage', '@aws-sdk/client-sts', 'exceljs', 'jszip', 'nodemailer', 'imapflow', 'mqtt', 'ioredis', 'kafkajs'],
            },
          },
        },
      },
      preload: {
        input: path.join(__dirname, 'electron/preload.ts'),
        vite: {
          build: {
            outDir: 'dist-electron',
          },
        },
      },
      // Ensure renderer process handling is correct
      renderer: {},
    }),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
    // Prefer inlined WASM so barcode decode works offline (no CDN fetch of zbar.wasm).
    conditions: ['zbar-inlined', 'import', 'module', 'browser', 'default'],
  },
  optimizeDeps: {
    entries: [path.join(__dirname, 'index.html')],
    exclude: ['@undecaf/zbar-wasm'],
  },
  build: {
    commonjsOptions: {
      include: [/node_modules/],
    },
  },
  server: {
    // Prefer 5173; if taken (second Zeus instance), try 5174, 5175, …
    port: 5173,
    host: true,
    strictPort: false,
    proxy: {
      '/labelary': {
        target: 'http://api.labelary.com',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/labelary/, ''),
      },
    },
    fs: {
      deny: ['**/android/**', '**/ios/**'],
    },
    watch: {
      ignored: ['**/android/**', '**/ios/**', '**/node_modules/**'],
    },
  },
  base: './', 
})
