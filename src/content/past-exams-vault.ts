import type { DatedTopic } from '../domain/past-exams'

/** Shape of public/past-exams.enc.json, written by scripts/encrypt-past-exams.mjs. */
interface Envelope { v: 1; iterations: number; salt: string; iv: string; data: string }

export interface RecallItem { id: string; source: string; date: string | null; place: string | null; title: string; category: string }
export interface PastExamVault {
  builtAt: string
  categories: { id: string; label: string }[]
  topics: (DatedTopic & { categoryId: string })[]
  recalls: RecallItem[]
}

/** The opened vault lives only in memory for this tab; reloading asks for the password again. */
let opened: PastExamVault | null = null

function bytes(base64: string) {
  return Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))
}

export async function fetchEnvelope(): Promise<Envelope> {
  const response = await fetch(`${import.meta.env.BASE_URL}past-exams.enc.json`, { cache: 'no-store' })
  if (!response.ok) throw new Error('기출 자료 파일을 불러오지 못했어요.')
  return await response.json() as Envelope
}

/** Decrypts with the password; throws 'wrong-password' when it does not match. */
export async function openVault(envelope: Envelope, password: string): Promise<PastExamVault> {
  const baseKey = await crypto.subtle.importKey('raw', new TextEncoder().encode(password.trim()), 'PBKDF2', false, ['deriveKey'])
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: bytes(envelope.salt), iterations: envelope.iterations },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt'],
  )
  let plain: ArrayBuffer
  try {
    plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes(envelope.iv) }, key, bytes(envelope.data))
  } catch {
    throw new Error('wrong-password')
  }
  const stream = new Blob([plain]).stream().pipeThrough(new DecompressionStream('gzip'))
  return JSON.parse(await new Response(stream).text()) as PastExamVault
}

export function rememberVault(vault: PastExamVault) { opened = vault }
export function rememberedVault(): PastExamVault | null { return opened }
export function forgetVault() { opened = null }
