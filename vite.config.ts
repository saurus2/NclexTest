import { readdir, readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

const originalPdf = '아카이브 통합 정리(시험 직전) 기출 표시.pdf'

function localStudySources(): Plugin {
  return {
    name: 'local-study-sources',
    apply: 'serve',
    configureServer(server) {
      const root = server.config.root
      const files = [
        { url: '/__nclex_local_archive.json', type: 'application/json; charset=utf-8', file: '.nclex-local-archive.json' },
        { url: '/__nclex_pdf_study.json', type: 'application/json; charset=utf-8', file: '.nclex-local-pdf-study.json' },
        { url: '/__nclex_pdf_study.pdf', type: 'application/pdf', file: originalPdf },
      ] as const

      for (const { url, type, file } of files) {
        server.middlewares.use(url, (request, response) => {
          const host = request.headers.host ?? ''
          const address = request.socket.remoteAddress
          const loopbackHost = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(host)
          const loopbackAddress = address === '127.0.0.1' || address === '::1' || address === '::ffff:127.0.0.1'
          response.setHeader('Cache-Control', 'no-store')
          response.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
          if (request.method !== 'GET' || !loopbackHost || !loopbackAddress) {
            response.statusCode = 404
            response.end()
            return
          }

          async function load() {
            const filename = type === 'application/pdf'
              ? (await readdir(root)).find((name) => name.normalize('NFC') === file)
              : file
            if (!filename) return null
            return readFile(resolve(root, filename))
          }

          void load().then(
            (data) => {
              if (data === null) {
                response.statusCode = 404
                response.end()
                return
              }
              response.setHeader('Content-Type', type)
              response.end(data)
            },
            (error: NodeJS.ErrnoException) => {
              response.statusCode = error.code === 'ENOENT' ? 404 : 500
              response.end()
            },
          )
        })
      }
    },
  }
}

export default defineConfig({
  base: process.env.PAGES_BASE_PATH || '/',
  plugins: [react(), localStudySources()],
  test: {
    include: ['src/**/*.test.{ts,tsx}'],
  },
})
