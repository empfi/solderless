// A small Arduino (C++) to JavaScript translator plus a cooperative runtime.
//
// It supports the sketch shapes that matter for breadboard work: setup/loop,
// pinMode, digital/analog write and read, delay, Serial, helper functions and
// the usual constants. Anything it cannot translate comes back as an error
// instead of silently doing nothing.

import type { PinStates } from './circuit'
import { readSaved, writeSaved } from './starter'

export type ConsoleKind = 'info' | 'error' | 'serial' | 'success'
export type ConsoleLine = {
  id: number
  kind: ConsoleKind
  text: string
  /** When it arrived, so the monitor can stamp it like a real one. */
  at: number
}

export type CompileResult = { code: string; error?: string; line?: number }

export type SketchProblem = { line: number; message: string }

const TYPE_CORE =
  /(?:(?:unsigned|signed|const|static|volatile)\s+)*(?:void|int|long|short|char|float|double|byte|word|boolean|bool|String|uint8_t|int8_t|uint16_t|int16_t|uint32_t|int32_t|size_t)/

const TYPE_RE = new RegExp(`\\b${TYPE_CORE.source}\\b`, 'g')
const FN_RE = new RegExp(
  `(?:^|[^\\w])((?:${TYPE_CORE.source})\\s+([A-Za-z_]\\w*)\\s*\\()`,
  'g',
)

type FnDef = { name: string; params: string[]; body: string }

/** Runs a transform on everything except string/char literals. */
function mapOutsideStrings(code: string, transform: (chunk: string) => string): string {
  let out = ''
  let buf = ''
  let i = 0
  while (i < code.length) {
    const c = code[i]
    if (c === '"' || c === "'" || c === '`') {
      out += transform(buf)
      buf = ''
      let j = i + 1
      while (j < code.length) {
        if (code[j] === '\\') {
          j += 2
          continue
        }
        if (code[j] === c) {
          j++
          break
        }
        j++
      }
      out += code.slice(i, j)
      i = j
      continue
    }
    buf += c
    i++
  }
  return out + transform(buf)
}

function stripComments(src: string): string {
  let out = ''
  let i = 0
  while (i < src.length) {
    const c = src[i]
    const n = src[i + 1]
    if (c === '/' && n === '/') {
      while (i < src.length && src[i] !== '\n') i++
      continue
    }
    if (c === '/' && n === '*') {
      i += 2
      while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) {
        if (src[i] === '\n') out += '\n'
        i++
      }
      i += 2
      continue
    }
    if (c === '"' || c === "'") {
      const quote = c
      out += c
      i++
      while (i < src.length) {
        if (src[i] === '\\') {
          out += src[i] + (src[i + 1] ?? '')
          i += 2
          continue
        }
        out += src[i]
        if (src[i] === quote) {
          i++
          break
        }
        i++
      }
      continue
    }
    out += c
    i++
  }
  return out
}

function matchClosing(code: string, openIndex: number, open: string, close: string): number {
  let depth = 0
  for (let i = openIndex; i < code.length; i++) {
    const c = code[i]
    if (c === '"' || c === "'") {
      const quote = c
      i++
      while (i < code.length) {
        if (code[i] === '\\') {
          i += 2
          continue
        }
        if (code[i] === quote) break
        i++
      }
      continue
    }
    if (c === open) depth++
    else if (c === close) {
      depth--
      if (depth === 0) return i
    }
  }
  return -1
}

function cleanParam(raw: string): string {
  const param = raw.trim()
  if (!param) return ''
  const stripped = param.replace(
    new RegExp(`^(?:(?:unsigned|signed|const|static)\\s+)*${TYPE_CORE.source}\\s+`),
    '',
  )
  return stripped.trim()
}

function insertGuards(code: string): string {
  return mapOutsideStrings(code, (chunk) => {
    let out = ''
    let i = 0
    while (i < chunk.length) {
      const match = /^(while|for|do)\b/.exec(chunk.slice(i))
      const boundary = i === 0 || /[^\w$]/.test(chunk[i - 1])
      if (match && boundary) {
        const keyword = match[1]
        let j = i + keyword.length
        if (keyword === 'do') {
          while (j < chunk.length && /\s/.test(chunk[j])) j++
          if (chunk[j] === '{') {
            out += chunk.slice(i, j + 1) + '__guard(); '
            i = j + 1
            continue
          }
        } else {
          while (j < chunk.length && /\s/.test(chunk[j])) j++
          if (chunk[j] === '(') {
            const close = matchClosing(chunk, j, '(', ')')
            if (close !== -1) {
              let k = close + 1
              while (k < chunk.length && /\s/.test(chunk[k])) k++
              if (chunk[k] === '{') {
                out += chunk.slice(i, k + 1) + '__guard(); '
                i = k + 1
                continue
              }
            }
          }
        }
      }
      out += chunk[i]
      i++
    }
    return out
  })
}

const AWAIT_CALL = ['delay', 'delayMicroseconds']

/** Blanks out string bodies so their punctuation cannot confuse the scan. */
function maskStrings(line: string): string {
  let out = ''
  let quote = ''
  for (let i = 0; i < line.length; i++) {
    const c = line[i]
    if (quote) {
      if (c === '\\') {
        out += '  '
        i++
        continue
      }
      if (c === quote) quote = ''
      out += ' '
      continue
    }
    if (c === '"' || c === "'") {
      quote = c
      out += ' '
      continue
    }
    out += c
  }
  return out
}

/** A line ending in one of these carries on into the next line. */
const CONTINUES = new Set([
  '(',
  '[',
  ',',
  '+',
  '-',
  '*',
  '/',
  '%',
  '=',
  '&',
  '|',
  '!',
  '?',
  '<',
  '>',
  '.',
  ':',
  '\\',
])

function nextCodeLine(lines: string[], from: number): string | undefined {
  for (let i = from + 1; i < lines.length; i++) {
    if (lines[i]) return lines[i]
  }
  return undefined
}

/**
 * C++ is stricter than the JavaScript the sketch is translated into, so a
 * missing semicolon would otherwise sail through: JavaScript inserts one for
 * us. This catches the mistakes the parser cannot see, with the line number the
 * editor shows.
 */
export function lintSketch(source: string): SketchProblem | null {
  const lines = stripComments(source)
    .split('\n')
    .map((line) => line.trim())

  const openBraces: number[] = []
  let openParens = 0

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (!line || line.startsWith('#')) continue
    const masked = maskStrings(line)

    for (const ch of masked) {
      if (ch === '{') openBraces.push(i + 1)
      else if (ch === '}') {
        if (!openBraces.length) return { line: i + 1, message: "unexpected '}'" }
        openBraces.pop()
      } else if (ch === '(') openParens += 1
      else if (ch === ')') {
        openParens -= 1
        if (openParens < 0) return { line: i + 1, message: "unexpected ')'" }
      }
    }

    // `if (schalter = HIGH)` compiles in C++ - it assigns, then tests the
    // value, which is almost never what was meant. Catch it before the sketch
    // runs and lights something the author did not ask for.
    const branch = /\b(if|while)\s*\((.*)\)/.exec(masked)
    if (branch && /(^|[^=!<>+\-*/%&|^])=(?!=)/.test(branch[2])) {
      return {
        line: i + 1,
        message: "'=' assigns here, so the test is always true - use '==' to compare",
      }
    }

    // Still inside brackets: the statement finishes on a later line.
    if (openParens > 0) continue

    const last = masked.trimEnd().slice(-1)
    if (!last) continue
    if (last === ';' || last === '{' || last === '}') continue
    if (CONTINUES.has(last)) continue
    // A block whose opening brace sits on the next line.
    if (nextCodeLine(lines, i)?.startsWith('{')) continue

    const next = nextCodeLine(lines, i)
    return {
      line: i + 1,
      message: next?.startsWith('}') ? "expected ';' before '}'" : "expected ';' at the end of the line",
    }
  }

  if (openBraces.length) {
    return { line: openBraces[openBraces.length - 1], message: "'{' is never closed" }
  }
  if (openParens > 0) return { line: lines.length, message: "'(' is never closed" }
  return null
}

export function compileSketch(source: string): CompileResult {
  const problem = lintSketch(source)
  if (problem) return { code: '', error: problem.message, line: problem.line }

  const clean = stripComments(source)

  const fns: FnDef[] = []
  const spans: Array<[number, number]> = []

  FN_RE.lastIndex = 0
  let match: RegExpExecArray | null
  while ((match = FN_RE.exec(clean))) {
    const sigStart = match.index + (match[0].length - match[1].length)
    const name = match[2]
    const parenOpen = clean.indexOf('(', sigStart + match[1].length - 1)
    if (parenOpen === -1) continue
    const parenClose = matchClosing(clean, parenOpen, '(', ')')
    if (parenClose === -1) continue
    let braceOpen = parenClose + 1
    while (braceOpen < clean.length && /\s/.test(clean[braceOpen])) braceOpen++
    if (clean[braceOpen] !== '{') continue
    const braceClose = matchClosing(clean, braceOpen, '{', '}')
    if (braceClose === -1) continue

    const params = clean
      .slice(parenOpen + 1, parenClose)
      .split(',')
      .map(cleanParam)
      .filter((p) => p.length > 0 && p !== 'void')

    fns.push({ name, params, body: clean.slice(braceOpen + 1, braceClose) })
    spans.push([sigStart, braceClose + 1])
    FN_RE.lastIndex = braceClose + 1
  }

  if (!fns.some((f) => f.name === 'setup')) {
    return { code: '', error: 'Sketch needs a setup() function.' }
  }
  if (!fns.some((f) => f.name === 'loop')) {
    return { code: '', error: 'Sketch needs a loop() function.' }
  }

  const fnNames = new Set(fns.map((f) => f.name))

  // Everything outside the function bodies: #includes, #defines, globals.
  let leftover = ''
  let cursor = 0
  for (const [start, end] of spans) {
    leftover += clean.slice(cursor, start) + '\n'
    cursor = end
  }
  leftover += clean.slice(cursor)

  leftover = leftover
    .split('\n')
    .map((line) => {
      const define = /^\s*#\s*define\s+([A-Za-z_]\w*)\s*(.*)$/.exec(line)
      if (define) {
        const value = define[2].trim()
        return `let ${define[1]} = ${value.length ? value : '1'};`
      }
      if (/^\s*#/.test(line)) return ''
      return line
    })
    .join('\n')

  const globals = mapOutsideStrings(leftover, (chunk) => chunk.replace(TYPE_RE, 'let'))

  const translateBody = (body: string): string => {
    let out = mapOutsideStrings(body, (chunk) => chunk.replace(TYPE_RE, 'let'))

    out = mapOutsideStrings(out, (chunk) => {
      let next = chunk
      for (const keyword of AWAIT_CALL) {
        next = next.replace(new RegExp(`\\b${keyword}\\s*\\(`, 'g'), `await ${keyword}(`)
      }
      for (const name of fnNames) {
        next = next.replace(new RegExp(`\\b${name}\\s*\\(`, 'g'), `await ${name}(`)
      }
      return next
    })

    out = insertGuards(out)
    return out
  }

  const fnSource = fns
    .map(
      (fn) =>
        `async function ${fn.name}(${fn.params.join(', ')}) {\n__guard();${translateBody(fn.body)}\n}`,
    )
    .join('\n\n')

  const code = `
"use strict";
const HIGH = 1, LOW = 0, INPUT = 'INPUT', OUTPUT = 'OUTPUT', INPUT_PULLUP = 'INPUT_PULLUP';
const LED_BUILTIN = 13;
// The analog pins are numbered the way the Uno numbers them: A0 is pin 14.
const A0 = 14, A1 = 15, A2 = 16, A3 = 17, A4 = 18, A5 = 19;
const {
  pinMode, digitalWrite, digitalRead, analogWrite, analogRead,
  delay, delayMicroseconds, millis, micros, map, constrain,
  random, randomSeed, Serial, __guard
} = api;

${globals}

${fnSource}

return { setup, loop };
`

  try {
    // Parsing without running: the factory is compiled, then thrown away.
    new Function('api', code)
  } catch (err) {
    return { code, error: `Cannot compile: ${(err as Error).message}` }
  }

  return { code }
}

export type RuntimeHooks = {
  onPins: (pins: PinStates) => void
  onSerial: (text: string) => void
  onNotice: (text: string) => void
  /** Baud rate the sketch asked for in Serial.begin(). */
  onBaud: (baud: number) => void
  /** Voltage on a pin's net, as settled by the circuit solver. */
  readVolts: (name: string) => number
  /** Bytes typed into the serial monitor that the sketch has not read yet. */
  availableSerial: () => number
  /** Next byte from the serial monitor, or -1 when nothing is waiting. */
  readSerial: () => number
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, Math.max(0, ms)))

export class SketchRunner {
  private pins: PinStates = {}
  private pinVersion = 0
  private serialBuffer = ''
  private time = 0
  private steps = 0
  private dirty = false
  private frameHandle: number | null = null
  private stopped = false

  constructor(private hooks: RuntimeHooks) {}

  get cancelled() {
    return this.stopped
  }

  /**
   * The pins as the running sketch has set them. Reads must go through this
   * rather than the rendered state, so a digitalRead on the line after
   * pinMode(INPUT_PULLUP) already sees the pull-up instead of a floating pin.
   */
  get pinStates(): PinStates {
    return this.pins
  }

  /** Bumped on every pin change, so a reader can cache its solved circuit. */
  get pinStateVersion() {
    return this.pinVersion
  }

  stop() {
    this.stopped = true
    if (this.frameHandle !== null) {
      clearTimeout(this.frameHandle)
      this.frameHandle = null
    }
  }

  /**
   * Commits pin changes a few times a frame. A timer rather than
   * requestAnimationFrame: rAF stops entirely while the window is occluded or
   * the tab is in the background, which froze the board at its last painted
   * state even though the sketch was still running.
   */
  private touch() {
    this.dirty = true
    if (this.frameHandle !== null) return
    this.frameHandle = window.setTimeout(() => {
      this.frameHandle = null
      this.flush()
    }, 16)
  }

  private flush() {
    if (this.dirty) {
      this.dirty = false
      this.hooks.onPins({ ...this.pins })
    }
    if (this.serialBuffer) {
      const text = this.serialBuffer
      this.serialBuffer = ''
      this.hooks.onSerial(text)
    }
  }

  private setPin(name: string, patch: Partial<{ mode: PinModeLike; value: number }>) {
    const current = this.pins[name] ?? { mode: 'INPUT', value: 0 }
    this.pins[name] = { ...current, ...patch }
    this.pinVersion += 1
    this.touch()
  }

  private api() {
    const pins = this.pins
    const self = this

    const write = (pin: number | string, raw: number) => {
      const name = pinName(pin)
      if (!name) return
      const value = Math.max(0, Math.min(255, Math.round(Number(raw) || 0)))
      self.setPin(name, { value })
    }

    return {
      pinMode(pin: number | string, mode: string) {
        const name = pinName(pin)
        if (!name) return
        const normalized =
          mode === 'OUTPUT' ? 'OUTPUT' : mode === 'INPUT_PULLUP' ? 'INPUT_PULLUP' : 'INPUT'
        self.setPin(name, { mode: normalized })
      },
      digitalWrite(pin: number | string, value: number) {
        write(pin, value ? 255 : 0)
      },
      analogWrite(pin: number | string, value: number) {
        write(pin, value)
      },
      digitalRead(pin: number | string): number {
        const name = pinName(pin)
        if (!name) return 0
        const state = pins[name]
        // An output reads back what it is driving; an input reads the board.
        if (state?.mode === 'OUTPUT') return state.value > 127 ? 1 : 0
        // The chip needs about 0.6 x VCC to call an input HIGH, not half of it.
        return self.hooks.readVolts(name) > 3 ? 1 : 0
      },
      analogRead(pin: number | string): number {
        const name = pinName(pin)
        if (!name) return 0
        // The real converter compares against its 5 V reference in 1024 steps
        // and saturates at full scale, so 5 V reads 1023 and 2.5 V reads 512.
        const volts = Math.min(5, Math.max(0, self.hooks.readVolts(name)))
        return Math.min(1023, Math.max(0, Math.floor((volts / 5) * 1024)))
      },
      async delay(ms: number) {
        const duration = Math.max(0, Math.min(Number(ms) || 0, 30000))
        self.time += duration
        if (duration === 0) {
          await Promise.resolve()
          return
        }
        const end = performance.now() + duration
        while (performance.now() < end) {
          if (self.stopped) return
          await sleep(Math.min(20, Math.max(1, end - performance.now())))
        }
      },
      async delayMicroseconds(us: number) {
        self.time += Math.max(0, Number(us) || 0) / 1000
        await Promise.resolve()
      },
      millis() {
        return Math.round(self.time)
      },
      micros() {
        return Math.round(self.time * 1000)
      },
      map(value: number, inMin: number, inMax: number, outMin: number, outMax: number) {
        if (inMax === inMin) return outMin
        return Math.round(((value - inMin) * (outMax - outMin)) / (inMax - inMin) + outMin)
      },
      constrain(value: number, low: number, high: number) {
        return Math.min(high, Math.max(low, value))
      },
      random(a?: number, b?: number) {
        if (a === undefined) return Math.random()
        if (b === undefined) return Math.floor(Math.random() * Math.max(1, a))
        return Math.floor(Math.random() * (b - a + 1)) + a
      },
      randomSeed() {
        /* deterministic enough for a simulator */
      },
      Serial: {
        begin(baud?: number) {
          if (baud) self.hooks.onBaud(baud)
          self.hooks.onNotice(
            baud ? `Serial monitor ready at ${baud} baud.` : 'Serial monitor ready.',
          )
        },
        print(value: unknown) {
          self.serialBuffer += String(value)
          self.touch()
        },
        println(value?: unknown) {
          self.serialBuffer += (value === undefined ? '' : String(value)) + '\n'
          self.touch()
        },
        write(value: number) {
          self.serialBuffer += String.fromCharCode(Number(value) || 0)
          self.touch()
        },
        /** Bytes waiting in the monitor's input line. */
        available() {
          return self.hooks.availableSerial()
        },
        /** Next byte as a number, or -1 when the input is empty. */
        read() {
          return self.hooks.readSerial()
        },
        readString() {
          let text = ''
          while (self.hooks.availableSerial() > 0) {
            text += String.fromCharCode(self.hooks.readSerial())
          }
          return text
        },
        /** Reads up to and including `terminator`, which it drops. */
        readStringUntil(terminator?: string) {
          const stop = String(terminator ?? '\n').charCodeAt(0) || 10
          let text = ''
          while (self.hooks.availableSerial() > 0) {
            const code = self.hooks.readSerial()
            if (code === stop) break
            text += String.fromCharCode(code)
          }
          return text
        },
        flush() {
          self.flush()
        },
      },
      __guard() {
        self.steps++
        if (self.steps > 400000) {
          throw new Error('The sketch is stuck in a loop with no delay().')
        }
      },
    }
  }

  async run(code: string) {
    const factory = new Function('api', code)
    const program = factory(this.api())
    if (typeof program.setup !== 'function') throw new Error('Sketch needs a setup() function.')
    if (typeof program.loop !== 'function') throw new Error('Sketch needs a loop() function.')

    this.hooks.onNotice('Sketch started.')
    await program.setup()
    this.flush()

    while (!this.stopped) {
      await program.loop()
      this.steps = 0
      await sleep(1)
    }
    this.flush()
  }
}

type PinModeLike = 'INPUT' | 'OUTPUT' | 'INPUT_PULLUP'

function pinName(pin: number | string): string | null {
  if (typeof pin === 'string') {
    const trimmed = pin.trim()
    if (/^[DA]\d{1,2}$/.test(trimmed)) return trimmed
    return null
  }
  if (!Number.isFinite(pin)) return null
  const n = Math.round(pin)
  if (n >= 0 && n <= 13) return `D${n}`
  if (n >= 14 && n <= 19) return `A${n - 14}`
  return null
}

export const DEFAULT_SKETCH = `// Blink. Pin 13 also lights the "L" LED
// on the board. The red LED on the
// breadboard is wired to the same pin.

int rot = 13;

void setup() {
  pinMode(rot, OUTPUT);
}

void loop() {
  digitalWrite(rot, HIGH);
  delay(600);
  digitalWrite(rot, LOW);
  delay(600);
}
`

/** Code with comments and whitespace gone, for comparing sketches. */
function compact(code: string) {
  return code
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/\/\/[^\n]*/g, ' ')
    .replace(/\s+/g, '')
}

export const SKETCH_KEY = 'breadboard.sketch'

function isStarterSketch(code: string) {
  return compact(code) === compact(DEFAULT_SKETCH)
}

export function savedSketch(): string | null {
  return readSaved(SKETCH_KEY)
}

export function saveSketch(code: string) {
  writeSaved(SKETCH_KEY, code, isStarterSketch(code))
}
