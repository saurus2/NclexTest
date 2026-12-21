#!/usr/bin/env node
/* global console, TextEncoder, Buffer */
// Encrypt the local recalled-exam collection for the password-protected 기출 모음 page.
// Reads .nclex-local-archive.json and .nclex-local-recalls.json (both gitignored, never published as plaintext),
// and encrypts with AES-256-GCM using a PBKDF2-SHA256 key derived from the password in
// .nclex-past-password (gitignored; created with a random value if missing). Writes public/past-exams.enc.json.
import { randomBytes, webcrypto } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync, chmodSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const iterations = 600_000
const passwordFile = resolve(root, '.nclex-past-password')

if (!existsSync(passwordFile)) {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789'
  const bytes = randomBytes(16)
  const chars = [...bytes].map((byte) => alphabet[byte % alphabet.length]).join('')
  writeFileSync(passwordFile, `${chars.match(/.{4}/g).join('-')}\n`, { mode: 0o600 })
  console.log(`새 비밀번호를 ${passwordFile} 에 만들었어요. (내용은 출력하지 않아요)`)
}
chmodSync(passwordFile, 0o600)
const password = readFileSync(passwordFile, 'utf8').trim()
if (password.length < 12) throw new Error('비밀번호는 12자 이상이어야 해요.')

const archive = JSON.parse(readFileSync(resolve(root, '.nclex-local-archive.json'), 'utf8'))
const recalls = existsSync(resolve(root, '.nclex-local-recalls.json'))
  ? JSON.parse(readFileSync(resolve(root, '.nclex-local-recalls.json'), 'utf8')).items
  : []
const payload = {
  version: 1,
  builtAt: new Date().toISOString(),
  categories: archive.categories.map(({ id, label }) => ({ id, label })),
  topics: archive.topics.map(({ id, categoryId, title, englishTitle, tag, summary, paragraphs, situations, notes, occurrences }) => ({
    id, categoryId, title, englishTitle, tag, summary, paragraphs, situations, notes, occurrences,
  })),
  recalls,
}

const salt = randomBytes(16)
const iv = randomBytes(12)
const { subtle } = webcrypto
const baseKey = await subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey'])
const key = await subtle.deriveKey(
  { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
  baseKey,
  { name: 'AES-GCM', length: 256 },
  false,
  ['encrypt'],
)
// No compression: older mobile browsers (iOS Safari before 16.4) have no DecompressionStream.
const ciphertext = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(payload))))
const out = resolve(root, 'public/past-exams.enc.json')
mkdirSync(dirname(out), { recursive: true })
writeFileSync(out, JSON.stringify({
  v: 1, kdf: 'PBKDF2-SHA256', iterations, cipher: 'AES-256-GCM', compression: 'none',
  salt: salt.toString('base64'), iv: iv.toString('base64'), data: Buffer.from(ciphertext).toString('base64'),
}))
console.log(`암호화 완료: ${out} (주제 ${payload.topics.length}개, 복기 ${payload.recalls.length}개)`)
