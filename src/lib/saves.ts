// Boards kept in the account rather than this browser: ten per person,
// private, and updated in place once a board has an id.

import type { Part } from './circuit'
import { readJson } from './gallery'

export const MAX_SAVES = 10

/** Which saved board the editor is updating, so Save edits instead of adding. */
const CLOUD_KEY = 'breadboard.cloud'

export function readCloudId(): string | null {
  try {
    return localStorage.getItem(CLOUD_KEY)
  } catch {
    return null
  }
}

export function writeCloudId(id: string | null) {
  try {
    if (id) localStorage.setItem(CLOUD_KEY, id)
    else localStorage.removeItem(CLOUD_KEY)
  } catch {
    // A browser with no storage just keeps the board in memory.
  }
}

export type CloudSave = {
  id: string
  title: string
  partCount: number
  createdAt: string
  updatedAt: string
  parts: Part[]
}

type Board = { title: string; sketch: string; parts: Part[] }

function toSave(row: unknown): CloudSave | null {
  if (!row || typeof row !== 'object') return null
  const entry = row as Record<string, unknown>
  if (typeof entry.id !== 'string' || typeof entry.title !== 'string') return null
  const parts = Array.isArray(entry.parts) ? (entry.parts as Part[]) : []
  return {
    id: entry.id,
    title: entry.title,
    partCount: typeof entry.partCount === 'number' ? entry.partCount : parts.length,
    createdAt: typeof entry.createdAt === 'string' ? entry.createdAt : '',
    updatedAt: typeof entry.updatedAt === 'string' ? entry.updatedAt : '',
    parts,
  }
}

function auth(token: string) {
  return { authorization: `Bearer ${token}`, accept: 'application/json' }
}

export async function listSaves(token: string): Promise<{ saves: CloudSave[]; limit: number }> {
  const body = await readJson(await fetch('/api/saves', { headers: auth(token) }))
  const rows = Array.isArray(body.saves) ? body.saves : []
  const saves = rows.map(toSave).filter((entry): entry is CloudSave => entry !== null)
  return { saves, limit: typeof body.limit === 'number' ? body.limit : MAX_SAVES }
}

export type CloudBoard = CloudSave & { sketch: string }

export async function fetchSave(id: string, token: string): Promise<CloudBoard> {
  const body = await readJson(await fetch(`/api/saves/${id}`, { headers: auth(token) }))
  const entry = toSave(body)
  if (!entry || typeof body.sketch !== 'string') throw new Error('that board came back incomplete')
  return { ...entry, sketch: body.sketch }
}

export async function createSave(input: Board & { token: string }): Promise<{ id: string }> {
  const body = await readJson(
    await fetch('/api/saves', {
      method: 'POST',
      headers: { ...auth(input.token), 'content-type': 'application/json' },
      body: JSON.stringify({ title: input.title, sketch: input.sketch, parts: input.parts }),
    }),
  )
  if (typeof body.id !== 'string') throw new Error('the server did not say where it saved that')
  return { id: body.id }
}

export async function updateSave(input: Board & { id: string; token: string }): Promise<void> {
  await readJson(
    await fetch(`/api/saves/${input.id}`, {
      method: 'PUT',
      headers: { ...auth(input.token), 'content-type': 'application/json' },
      body: JSON.stringify({ title: input.title, sketch: input.sketch, parts: input.parts }),
    }),
  )
}

export async function deleteSave(id: string, token: string): Promise<void> {
  await readJson(await fetch(`/api/saves/${id}`, { method: 'DELETE', headers: auth(token) }))
}
