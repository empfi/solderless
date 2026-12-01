import type { Part } from './circuit'
import { getTerminal } from './geometry'
import { readSaved, writeSaved } from './starter'

export const PARTS_KEY = 'breadboard.parts'

export const DEFAULT_PARTS: Part[] = [
  { id: 'wire-d13', kind: 'wire', a: 'ard:D13', b: 'bb:20:a', color: '#d8a13c' },
  { id: 'res-220', kind: 'resistor', a: 'bb:20:b', b: 'bb:24:b', ohms: 220 },
  { id: 'led-red', kind: 'led', a: 'bb:24:e', b: 'bb:26:e', color: 'red' },
  { id: 'wire-gnd-led', kind: 'wire', a: 'bb:26:d', b: 'bb:rail:tm:26', color: '#2f2f2c' },
  { id: 'wire-gnd', kind: 'wire', a: 'ard:GND2', b: 'bb:rail:tm:14', color: '#2f2f2c' },
]

export const WIRE_COLORS = [
  { hex: '#d8a13c', name: 'Amber' },
  { hex: '#c7473a', name: 'Red' },
  { hex: '#2f2f2c', name: 'Black' },
  { hex: '#3f7f4f', name: 'Green' },
  { hex: '#3d6ea8', name: 'Blue' },
  { hex: '#efeee9', name: 'White' },
]

/** The one trimmer value the simulator offers: a common 10 kΩ part. */
export const POT_OHMS = 10000

export const LED_CHOICES = [
  { id: 'red', name: 'Red', hex: '#e0503f' },
  { id: 'green', name: 'Green', hex: '#4fae5f' },
  { id: 'blue', name: 'Blue', hex: '#4a76e0' },
  { id: 'yellow', name: 'Yellow', hex: '#e9c23f' },
] as const

export function partsFrom(value: unknown): Part[] | null {
  if (!Array.isArray(value) || !value.every(isPart)) return null
  return value
}

export function savedParts(): Part[] | null {
  const raw = readSaved(PARTS_KEY)
  if (!raw) return null
  try {
    return partsFrom(JSON.parse(raw))
  } catch {
    return null
  }
}

export function saveParts(parts: Part[]) {
  const value = JSON.stringify(parts)
  writeSaved(PARTS_KEY, value, value === JSON.stringify(DEFAULT_PARTS))
}

/** A part read back from storage: every terminal must still exist. */
function isPart(value: unknown): value is Part {
  if (!value || typeof value !== 'object') return false
  const part = value as Record<string, unknown>
  if (typeof part.id !== 'string' || part.id === '') return false
  if (typeof part.a !== 'string' || typeof part.b !== 'string' || part.a === part.b) return false
  if (!getTerminal(part.a) || !getTerminal(part.b)) return false
  if (part.kind === 'wire') return typeof part.color === 'string'
  if (part.kind === 'resistor') return typeof part.ohms === 'number' && part.ohms > 0
  if (part.kind === 'ldr') return typeof part.light === 'number' && part.light >= 0 && part.light <= 1
  if (part.kind === 'led') return LED_CHOICES.some((c) => c.id === part.color)
  if (part.kind === 'pot') {
    return (
      typeof part.w === 'string' &&
      typeof part.ohms === 'number' &&
      part.ohms > 0 &&
      typeof part.position === 'number' &&
      part.position >= 0 &&
      part.position <= 1
    )
  }
  if (part.kind === 'button') return typeof part.pressed === 'boolean'
  return false
}

let counter = 0
export function nextId(prefix: string) {
  counter += 1
  return `${prefix}-${Date.now().toString(36)}-${counter}`
}
