// A whole workspace in one file: the sketch and the board, so a setup can be
// handed to someone else (or kept) and loaded back exactly as it was.

import type { Part } from './circuit'
import { partsFrom } from './scene'

export const SETUP_FORMAT = 'breadboard-setup'
export const SETUP_FILE = 'breadboard-setup.json'

export type Setup = {
  format: typeof SETUP_FORMAT
  version: 1
  sketch: string
  parts: Part[]
}

export type ImportedSetup = Pick<Setup, 'sketch' | 'parts'>

export function setupText(sketch: string, parts: Part[]): string {
  const setup: Setup = { format: SETUP_FORMAT, version: 1, sketch, parts }
  return JSON.stringify(setup, null, 2)
}

/** Reads a setup file back, or says in a sentence why it cannot be used. */
export function parseSetup(text: string): ImportedSetup | { error: string } {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    return { error: 'that file is not JSON.' }
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { error: 'that file does not look like a breadboard setup.' }
  }

  const raw = value as Record<string, unknown>
  if (typeof raw.sketch !== 'string') {
    return { error: 'that file has no sketch in it.' }
  }
  if (!('parts' in raw)) {
    return { error: 'that file has no board in it.' }
  }
  const parts = partsFrom(raw.parts)
  if (!parts) {
    return { error: "that file's board has a part this editor does not understand." }
  }
  return { sketch: raw.sketch, parts }
}

export function saveSetupFile(sketch: string, parts: Part[]) {
  const blob = new Blob([setupText(sketch, parts)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = SETUP_FILE
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 2000)
}
