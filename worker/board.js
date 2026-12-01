// One board, as it arrives from a browser: the title cleaned, the sketch and
// the parts checked against the shapes the editor draws. Shared by publishing
// to the gallery and saving to an account.

export const MAX_PARTS = 80
export const MAX_TITLE = 80
export const MAX_DESCRIPTION = 300
export const MAX_SKETCH = 20_000

// Terminal ids look like ard:D13, bb:20:a or bb:rail:tp:26. The board has 30
// columns and four rails (top and bottom, each a + and a -), so both of those
// sets have to be complete here or a board that touches the + rail is refused.
const COLUMN = '(?:[1-9]|[12][0-9]|30)'
const TERMINAL = new RegExp(
  `^(?:ard:[A-Za-z0-9]{1,10}|bb:${COLUMN}:[a-j]|bb:rail:(?:tp|tm|bp|bm):${COLUMN})$`,
)
const KINDS = new Set(['wire', 'resistor', 'ldr', 'led', 'pot', 'button'])
const LED_COLORS = new Set(['red', 'green', 'blue', 'yellow'])

function isNumber(value, min, max) {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
}

export function isPart(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  if (typeof value.id !== 'string' || value.id === '' || value.id.length > 48) return false
  if (typeof value.a !== 'string' || typeof value.b !== 'string' || value.a === value.b) return false
  if (!TERMINAL.test(value.a) || !TERMINAL.test(value.b)) return false
  if (typeof value.kind !== 'string' || !KINDS.has(value.kind)) return false

  if (value.kind === 'wire') return typeof value.color === 'string' && value.color.length <= 24
  if (value.kind === 'resistor') return isNumber(value.ohms, 1, 10_000_000)
  if (value.kind === 'ldr') return isNumber(value.light, 0, 1)
  if (value.kind === 'led') return typeof value.color === 'string' && LED_COLORS.has(value.color)
  if (value.kind === 'pot') {
    return (
      typeof value.w === 'string' &&
      TERMINAL.test(value.w) &&
      isNumber(value.ohms, 1, 10_000_000) &&
      isNumber(value.position, 0, 1)
    )
  }
  if (value.kind === 'button') return typeof value.pressed === 'boolean'
  return false
}

export function cleanTitle(raw) {
  return raw
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function cleanDescription(raw) {
  if (typeof raw !== 'string') return ''
  return cleanTitle(raw)
}

export function newId() {
  // Readable ids: no 0/o or 1/l to mistype when someone copies a link.
  const alphabet = 'abcdefghijkmnpqrstuvwxyz23456789'
  const bytes = crypto.getRandomValues(new Uint8Array(10))
  let id = ''
  for (const byte of bytes) id += alphabet[byte % alphabet.length]
  return id
}

/**
 * Validate a posted board. Returns `{ error }` or the cleaned board, so both
 * endpoints answer a bad body the same way.
 */
export function boardFrom(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { error: 'the body must be a JSON object' }
  }
  const title = typeof body.title === 'string' ? cleanTitle(body.title) : ''
  if ([...title].length > MAX_TITLE) return { error: `a title can be at most ${MAX_TITLE} characters` }
  const description = cleanDescription(body.description)
  if ([...description].length > MAX_DESCRIPTION) {
    return { error: `a description can be at most ${MAX_DESCRIPTION} characters` }
  }
  if (typeof body.sketch !== 'string') return { error: 'the sketch is missing' }
  if (body.sketch.length > MAX_SKETCH) {
    return { error: `a sketch can be at most ${MAX_SKETCH.toLocaleString('en-US')} characters` }
  }
  if (!Array.isArray(body.parts)) return { error: 'the board is missing' }
  if (body.parts.length > MAX_PARTS) return { error: `a board can hold at most ${MAX_PARTS} parts` }
  if (!body.parts.every(isPart)) return { error: 'that board has a part this server does not understand' }

  return { title: title || 'Untitled board', description, sketch: body.sketch, parts: body.parts }
}
