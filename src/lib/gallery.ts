// Talking to the Worker: the gallery is public, publishing needs a session
// token from Clerk, which the Worker verifies before it writes anything.

import type { Part } from './circuit'

export type GalleryEntry = {
  id: string
  title: string
  description: string
  partCount: number
  createdAt: string
  updatedAt: string
  parts: Part[]
}

export type SharedSketch = GalleryEntry & {
  sketch: string
}

function apiError(status: number, message: string): Error {
  return Object.assign(new Error(message), { status })
}

export function isGone(error: unknown): boolean {
  return (error as { status?: number } | null)?.status === 404
}

export async function readJson(response: Response): Promise<Record<string, unknown>> {
  const body = (await response.json().catch(() => null)) as Record<string, unknown> | null
  if (!response.ok) {
    // Say how long, not just "slow down".
    if (response.status === 429) {
      const wait = Number(response.headers.get('retry-after'))
      const seconds = Number.isFinite(wait) && wait > 0 ? Math.ceil(wait) : 60
      const how = seconds < 90 ? `${seconds}s` : `${Math.ceil(seconds / 60)} min`
      throw apiError(429, `the gallery needs a breather - try again in ${how}`)
    }
    const message = typeof body?.error === 'string' ? body.error : `the server said ${response.status}`
    throw apiError(response.status, message)
  }
  if (!body) throw new Error('the server sent no answer')
  return body
}

function toEntry(row: unknown): GalleryEntry | null {
  if (!row || typeof row !== 'object') return null
  const entry = row as Record<string, unknown>
  if (typeof entry.id !== 'string' || typeof entry.title !== 'string') return null
  const parts = Array.isArray(entry.parts) ? (entry.parts as Part[]) : []
  return {
    id: entry.id,
    title: entry.title,
    description: typeof entry.description === 'string' ? entry.description : '',
    partCount: typeof entry.partCount === 'number' ? entry.partCount : parts.length,
    createdAt: typeof entry.createdAt === 'string' ? entry.createdAt : '',
    updatedAt: typeof entry.updatedAt === 'string' ? entry.updatedAt : '',
    parts,
  }
}

export async function listSketches(): Promise<GalleryEntry[]> {
  const body = await readJson(await fetch('/api/sketches', { headers: { accept: 'application/json' } }))
  const rows = Array.isArray(body.sketches) ? body.sketches : []
  return rows.map(toEntry).filter((entry): entry is GalleryEntry => entry !== null)
}

export async function mySketchIds(token: string): Promise<string[]> {
  const body = await readJson(await fetch('/api/sketches/mine', { headers: auth(token) }))
  const rows = Array.isArray(body.ids) ? body.ids : []
  return rows.filter((id): id is string => typeof id === 'string')
}

export async function fetchSketch(id: string): Promise<SharedSketch> {
  const body = await readJson(await fetch(`/api/sketches/${id}`, { headers: { accept: 'application/json' } }))
  if (typeof body.sketch !== 'string' || !Array.isArray(body.parts)) {
    throw new Error('that sketch came back incomplete')
  }
  const entry = toEntry(body)
  if (!entry) throw new Error('that sketch came back incomplete')
  return { ...entry, id, sketch: body.sketch }
}

function auth(token: string) {
  return { authorization: `Bearer ${token}`, accept: 'application/json' }
}

export async function publishSketch(input: {
  title: string
  description: string
  sketch: string
  parts: Part[]
  token: string
}): Promise<{ id: string; title: string }> {
  const body = await readJson(
    await fetch('/api/sketches', {
      method: 'POST',
      headers: { ...auth(input.token), 'content-type': 'application/json' },
      body: JSON.stringify({
        title: input.title,
        description: input.description,
        sketch: input.sketch,
        parts: input.parts,
      }),
    }),
  )
  return {
    id: typeof body.id === 'string' ? body.id : '',
    title: typeof body.title === 'string' ? body.title : input.title,
  }
}

/**
 * Change a listing. Without a board it is the words alone; with one, the board
 * and its code are replaced, which is how publishing again updates a listing.
 */
export async function updateListing(input: {
  id: string
  title: string
  description: string
  token: string
  board?: { sketch: string; parts: Part[] }
}): Promise<void> {
  await readJson(
    await fetch(`/api/sketches/${input.id}`, {
      method: 'PATCH',
      headers: { ...auth(input.token), 'content-type': 'application/json' },
      body: JSON.stringify({
        title: input.title,
        description: input.description,
        ...input.board,
      }),
    }),
  )
}

export async function deleteSketch(id: string, token: string): Promise<void> {
  await readJson(await fetch(`/api/sketches/${id}`, { method: 'DELETE', headers: auth(token) }))
}
