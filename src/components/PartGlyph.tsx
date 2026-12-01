import { memo } from 'react'

export type GlyphKind = 'wire' | 'resistor' | 'led' | 'ldr' | 'pot' | 'button'

type Props = {
  kind: GlyphKind
  /** The part's own colour, where it has one: a wire's jacket, an LED's dome. */
  tone?: string
}

const LEAD = '#a9a08c'
const LEAD_WIDTH = 2.4

/**
 * A part as you would recognise it on the bench, drawn at 48×48 with plain
 * shapes: no filters, no gradients, nothing that costs a paint per card.
 */
export const PartGlyph = memo(function PartGlyph({ kind, tone }: Props) {
  return (
    <svg className="part-glyph" viewBox="0 0 48 48" aria-hidden focusable="false">
      {kind === 'wire' && (
        <>
          {/* A darker line under the jacket keeps a white wire visible. */}
          <path
            d="M9 33c0-9.5 7-16 15-16s15 6.5 15 16"
            fill="none"
            stroke="rgba(40,34,24,0.18)"
            strokeWidth="6"
            strokeLinecap="round"
          />
          <path
            d="M9 33c0-9.5 7-16 15-16s15 6.5 15 16"
            fill="none"
            stroke={tone ?? '#d8a13c'}
            strokeWidth="4.2"
            strokeLinecap="round"
          />
          <path d="M9 33.5v6M39 33.5v6" stroke={LEAD} strokeWidth={LEAD_WIDTH} strokeLinecap="round" />
        </>
      )}

      {kind === 'resistor' && (
        <>
          <path d="M4 24h8M36 24h8" stroke={LEAD} strokeWidth={LEAD_WIDTH} strokeLinecap="round" />
          <rect x="12" y="15.5" width="24" height="17" rx="4.5" fill="#e6d8b7" stroke="#c3b189" />
          <rect x="17" y="17.5" width="2.6" height="13" fill="#8a5a2b" />
          <rect x="22.7" y="17.5" width="2.6" height="13" fill="#c7473a" />
          <rect x="28.4" y="17.5" width="2.6" height="13" fill="#c99a3a" />
        </>
      )}

      {kind === 'led' && (
        <>
          <path d="M18 35v8M30 35v8" stroke={LEAD} strokeWidth={LEAD_WIDTH} strokeLinecap="round" />
          <path
            d="M13.5 25.5a10.5 10.5 0 0 1 21 0v3a2 2 0 0 1-2 2h-17a2 2 0 0 1-2-2z"
            fill={tone ?? '#e0503f'}
            stroke="#2a1d14"
            strokeOpacity="0.32"
          />
          <ellipse cx="20.5" cy="21" rx="3.2" ry="2" fill="#fff" opacity="0.42" transform="rotate(-22 20.5 21)" />
        </>
      )}

      {kind === 'ldr' && (
        <>
          <circle cx="24" cy="22" r="12" fill="#f4ebd7" stroke="#c9b997" strokeWidth="1.4" />
          <path
            d="M15.5 27.5l5.4-9.5 6.2 9.5 5.4-9.5"
            fill="none"
            stroke="#8a7550"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path d="M18 34v9M30 34v9" stroke={LEAD} strokeWidth={LEAD_WIDTH} strokeLinecap="round" />
        </>
      )}

      {kind === 'pot' && (
        <>
          <path d="M16 34v9M32 34v9" stroke={LEAD} strokeWidth={LEAD_WIDTH} strokeLinecap="round" />
          <rect x="11" y="15.5" width="26" height="19" rx="3.5" fill="#2f6f8f" stroke="#21536c" />
          <circle cx="24" cy="25" r="6.6" fill="#dcd6c6" stroke="#8d8676" strokeWidth="1.2" />
          <path d="M20.6 25h6.8" stroke="#8d8676" strokeWidth="1.7" strokeLinecap="round" transform="rotate(-35 24 25)" />
        </>
      )}

      {kind === 'button' && (
        <>
          <path d="M17 38v5M31 38v5" stroke={LEAD} strokeWidth={LEAD_WIDTH} strokeLinecap="round" />
          <rect x="11" y="14" width="26" height="24" rx="4" fill="#3a3a35" stroke="#26261f" />
          <circle cx="24" cy="24" r="7.6" fill="#57574f" stroke="#22221d" />
          <circle cx="21.4" cy="21.4" r="2.2" fill="#fff" opacity="0.16" />
        </>
      )}
    </svg>
  )
})
