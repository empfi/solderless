// The boards kept on this device. They are the working copies: the one you have
// open is saved here as you type, and the start page lists all of them.

import type { Part } from './circuit'
import { partsFrom } from './scene'

const LIBRARY_KEY = 'breadboard.library'
const CURRENT_KEY = 'breadboard.current'

export type LocalSketch = {
  id: string
  /** The name the sketch itself suggests, from its first comment. */
  title: string
  /** A name the user gave this board, which the sketch cannot overwrite. */
  name?: string
  /** Opened from the gallery and not changed yet: kept, but not listed. */
  draft?: boolean
  /** The gallery listing this board published as, so publishing updates it. */
  publishedId?: string
  sketch: string
  parts: Part[]
  updatedAt: number
  /** The published board this was copied from, as `s/<id>`, if any. */
  source?: string
}

export function boardTitle(entry: LocalSketch): string {
  return entry.name ?? entry.title
}

/** The first comment line of a sketch, which is what people name boards with. */
export function sketchTitle(sketch: string): string {
  const line = sketch.split('\n').find((row) => /^\s*\/\/\s*\S/.test(row))
  // "Blink. Pin 13 also lights the L LED" is one title per card, not four.
  const text = (line ?? '')
    .replace(/^\s*\/\/\s*/, '')
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .split(/\.\s/)[0]
    .replace(/\.$/, '')
    .trim()
  if (!text) return 'Untitled board'
  return [...text].length > 48 ? `${[...text].slice(0, 47).join('')}…` : text
}

function isLocal(value: unknown): value is LocalSketch {
  if (!value || typeof value !== 'object') return false
  const entry = value as Record<string, unknown>
  if (typeof entry.id !== 'string' || entry.id === '') return false
  if (typeof entry.title !== 'string') return false
  if (typeof entry.sketch !== 'string') return false
  if (typeof entry.updatedAt !== 'number') return false
  if (entry.name !== undefined && typeof entry.name !== 'string') return false
  if (entry.draft !== undefined && typeof entry.draft !== 'boolean') return false
  if (entry.publishedId !== undefined && typeof entry.publishedId !== 'string') return false
  if (entry.source !== undefined && typeof entry.source !== 'string') return false
  return partsFrom(entry.parts) !== null
}

/**
 * Two copies holding exactly the same board and code are the same sketch, so
 * the older one goes. This is what collapses copies made from the same
 * published or account board into the one the user expects to see.
 */
function oneCopyOfEach(list: LocalSketch[]): LocalSketch[] {
  const seen = new Set<string>()
  return list.filter((entry) => {
    const key = `${entry.sketch}\u0000${JSON.stringify(entry.parts)}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

export function savedLibrary(): LocalSketch[] {
  const raw = localStorage.getItem(LIBRARY_KEY)
  if (!raw) return []
  try {
    const value: unknown = JSON.parse(raw)
    if (!Array.isArray(value)) return []
    const list = value.filter(isLocal)
    // A draft is hidden, so it never stands in for a listed board.
    const kept = new Set(oneCopyOfEach(list.filter((entry) => !entry.draft)).map((entry) => entry.id))
    const unique = list.filter((entry) => entry.draft || kept.has(entry.id))
    // Old duplicates are dropped from the store as well, not just hidden.
    if (unique.length !== list.length) writeLibrary(unique)
    return unique
  } catch {
    return []
  }
}

export function writeLibrary(list: LocalSketch[]) {
  try {
    localStorage.setItem(LIBRARY_KEY, JSON.stringify(list))
  } catch {
    /* a full disk should not stop the editor */
  }
}

export function newLocal(sketch: string, parts: Part[], source?: string): LocalSketch {
  return {
    id: `local-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    title: sketchTitle(sketch),
    sketch,
    parts,
    updatedAt: Date.now(),
    ...(source ? { source } : {}),
  }
}

export function ensureLibrary(sketch: string, parts: Part[]): LocalSketch[] {
  const list = savedLibrary()
  if (list.length > 0) return list
  // The starter is the editor's working copy, not a saved sketch: it stays a
  // draft, so the start page is empty until the first edit makes a board.
  const first = { ...newLocal(sketch, parts), draft: true }
  writeLibrary([first])
  return [first]
}

export function readCurrentId(): string | null {
  return localStorage.getItem(CURRENT_KEY)
}

export function writeCurrentId(id: string) {
  try {
    localStorage.setItem(CURRENT_KEY, id)
  } catch {
    /* nothing to do */
  }
}
