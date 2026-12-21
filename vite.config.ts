import { constants } from 'node:fs'
import { open, readdir, readFile } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { resolve } from 'node:path'
import { pipeline } from 'node:stream'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

const originalPdf = '아카이브 통합 정리(시험 직전) 기출 표시.pdf'
const fullStudyPdf = '1-1.Nclex 전범위.pdf'
const fullStudyPath = '/__nclex_full_study.pdf'
const masterStudyHtml = 'NCLEX_RN_Complete_Master_Question_Bank.html'
const masterStudyPath = '/__nclex_local_master.json'

function isLoopback(request: IncomingMessage) {
  const host = request.headers.host ?? ''
  const address = request.socket.remoteAddress
  return /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(host)
    && (address === '127.0.0.1' || address === '::1' || address === '::ffff:127.0.0.1')
}

function setPrivateHeaders(response: ServerResponse) {
  response.setHeader('Cache-Control', 'no-store')
  response.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
  response.setHeader('X-Content-Type-Options', 'nosniff')
}

async function openLocalSource(root: string, name: string) {
  const filename = (await readdir(root)).find((entry) => entry.normalize('NFC') === name)
  return filename ? open(resolve(root, filename), constants.O_RDONLY | constants.O_NOFOLLOW) : null
}

function requestedRange(header: string, size: number) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header)
  if (!match || (!match[1] && !match[2])) return null
  const [, first, last] = match
  const start = first ? Number(first) : Math.max(0, size - Number(last))
  const end = first && last ? Math.min(Number(last), size - 1) : size - 1
  const positions = [first, last].filter(Boolean).map(Number)
  if (positions.some((value) => !Number.isSafeInteger(value)) || start > end) return null
  return { start, end }
}

async function serveFullStudyPdf(root: string, request: IncomingMessage, response: ServerResponse) {
  const file = await openLocalSource(root, fullStudyPdf)
  if (!file) {
    response.writeHead(404).end()
    return
  }
  let streaming = false
  try {
    const stats = await file.stat()
    if (!stats.isFile() || stats.size === 0 || response.destroyed) {
      response.writeHead(404).end()
      return
    }
    const { size } = stats
    response.setHeader('Accept-Ranges', 'bytes')
    response.setHeader('Content-Type', 'application/pdf')
    if (request.method === 'HEAD') {
      response.writeHead(200, { 'Content-Length': size }).end()
      return
    }
    const header = request.headers['if-range'] ? undefined : request.headers.range
    const range = header ? requestedRange(header, size) : undefined
    if (range === null) {
      response.writeHead(416, { 'Content-Range': `bytes */${size}` }).end()
      return
    }

    const stream = file.createReadStream(range ?? undefined)
    streaming = true
    response.setHeader('Content-Length', range ? range.end - range.start + 1 : size)
    if (range) response.setHeader('Content-Range', `bytes ${range.start}-${range.end}/${size}`)
    response.writeHead(range ? 206 : 200)
    pipeline(stream, response, () => {})
  } finally {
    if (!streaming) await file.close()
  }
}

function extractMasterBank(html: string): unknown[] {
  const assignment = /\bconst\s+BANK\s*=\s*(?=\[)/u.exec(html)
  if (!assignment) throw new Error('Local Master bank array was not found')
  const start = assignment.index + assignment[0].length
  let depth = 0
  let inString = false
  let escaped = false
  for (let index = start; index < html.length; index++) {
    const character = html[index]
    if (inString) {
      if (escaped) escaped = false
      else if (character === '\\') escaped = true
      else if (character === '"') inString = false
    } else if (character === '"') {
      inString = true
    } else if (character === '[') {
      depth++
    } else if (character === ']' && --depth === 0) {
      const bank: unknown = JSON.parse(html.slice(start, index + 1))
      if (Array.isArray(bank)) return bank
      break
    }
  }
  throw new Error('Local Master bank must contain a JSON array')
}

async function serveMasterBank(root: string, request: IncomingMessage, response: ServerResponse) {
  const file = await openLocalSource(root, masterStudyHtml)
  if (!file) {
    response.writeHead(404).end()
    return
  }
  try {
    const stats = await file.stat()
    if (!stats.isFile() || stats.size > 2 * 1024 * 1024) {
      response.writeHead(404).end()
      return
    }
    const bank = request.method === 'GET' ? extractMasterBank(await file.readFile('utf8')) : null
    response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' })
    response.end(bank === null ? undefined : JSON.stringify(bank))
  } finally {
    await file.close()
  }
}

function localStudySources(): Plugin {
  return {
    name: 'local-study-sources',
    apply: 'serve',
    configureServer(server) {
      const root = server.config.root
      server.middlewares.use((request, response, next) => {
        const serve = request.url === fullStudyPath ? serveFullStudyPdf
          : request.url === masterStudyPath ? serveMasterBank : null
        if (!serve) {
          next()
          return
        }
        setPrivateHeaders(response)
        if (!isLoopback(request) || (request.method !== 'GET' && request.method !== 'HEAD')) {
          response.writeHead(404).end()
          return
        }
        void serve(root, request, response).catch((error: NodeJS.ErrnoException) => {
          if (response.destroyed) return
          if (response.headersSent) {
            response.destroy()
            return
          }
          response.writeHead(error.code === 'ENOENT' || error.code === 'ELOOP' ? 404 : 500).end()
        })
      })
      const files = [
        { url: '/__nclex_local_archive.json', type: 'application/json; charset=utf-8', file: '.nclex-local-archive.json' },
        { url: '/__nclex_pdf_study.json', type: 'application/json; charset=utf-8', file: '.nclex-local-pdf-study.json' },
        { url: '/__nclex_local_recalls.json', type: 'application/json; charset=utf-8', file: '.nclex-local-recalls.json' },
        { url: '/__nclex_pdf_study.pdf', type: 'application/pdf', file: originalPdf },
      ] as const

      for (const { url, type, file } of files) {
        server.middlewares.use(url, (request, response) => {
          setPrivateHeaders(response)
          if (request.method !== 'GET' || !isLoopback(request)) {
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
  // GitHub Pages gives '/NclexTest' with no trailing slash; Vite's BASE_URL must end in '/'.
  base: `${(process.env.PAGES_BASE_PATH || '/').replace(/\/+$/, '')}/`,
  plugins: [react(), localStudySources()],
  server: {
    fs: {
      deny: [
        '.env', '.env.*', '*.{crt,pem,key,p12,pfx,cer,der}', '.npmrc', '.yarnrc.yml', '**/.git/**',
        '**/*.pdf', '**/.nclex-local-*.json', '**/*Dion*.html', `**/${masterStudyHtml}`,
        '**/KakaoTalk_Photo_2026-12-17-23-03-28.jpeg',
        '**/KakaoTalk_Photo_2026-12-17-23-03-40.jpeg',
      ],
    },
  },
  test: {
    include: ['src/**/*.test.{ts,tsx}'],
  },
})
