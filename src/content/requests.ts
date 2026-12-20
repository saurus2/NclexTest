import { z } from 'zod'
import resolvedInput from './requests.json'

const text = z.string().trim().min(1)
const resolvedSchema = z.array(z.object({
  id: text,
  request: text,
  resolvedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  reply: text,
}))

export type ResolvedRequest = z.infer<typeof resolvedSchema>[number]
export interface OpenRequest { id: string; text: string; createdAt: string }

export const resolvedRequests: ResolvedRequest[] = resolvedSchema.parse(resolvedInput)
  .sort((left, right) => right.resolvedAt.localeCompare(left.resolvedAt))

export const requestStorageKey = 'nclex-requests-v1'

/** Compare requests without check marks, spacing or closing punctuation. */
export function normalizeRequest(value: string) {
  return value
    .replace(/^(?:\s|☐|☑|✅|✔\uFE0F?|□|-)+/u, '')
    .replace(/[\s.!?~。]+$/u, '')
    .replace(/\s+/g, '')
    .toLowerCase()
}

export function findResolution(request: string, resolved: readonly ResolvedRequest[] = resolvedRequests) {
  const key = normalizeRequest(request)
  return key ? resolved.find((item) => normalizeRequest(item.request) === key) : undefined
}

/** The lines to paste to Claude: one "☐ request" line per open request. */
export function requestMessage(requests: readonly { text: string }[]) {
  return requests.map(({ text }) => `☐ ${text.trim()}`).join('\n')
}

const openSchema = z.array(z.object({ id: text, text, createdAt: text }))

export function readOpenRequests(storage: Pick<Storage, 'getItem'> = localStorage): OpenRequest[] {
  try {
    const parsed = openSchema.safeParse(JSON.parse(storage.getItem(requestStorageKey) ?? '[]'))
    return parsed.success ? parsed.data : []
  } catch {
    return []
  }
}

export function writeOpenRequests(requests: readonly OpenRequest[], storage: Pick<Storage, 'setItem'> = localStorage) {
  storage.setItem(requestStorageKey, JSON.stringify(requests))
}
