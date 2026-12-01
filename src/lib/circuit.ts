// A tiny DC solver for the breadboard.
//
// Every hole/pin is a terminal. Wires merge terminals into nets, resistors and
// LEDs become branches between nets, and the Arduino pins hold their nets at a
// voltage. The solver relaxes node voltages until they settle, which is enough
// to light LEDs, dim them through a resistor, and notice shorts.

import { TERMINALS, getTerminal } from './geometry'
import { OHM_CHOICES, formatOhms } from './resistor'

export type LedColor = 'red' | 'green' | 'blue' | 'yellow'

export type Part =
  | { id: string; kind: 'wire'; a: string; b: string; color: string }
  | { id: string; kind: 'resistor'; a: string; b: string; ohms: number }
  /** Light-dependent resistor: resistance follows the light on it (0–1). */
  | { id: string; kind: 'ldr'; a: string; b: string; light: number }
  | { id: string; kind: 'led'; a: string; b: string; color: LedColor }
  /** Trimmer: a resistor track from a to b with a wiper at `position` (0–1). */
  | { id: string; kind: 'pot'; a: string; w: string; b: string; ohms: number; position: number }
  /** Tact switch across the centre channel: closes the contact while pressed. */
  | { id: string; kind: 'button'; a: string; b: string; pressed: boolean }

export function partTerminals(part: Part): string[] {
  return part.kind === 'pot' ? [part.a, part.w, part.b] : [part.a, part.b]
}

export type PinMode = 'INPUT' | 'OUTPUT' | 'INPUT_PULLUP'
export type PinState = { mode: PinMode; value: number }
export type PinStates = Record<string, PinState>

export const LED_FORWARD_VOLTAGE: Record<LedColor, number> = {
  red: 1.8,
  green: 2.1,
  blue: 3.0,
  yellow: 2.0,
}

export const LED_TINT: Record<LedColor, string> = {
  red: '#e0503f',
  green: '#4fae5f',
  blue: '#4a76e0',
  yellow: '#e9c23f',
}

const DIODE_DYNAMIC_R = 15

/**
 * A pin's output driver is not a perfect source: it has roughly 40 Ω behind it,
 * so it sags under load. That is what makes two fighting outputs settle in the
 * middle instead of reading as a short, and what the short-circuit check uses.
 */
const PIN_DRIVE_OHMS = 40
/** More than this and the chip is being asked for what a pin cannot give. */
const PIN_MAX_AMPS = 0.06

/** The chip's internal pull-up is a weak resistor, not a hard 5 V source. */
const PULLUP_OHMS = 30000
const PULLUP_NODE = '__pullup'

/** A trimmer's two halves never get closer to zero than this. */
const POT_MIN_OHMS = 0.6

/** An LDR falls from about 1 MΩ in the dark to about 1 kΩ in full light. */
export const LDR_DARK_OHMS = 1_000_000
export const LDR_LIGHT_OHMS = 1_000

export function ldrOhms(light: number): number {
  const level = Math.min(1, Math.max(0, light))
  return LDR_DARK_OHMS * (LDR_LIGHT_OHMS / LDR_DARK_OHMS) ** level
}

export type SimResult = {
  ledCurrent: Record<string, number>
  ledBrightness: Record<string, number>
  /** Settled voltage on each Arduino pin, keyed by pin name (D2, A0…). */
  pinVolts: Record<string, number>
  warnings: string[]
}

class UnionFind {
  private parent = new Map<string, string>()

  find(id: string): string {
    let parent = this.parent.get(id)
    if (parent === undefined) {
      this.parent.set(id, id)
      return id
    }
    if (parent === id) return id
    const root = this.find(parent)
    this.parent.set(id, root)
    return root
  }

  union(a: string, b: string) {
    const ra = this.find(a)
    const rb = this.find(b)
    if (ra !== rb) this.parent.set(ra, rb)
  }
}

type Element = {
  a: string
  b: string
  /** Conductance while it conducts, in siemens. */
  g: number
  /** Forward drop while it conducts, in volts. */
  vf: number
  part?: Part
  /** Only on LEDs: the solver decides whether the diode conducts. */
  diode?: { forward: number; on: boolean }
}

/** A blocking diode still leaks a little; a floating net needs an anchor. */
const DIODE_OFF_G = 1e-10
const FLOAT_TIE_G = 1e-12

/** LED states from the previous solve, so a blinking board settles in one pass. */
const lastDiodeState = new Map<string, boolean>()

/** Gaussian elimination with partial pivoting. The matrices here are tiny. */
function solveLinear(A: number[][], rhs: number[]): number[] {
  const n = rhs.length
  for (let col = 0; col < n; col++) {
    let pivot = col
    for (let row = col + 1; row < n; row++) {
      if (Math.abs(A[row][col]) > Math.abs(A[pivot][col])) pivot = row
    }
    if (pivot !== col) {
      const heldRow = A[pivot]
      A[pivot] = A[col]
      A[col] = heldRow
      const heldValue = rhs[pivot]
      rhs[pivot] = rhs[col]
      rhs[col] = heldValue
    }
    const diagonal = A[col][col]
    if (Math.abs(diagonal) < 1e-18) continue
    for (let row = col + 1; row < n; row++) {
      const factor = A[row][col] / diagonal
      if (factor === 0) continue
      for (let k = col; k < n; k++) A[row][k] -= factor * A[col][k]
      rhs[row] -= factor * rhs[col]
    }
  }

  const x = new Array<number>(n).fill(0)
  for (let row = n - 1; row >= 0; row--) {
    let sum = rhs[row]
    for (let k = row + 1; k < n; k++) sum -= A[row][k] * x[k]
    const diagonal = A[row][row]
    x[row] = Math.abs(diagonal) < 1e-18 ? 0 : sum / diagonal
  }
  return x
}

function fixedVoltageFor(terminalId: string): number | null {
  if (terminalId.startsWith('ard:')) {
    const name = terminalId.slice(4)
    if (name.startsWith('GND')) return 0
    if (name === '5V') return 5
    if (name === '3V3') return 3.3
    // Every pin drives or floats through its own resistance: an OUTPUT through
    // the 40 Ω driver, an INPUT_PULLUP through its pull-up. Both are added below
    // as branches, so a pin that is dragged to GND reads LOW instead of a short.
    return null
  }
  return null
}

export function pinTerminalId(pin: number | string): string | null {
  if (typeof pin === 'string') {
    const trimmed = pin.trim()
    if (/^[DA]\d{1,2}$/.test(trimmed)) return `ard:${trimmed}`
    return null
  }
  if (!Number.isFinite(pin)) return null
  if (pin >= 0 && pin <= 13) return `ard:D${pin}`
  if (pin >= 14 && pin <= 19) return `ard:A${pin - 14}`
  return null
}

export function pinNameFromNumber(pin: number | string): string | null {
  const id = pinTerminalId(pin)
  return id ? id.slice(4) : null
}

export function solveCircuit(parts: Part[], pinStates: PinStates): SimResult {
  const uf = new UnionFind()

  // Connections that exist inside the hardware (breadboard rows and rails).
  const byNet = new Map<string, string[]>()
  for (const t of TERMINALS) {
    if (!t.net) continue
    const list = byNet.get(t.net)
    if (list) list.push(t.id)
    else byNet.set(t.net, [t.id])
  }
  for (const ids of byNet.values()) {
    for (let i = 1; i < ids.length; i++) uf.union(ids[0], ids[i])
  }

  for (const part of parts) {
    if (part.kind === 'wire') uf.union(part.a, part.b)
    if (part.kind === 'button' && part.pressed) uf.union(part.a, part.b)
  }

  const fixed = new Map<string, number>()
  const warnings: string[] = []
  const shorted = new Set<string>()

  for (const terminalId of [...TERMINALS.map((t) => t.id), ...parts.flatMap(partTerminals)]) {
    const net = uf.find(terminalId)
    const v = fixedVoltageFor(terminalId)
    if (v === null) continue
    const existing = fixed.get(net)
    if (existing === undefined) {
      fixed.set(net, v)
    } else if (Math.abs(existing - v) > 0.5 && !shorted.has(net)) {
      // Only the rails can be shorted to each other now: the pins sit behind
      // their own resistance, so their shorts are current problems instead.
      shorted.add(net)
      warnings.push(`Short circuit - ${terminalId.slice(4)} is tied straight to another supply.`)
    } else if (v > existing) {
      fixed.set(net, v)
    }
  }

  // ---- the network -------------------------------------------------------
  // Every two-terminal part becomes an element between two nets: a resistor is
  // a conductance, a trimmer is two of them, and an LED is a diode the solver
  // switches on and off until the guess and the voltages agree.
  const elements: Element[] = []

  for (const part of parts) {
    if (part.kind === 'resistor' || part.kind === 'ldr') {
      const ohms = part.kind === 'ldr' ? ldrOhms(part.light) : part.ohms
      elements.push({
        a: uf.find(part.a),
        b: uf.find(part.b),
        g: 1 / Math.max(ohms, 0.05),
        vf: 0,
        part,
      })
    } else if (part.kind === 'led') {
      elements.push({
        a: uf.find(part.a),
        b: uf.find(part.b),
        g: 0,
        vf: 0,
        part,
        diode: {
          forward: LED_FORWARD_VOLTAGE[part.color],
          on: lastDiodeState.get(part.id) ?? false,
        },
      })
    } else if (part.kind === 'pot') {
      // The wiper cuts the track in two, and both halves add up to the full
      // value however far it is turned.
      const track = Math.max(part.ohms, POT_MIN_OHMS * 2)
      const position = Math.min(1, Math.max(0, part.position))
      const low = uf.find(part.a)
      const mid = uf.find(part.w)
      const high = uf.find(part.b)
      if (low !== mid) {
        elements.push({ a: low, b: mid, g: 1 / Math.max(track * position, POT_MIN_OHMS), vf: 0 })
      }
      if (mid !== high) {
        elements.push({ a: mid, b: high, g: 1 / Math.max(track * (1 - position), POT_MIN_OHMS), vf: 0 })
      }
    }
  }

  for (const [name, state] of Object.entries(pinStates)) {
    if (state.mode !== 'INPUT_PULLUP') continue
    // The chip's internal pull-up is a resistor to its own 5 V rail.
    fixed.set(PULLUP_NODE, 5)
    elements.push({ a: uf.find(`ard:${name}`), b: PULLUP_NODE, g: 1 / PULLUP_OHMS, vf: 0 })
  }

  // Every output pin is a source behind its own resistance. The driver node is
  // what the sketch set; the pin itself is whatever the wiring drags it to.
  const outputPins: { name: string; net: string; source: string; sourceVolts: number }[] = []
  for (const [name, state] of Object.entries(pinStates)) {
    if (state.mode !== 'OUTPUT') continue
    const source = `__out:${name}`
    const sourceVolts = (state.value / 255) * 5
    const net = uf.find(`ard:${name}`)
    fixed.set(source, sourceVolts)
    elements.push({ a: net, b: source, g: 1 / PIN_DRIVE_OHMS, vf: 0 })
    outputPins.push({ name, net, source, sourceVolts })
  }

  const unknowns: string[] = []
  const index = new Map<string, number>()
  for (const e of elements) {
    for (const net of [e.a, e.b]) {
      if (index.has(net) || fixed.has(net)) continue
      index.set(net, unknowns.length)
      unknowns.push(net)
    }
  }

  /**
   * Nodal analysis: one Kirchhoff current row per unknown net, with the supply
   * pins and ground held at their voltages. Every floating net is tied to
   * ground through a huge resistance, so the matrix always has one answer.
   */
  const solveNets = (): Map<string, number> => {
    const n = unknowns.length
    const A: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0))
    const rhs = new Array<number>(n).fill(0)

    for (const e of elements) {
      const conducting = e.diode ? e.diode.on : true
      const g = e.diode ? (conducting ? 1 / DIODE_DYNAMIC_R : DIODE_OFF_G) : e.g
      const vf = e.diode ? (conducting ? e.diode.forward : 0) : e.vf
      const ia = index.get(e.a)
      const ib = index.get(e.b)
      if (ia === undefined && ib === undefined) continue
      if (ia !== undefined && ib !== undefined) {
        A[ia][ia] += g
        A[ib][ib] += g
        A[ia][ib] -= g
        A[ib][ia] -= g
        rhs[ia] += g * vf
        rhs[ib] -= g * vf
      } else if (ia !== undefined) {
        A[ia][ia] += g
        rhs[ia] += g * ((fixed.get(e.b) ?? 0) + vf)
      } else if (ib !== undefined) {
        A[ib][ib] += g
        rhs[ib] += g * ((fixed.get(e.a) ?? 0) - vf)
      }
    }

    for (let i = 0; i < n; i++) A[i][i] += FLOAT_TIE_G

    const x = solveLinear(A, rhs)
    const answer = new Map<string, number>(fixed)
    unknowns.forEach((net, i) => answer.set(net, x[i] ?? 0))
    return answer
  }

  let volts = solveNets()
  const ledElements = elements.filter((e) => e.diode)
  for (let iter = 0; iter < 40; iter++) {
    let changed = false
    for (const e of ledElements) {
      const diode = e.diode!
      const vd = (volts.get(e.a) ?? 0) - (volts.get(e.b) ?? 0)
      // A diode that is already conducting keeps going a little below its
      // forward drop, which stops the two states from flickering.
      const on = diode.on ? vd > diode.forward - 0.05 : vd > diode.forward + 0.05
      if (on !== diode.on) {
        diode.on = on
        changed = true
      }
    }
    if (!changed) break
    volts = solveNets()
  }
  for (const e of ledElements) {
    lastDiodeState.set((e.part as Extract<Part, { kind: 'led' }>).id, e.diode!.on)
  }

  // A pin pulling its maximum through a path with no resistance is a short.
  // An LED with nothing in series gets that same current, but it has its own
  // warning that explains what to add, so it is left to that one.
  for (const pin of outputPins) {
    const netVolts = volts.get(pin.net) ?? 0
    const amps = Math.abs(pin.sourceVolts - netVolts) / PIN_DRIVE_OHMS
    if (amps <= PIN_MAX_AMPS) continue
    if (ledElements.some((e) => e.diode?.on && (e.a === pin.net || e.b === pin.net))) continue
    warnings.push(
      netVolts < 0.5
        ? `Short circuit - ${pin.name} is wired straight to GND.`
        : `Short circuit - ${pin.name} is pushing about ${Math.round(amps * 1000)} mA into a path with almost no resistance.`,
    )
  }

  const ledCurrent: Record<string, number> = {}
  const ledBrightness: Record<string, number> = {};
  for (const e of ledElements) {
    const part = e.part as Extract<Part, { kind: 'led' }>
    const vd = (volts.get(e.a) ?? 0) - (volts.get(e.b) ?? 0)
    const current = Math.max(0, (vd - LED_FORWARD_VOLTAGE[part.color]) / DIODE_DYNAMIC_R)
    ledCurrent[part.id] = current
    ledBrightness[part.id] = Math.min(1, Math.sqrt(current / 0.02))
  }

  // Every pin can be read back: an output pin its own drive, an input pin
  // whatever the circuit around it settles to.
  const pinVolts: Record<string, number> = {}
  for (const terminal of TERMINALS) {
    if (!terminal.id.startsWith('ard:')) continue
    const name = terminal.id.slice(4)
    if (name in pinVolts) continue
    pinVolts[name] = volts.get(uf.find(terminal.id)) ?? 0
  }

  // ---- diagnostics -------------------------------------------------------
  // A part that is wired up but does nothing is the usual reason a sketch
  // "just does not work", so every branch is checked for the few things that
  // stop current: no return path, reversed polarity, nothing limiting the
  // current, or a switch that joins the supply to ground.

  const netTouched = new Set<string>()
  for (const part of parts) {
    for (const terminal of partTerminals(part)) netTouched.add(uf.find(terminal))
  }

  /** True when `net` can reach something the board holds at a voltage. */
  const reachesSource = (net: string, skip: Element) => {
    const seen = new Set<string>([net])
    const queue = [net]
    while (queue.length) {
      const at = queue.pop() as string
      if (fixed.has(at)) return true
      for (const e of elements) {
        if (e === skip) continue
        if (e.a !== at && e.b !== at) continue
        const other = e.a === at ? e.b : e.a
        if (seen.has(other)) continue
        seen.add(other)
        queue.push(other)
      }
    }
    return false
  }

  const driven = Object.values(pinStates).some((state) => state.mode === 'OUTPUT')

  const netsWithResistor = new Set<string>()
  for (const part of parts) {
    if (part.kind === 'resistor' || part.kind === 'ldr') {
      netsWithResistor.add(uf.find(part.a))
      netsWithResistor.add(uf.find(part.b))
    } else if (part.kind === 'pot') {
      netsWithResistor.add(uf.find(part.a))
      netsWithResistor.add(uf.find(part.w))
      netsWithResistor.add(uf.find(part.b))
    }
  }

  // How many terminals and pins reach each node, so a switch leg that lands on
  // an empty node can be named. A leg to nowhere cannot change any reading.
  const nodeTouches = new Map<string, number>()
  const touch = (net: string) => nodeTouches.set(net, (nodeTouches.get(net) ?? 0) + 1)
  for (const other of parts) for (const id of partTerminals(other)) touch(uf.find(id))
  for (const name of Object.keys(pinStates)) touch(uf.find(`ard:${name}`))

  for (const part of parts) {
    if (part.kind !== 'button') continue
    // A pressed switch is a wire at the moment, so its legs share a net by
    // definition: the wiring is judged when the contact is open again.
    if (part.pressed) continue
    const na = uf.find(part.a)
    const nb = uf.find(part.b)
    if (na === nb) {
      warnings.push('That button bridges one node, so pressing it does nothing - move a leg to another row.')
      continue
    }
    // The switch can only do something when both of its legs reach the rest of
    // the circuit: one leg on an empty node leaves the other side floating.
    for (const [net, raw] of [
      [na, part.a],
      [nb, part.b],
    ] as const) {
      const own = (na === net ? 1 : 0) + (nb === net ? 1 : 0)
      const others = (nodeTouches.get(net) ?? 0) - own
      if (others > 0) continue
      warnings.push(
        `The button's leg in ${terminalName(raw)} touches nothing else, so pressing it cannot change the pin - wire that side to GND.`,
      )
    }
    const va = fixed.get(na)
    const vb = fixed.get(nb)
    if (va !== undefined && vb !== undefined && Math.abs(va - vb) > 2.5 && Math.min(va, vb) < 0.5) {
      warnings.push(
        'That button joins the supply straight to GND: pressing it is a short. Put a resistor in series, or read it with INPUT_PULLUP.',
      )
      continue
    }
    // Grounding a pin only means something when the pin has a pull-up.
    for (const [leg, other] of [
      [na, nb],
      [nb, na],
    ] as const) {
      if (fixed.get(other) !== 0) continue
      if (netsWithResistor.has(leg)) continue
      for (const [name, state] of Object.entries(pinStates)) {
        if (uf.find(`ard:${name}`) !== leg) continue
        if (state.mode === 'INPUT_PULLUP') continue
        warnings.push(
          `${name} has no pull-up, so this button only grounds a floating pin and reads randomly - use INPUT_PULLUP, or add a 10 kΩ pull-up to 5 V.`,
        )
      }
    }
  }

  for (const element of ledElements) {
    const part = element.part as Extract<Part, { kind: 'led' }>
    const name = `${part.color[0].toUpperCase()}${part.color.slice(1)} LED`
    const current = ledCurrent[part.id] ?? 0
    const vf = LED_FORWARD_VOLTAGE[part.color]
    const vd = (volts.get(element.a) ?? 0) - (volts.get(element.b) ?? 0)

    if (element.a === element.b) {
      warnings.push(`The ${name} has both legs on the same node, so it is shorted out - move one leg to another row.`)
      continue
    }
    if (current > 0.025) {
      // The driver's own drop hides part of the supply while the LED is pulling
      // this much, so put it back before choosing a resistor for 15 mA.
      const supply = vd + current * PIN_DRIVE_OHMS
      const need = Math.max(0, (supply - vf) / 0.015 - DIODE_DYNAMIC_R - PIN_DRIVE_OHMS)
      const series = OHM_CHOICES.find((value) => value >= need) ?? OHM_CHOICES[OHM_CHOICES.length - 1]
      warnings.push(
        `The ${name} draws ${Math.round(current * 1000)} mA with nothing to limit it - a ${formatOhms(series)} resistor in series brings it to about 15 mA.`,
      )
      continue
    }
    if (current > 0.0005) continue

    const anodeReaches = reachesSource(element.a, element)
    const cathodeReaches = reachesSource(element.b, element)

    if (vd < -0.4) {
      warnings.push(`The ${name} is backwards: its anode (the long leg, +) is on the low side. Turn it around.`)
    } else if (anodeReaches && !cathodeReaches) {
      warnings.push(
        `The ${name} never gets back to GND, so no current can flow - its cathode (−) leg is in ${terminalName(part.b)}, which nothing connects to ground.`,
      )
    } else if (cathodeReaches && !anodeReaches && driven) {
      warnings.push(
        `The ${name} is wired to nothing that drives it - its anode (+) leg is in ${terminalName(part.a)}, and no pin or supply reaches it.`,
      )
    } else if (anodeReaches && cathodeReaches && vd > 0.4 && vd < vf - 0.1) {
      warnings.push(
        `Only ${vd.toFixed(1)} V reaches the ${name}, but it needs about ${vf} V plus its resistor. Check what is in series with it.`,
      )
    }
  }

  for (const [name, state] of Object.entries(pinStates)) {
    if (state.mode !== 'OUTPUT') continue
    if (netTouched.has(uf.find(`ard:${name}`))) continue
    warnings.push(`${name} is set as OUTPUT but nothing is wired to it yet.`)
  }

  return { ledCurrent, ledBrightness, pinVolts, warnings: [...new Set(warnings)] }
}

function terminalName(id: string): string {
  if (id.startsWith('ard:')) return `the ${id.slice(4)} pin`
  const rail = /^bb:rail:(tp|tm|bp|bm):/.exec(id)
  if (rail) {
    const side = rail[1]
    const where = side === 'tp' || side === 'tm' ? 'top' : 'bottom'
    const sign = side === 'tp' || side === 'bp' ? '+ ' : '− '
    return `the ${where} ${sign}rail`
  }
  const hole = /^bb:(\d+):([a-j])$/.exec(id)
  if (hole) return `hole ${hole[1]}${hole[2]}`
  return id
}

export function netOhmsForDisplay(part: Part): string {
  if (part.kind === 'resistor') {
    return part.ohms >= 1000 ? `${part.ohms / 1000} kΩ` : `${part.ohms} Ω`
  }
  return ''
}

export function wireColorName(id: string): string {
  switch (id) {
    case '#c7473a':
      return 'red'
    case '#2f2f2c':
      return 'black'
    case '#3f7f4f':
      return 'green'
    case '#3d6ea8':
      return 'blue'
    case '#d8a13c':
      return 'amber'
    case '#efeee9':
      return 'white'
    default:
      return 'wire'
  }
}

export function isLed(part: Part): part is Extract<Part, { kind: 'led' }> {
  return part.kind === 'led'
}

export function partLabel(part: Part): string {
  if (part.kind === 'wire') return 'Wire'
  if (part.kind === 'resistor') return netOhmsForDisplay(part)
  if (part.kind === 'pot') return `${netOhmsForDisplay(part)} trimmer`
  if (part.kind === 'ldr') return `LDR ${formatOhms(ldrOhms(part.light))}`
  if (part.kind === 'button') return 'Button'
  const a = getTerminal(part.a)
  const b = getTerminal(part.b)
  return `${part.color} LED${a && b ? '' : ''}`
}
