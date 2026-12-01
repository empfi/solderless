import { memo } from 'react'
import { PartGlyph, type GlyphKind } from './PartGlyph'
import { cx } from '../lib/cx'
import { formatOhms } from '../lib/resistor'
import { LED_CHOICES, POT_OHMS, WIRE_COLORS } from '../lib/scene'

type Props = {
  active: GlyphKind | null
  onPick: (kind: GlyphKind) => void
  wireHex: string
  ledHex: string
  ohms: number
}

const NAME: Record<GlyphKind, string> = {
  wire: 'Wire',
  resistor: 'Resistor',
  led: 'LED',
  ldr: 'LDR',
  pot: 'Trimmer',
  button: 'Button',
}

function note(kind: GlyphKind, wireHex: string, ledHex: string, ohms: number): string {
  if (kind === 'wire') return WIRE_COLORS.find((c) => c.hex === wireHex)?.name ?? 'Jumper'
  if (kind === 'led') return LED_CHOICES.find((c) => c.hex === ledHex)?.name ?? 'Red'
  if (kind === 'resistor') return formatOhms(ohms)
  if (kind === 'pot') return formatOhms(POT_OHMS)
  if (kind === 'ldr') return 'Light'
  return 'Tactile'
}

const ORDER: GlyphKind[] = ['wire', 'resistor', 'led', 'ldr', 'pot', 'button']

export const PartLibrary = memo(function PartLibrary({ active, onPick, wireHex, ledHex, ohms }: Props) {
  return (
    <div className="part-library" role="radiogroup" aria-label="Parts to place">
      {ORDER.map((kind) => {
        const tone = kind === 'wire' ? wireHex : kind === 'led' ? ledHex : undefined
        return (
          <button
            key={kind}
            type="button"
            role="radio"
            aria-checked={active === kind}
            className={cx('part-item', active === kind && 'is-active')}
            onClick={() => onPick(kind)}
            title={`${NAME[kind]} - ${note(kind, wireHex, ledHex, ohms)}`}
          >
            <PartGlyph kind={kind} tone={tone} />
            <span className="part-label">{NAME[kind]}</span>
            <span className="part-note">{note(kind, wireHex, ledHex, ohms)}</span>
          </button>
        )
      })}
    </div>
  )
})
