// Physical layout of the Arduino Uno R3 and a 30-column breadboard.
// One scene unit is roughly one sixth of a millimetre (6 px per mm),
// so components keep believable proportions next to each other.

export type TerminalKind = 'pin' | 'hole'

export type Terminal = {
  id: string
  x: number
  y: number
  label: string
  kind: TerminalKind
  net?: string
}

export const ARDUINO = { x: 124, y: 24, w: 412, h: 320 }
export const BREADBOARD = { x: 50, y: 400, w: 560, h: 306 }
export const SCENE = { w: 660, h: 724 }

const TOP_PIN_Y = ARDUINO.y + 22
const BOTTOM_PIN_Y = ARDUINO.y + 300

const topNames = [
  'D0', 'D1', 'D2', 'D3', 'D4', 'D5', 'D6', 'D7',
  'D8', 'D9', 'D10', 'D11', 'D12', 'D13',
  'GND1', 'AREF', 'SDA', 'SCL',
]

const powerNames = ['VIN', 'GND2', 'GND3', '5V', '3V3', 'RESET', 'IOREF']
const analogNames = ['A0', 'A1', 'A2', 'A3', 'A4', 'A5']

function pin(id: string, x: number, y: number, label: string): Terminal {
  return { id: `ard:${id}`, x, y, label: `Arduino ${label}`, kind: 'pin' }
}

const plainName = (name: string) => (name.startsWith('GND') ? 'GND' : name)

export const ARDUINO_PINS: Terminal[] = [
  ...topNames.map((name, i) =>
    pin(name, ARDUINO.x + 105 + i * 15, TOP_PIN_Y, plainName(name)),
  ),
  ...powerNames.map((name, i) =>
    pin(name, ARDUINO.x + 110 + i * 15, BOTTOM_PIN_Y, plainName(name)),
  ),
  ...analogNames.map((name, i) =>
    pin(name, ARDUINO.x + 250 + i * 15, BOTTOM_PIN_Y, name),
  ),
]

export const BREADBOARD_COLS = 30
export const COL_PITCH = 17
export const ROWS_TOP = ['a', 'b', 'c', 'd', 'e'] as const
export const ROWS_BOTTOM = ['f', 'g', 'h', 'i', 'j'] as const
export const ROWS = [...ROWS_TOP, ...ROWS_BOTTOM] as const
export type Row = (typeof ROWS)[number]

export const BB_ROW_Y: Record<string, number> = {
  a: BREADBOARD.y + 76,
  b: BREADBOARD.y + 93,
  c: BREADBOARD.y + 110,
  d: BREADBOARD.y + 127,
  e: BREADBOARD.y + 144,
  f: BREADBOARD.y + 172,
  g: BREADBOARD.y + 189,
  h: BREADBOARD.y + 206,
  i: BREADBOARD.y + 223,
  j: BREADBOARD.y + 240,
}

export const BB_RAIL_Y = {
  tp: BREADBOARD.y + 22,
  tm: BREADBOARD.y + 40,
  bm: BREADBOARD.y + 268,
  bp: BREADBOARD.y + 286,
}

// The centre channel sits in the gap between rows e and f, not on row e.
export const BB_TRENCH = { y: BREADBOARD.y + 151, h: 14 }

export function colX(col: number) {
  return BREADBOARD.x + 34 + (col - 1) * COL_PITCH
}

export type RailId = 'tp' | 'tm' | 'bp' | 'bm'

export const BREADBOARD_HOLES: Terminal[] = (() => {
  const list: Terminal[] = []
  for (let col = 1; col <= BREADBOARD_COLS; col++) {
    for (const row of ROWS) {
      const top = (ROWS_TOP as readonly string[]).includes(row)
      list.push({
        id: `bb:${col}:${row}`,
        x: colX(col),
        y: BB_ROW_Y[row],
        label: `Breadboard ${col}${row}`,
        kind: 'hole',
        net: top ? `colA:${col}` : `colB:${col}`,
      })
    }
    for (const rail of ['tp', 'tm', 'bp', 'bm'] as RailId[]) {
      list.push({
        id: `bb:rail:${rail}:${col}`,
        x: colX(col),
        y: BB_RAIL_Y[rail],
        label: rail.startsWith('t') ? 'Breadboard top rail' : 'Breadboard bottom rail',
        kind: 'hole',
        net: `rail:${rail}`,
      })
    }
  }
  return list
})()

export const TERMINALS: Terminal[] = [...ARDUINO_PINS, ...BREADBOARD_HOLES]

export const TERMINAL_MAP = new Map<string, Terminal>(TERMINALS.map((t) => [t.id, t]))

export function getTerminal(id: string): Terminal | undefined {
  return TERMINAL_MAP.get(id)
}

/** Power rails are red on the + side and blue on the - side. */
export function railTone(rail: RailId): 'red' | 'blue' {
  return rail === 'tp' || rail === 'bp' ? 'red' : 'blue'
}
