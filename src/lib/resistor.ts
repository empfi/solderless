// Resistor colour bands - the four band EIA code, read the way the stripes
// actually sit on a real part: digit, digit, multiplier, tolerance.

export type Band = { name: string; hex: string }

const DIGITS: Band[] = [
  { name: 'black', hex: '#2b2b29' },
  { name: 'brown', hex: '#7a4a25' },
  { name: 'red', hex: '#c0392b' },
  { name: 'orange', hex: '#dd7a2b' },
  { name: 'yellow', hex: '#e2c02f' },
  { name: 'green', hex: '#3f8a4d' },
  { name: 'blue', hex: '#3b6fbf' },
  { name: 'violet', hex: '#8a5fbf' },
  { name: 'grey', hex: '#9a9a94' },
  { name: 'white', hex: '#f2f0e9' },
]

const MULTIPLIERS: Record<number, Band> = {
  [-2]: { name: 'silver', hex: '#c9c7bf' },
  [-1]: { name: 'gold', hex: '#c8a63c' },
  0: DIGITS[0],
  1: DIGITS[1],
  2: DIGITS[2],
  3: DIGITS[3],
  4: DIGITS[4],
  5: DIGITS[5],
  6: DIGITS[6],
  7: DIGITS[7],
  8: DIGITS[8],
  9: DIGITS[9],
}

const GOLD: Band = { name: 'gold', hex: '#c8a63c' }

export const OHM_CHOICES = [100, 220, 330, 470, 680, 1000, 2200, 4700, 10000, 100000]

/** Returns the four bands, or null when the value has no four-band code. */
export function resistorBands(ohms: number): Band[] | null {
  if (!Number.isFinite(ohms) || ohms < 0.9 || ohms > 99e6) return null

  const exponent = Math.floor(Math.log10(ohms))
  let twoDigits: number
  let multiplier: number

  if (exponent >= 1) {
    multiplier = exponent - 1
    twoDigits = Math.round(ohms / 10 ** multiplier)
    if (twoDigits >= 100) {
      twoDigits = Math.round(twoDigits / 10)
      multiplier += 1
    }
  } else if (exponent === 0) {
    multiplier = -1
    twoDigits = Math.round(ohms * 10)
  } else {
    multiplier = -2
    twoDigits = Math.round(ohms * 100)
  }

  if (twoDigits < 10 || twoDigits > 99) return null
  const mult = MULTIPLIERS[multiplier]
  if (!mult) return null

  return [DIGITS[Math.floor(twoDigits / 10)], DIGITS[twoDigits % 10], mult, GOLD]
}

export function formatOhms(ohms: number): string {
  if (ohms >= 1e6) return `${Number((ohms / 1e6).toFixed(2))} MΩ`
  if (ohms >= 1e3) return `${Number((ohms / 1e3).toFixed(2))} kΩ`
  return `${Number(ohms.toFixed(2))} Ω`
}

export function bandLabel(ohms: number): string {
  const bands = resistorBands(ohms)
  if (!bands) return 'no four-band code'
  return `${bands.map((b) => b.name).join(' · ')}`
}
