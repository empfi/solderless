import { useRef } from 'react'
import { getTerminal } from '../lib/geometry'
import { LED_TINT, type Part } from '../lib/circuit'
import { resistorBands } from '../lib/resistor'
import { previewPath, wirePath } from '../lib/wiring'

type WireProps = {
  part: Extract<Part, { kind: 'wire' }>
  lane: number
  onLoad: (id: string) => void
}

export function Wire({ part, lane, onLoad }: WireProps) {
  const path = wirePath(part.a, part.b, lane)
  const a = getTerminal(part.a)
  const b = getTerminal(part.b)
  if (!path || !a || !b) return null

  return (
    <g
      className="part-wire"
      data-part={part.id}
      onPointerDown={(event) => {
        if (event.button === 0) onLoad(part.id)
      }}
    >
      <path d={path} className="wire-hit" />
      <path d={path} stroke="#2a251c" strokeOpacity={0.13} strokeWidth={5} fill="none" strokeLinecap="round" transform="translate(0,3)" />
      <path d={path} stroke="#2a251c" strokeOpacity={0.16} strokeWidth={4.6} fill="none" strokeLinecap="round" />
      <path d={path} stroke={part.color} strokeWidth={3.6} fill="none" strokeLinecap="round" />
      <path
        d={path}
        stroke="#ffffff"
        strokeOpacity={0.4}
        strokeWidth={1.1}
        fill="none"
        strokeLinecap="round"
        transform="translate(0,-1)"
        pointerEvents="none"
      />
      <circle cx={a.x} cy={a.y} r={2.7} fill={part.color} stroke="#2a251c" strokeOpacity={0.25} strokeWidth={0.8} />
      <circle cx={b.x} cy={b.y} r={2.7} fill={part.color} stroke="#2a251c" strokeOpacity={0.25} strokeWidth={0.8} />
    </g>
  )
}

type ResistorProps = {
  part: Extract<Part, { kind: 'resistor' }>
  onLoad: (id: string) => void
}

export function Resistor({ part, onLoad }: ResistorProps) {
  const a = getTerminal(part.a)
  const b = getTerminal(part.b)
  if (!a || !b) return null

  const dx = b.x - a.x
  const dy = b.y - a.y
  const dist = Math.hypot(dx, dy)
  const angle = (Math.atan2(dy, dx) * 180) / Math.PI
  const midX = (a.x + b.x) / 2
  const midY = (a.y + b.y) / 2
  const bodyLen = Math.min(58, Math.max(22, dist - 16))
  const half = bodyLen / 2
  const bands = resistorBands(part.ohms) ?? []
  const bandPos = [-0.34, -0.18, -0.02, 0.34]
  const bodyId = `res-body-${part.id}`
  const clipId = `res-clip-${part.id}`

  return (
    <g
      className="part-resistor"
      data-part={part.id}
      onPointerDown={(event) => {
        if (event.button === 0) onLoad(part.id)
      }}
    >
      <defs>
        <linearGradient id={bodyId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#c8b18b" />
          <stop offset="16%" stopColor="#f0e2c3" />
          <stop offset="46%" stopColor="#e7d3ac" />
          <stop offset="82%" stopColor="#cbb08a" />
          <stop offset="100%" stopColor="#a78e6a" />
        </linearGradient>
        {/* Bands and highlights are painted onto the capsule, not over it. */}
        <clipPath id={clipId}>
          <rect x={-half} y={-9.5} width={bodyLen} height={19} rx={9} />
        </clipPath>
      </defs>

      <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#8f8f87" strokeWidth={3} strokeLinecap="round" opacity={0.35} />
      <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="lead" />

      <g transform={`translate(${midX},${midY}) rotate(${angle})`}>
        {/* generous invisible hit area so the part is easy to right-click */}
        <rect x={-half - 7} y={-14} width={bodyLen + 14} height={28} fill="transparent" />
        <rect x={-half + 1.5} y={-6} width={bodyLen} height={16} rx={8} fill="#2a2418" opacity={0.1} />
        <rect x={-half} y={-9.5} width={bodyLen} height={19} rx={9} fill={`url(#${bodyId})`} stroke="#b49b74" strokeWidth={0.8} />
        <g clipPath={`url(#${clipId})`}>
          {bands.map((band, i) => (
            <rect
              key={i}
              x={bandPos[i] * bodyLen - 2.3}
              y={-9.5}
              width={4.6}
              height={19}
              fill={band.hex}
              opacity={0.96}
            />
          ))}
          <rect x={-half + 3} y={-7.6} width={bodyLen - 6} height={3.6} rx={1.8} fill="#ffffff" opacity={0.32} />
          <rect x={-half + 3} y={5.4} width={bodyLen - 6} height={2} rx={1} fill="#7d6442" opacity={0.18} />
        </g>
      </g>
    </g>
  )
}

type LdrProps = {
  part: Extract<Part, { kind: 'ldr' }>
  onLoad: (id: string) => void
}

/**
 * A light-dependent resistor: a small ceramic disc with the serpentine track
 * across it. It darkens as the light falls, so the setting is visible on the
 * board and not only in the toolbar.
 */
export function Ldr({ part, onLoad }: LdrProps) {
  const a = getTerminal(part.a)
  const b = getTerminal(part.b)
  if (!a || !b) return null

  const dx = b.x - a.x
  const dy = b.y - a.y
  const angle = (Math.atan2(dy, dx) * 180) / Math.PI
  const midX = (a.x + b.x) / 2
  const midY = (a.y + b.y) / 2
  const R = 12.5
  const bodyId = `ldr-body-${part.id}`
  const shade = 1 - Math.min(1, Math.max(0, part.light))

  return (
    <g
      className="part-ldr"
      data-part={part.id}
      onPointerDown={(event) => {
        if (event.button === 0) onLoad(part.id)
      }}
    >
      <defs>
        <linearGradient id={bodyId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#f6e8ce" />
          <stop offset="55%" stopColor="#e5cfa6" />
          <stop offset="100%" stopColor="#c3ac85" />
        </linearGradient>
      </defs>

      <g>
        <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#2a251c" strokeOpacity={0.25} strokeWidth={4} strokeLinecap="round" />
        <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#d4d4cc" strokeWidth={2.2} strokeLinecap="round" />
      </g>

      <circle cx={midX + 2} cy={midY + 3} r={R} fill="#2a2418" opacity={0.13} />
      <g transform={`translate(${midX},${midY}) rotate(${angle})`}>
        <circle r={R + 3} fill="transparent" />
        <circle r={R} fill={`url(#${bodyId})`} stroke="#b49b74" strokeWidth={1} />
        <circle r={R - 1.5} fill="none" stroke="#ffffff" strokeOpacity={0.42} strokeWidth={0.9} />
        <ellipse cx={-4.4} cy={-5.6} rx={4.2} ry={2.5} fill="#ffffff" opacity={0.5} transform="rotate(-28 -4.4 -5.6)" />
        {/* the cadmium-sulphide track: a serpentine across the face */}
        <path
          d="M -6.6 5 L -6.6 -5 L -2.2 -5 L -2.2 5 L 2.2 5 L 2.2 -5 L 6.6 -5 L 6.6 5"
          fill="none"
          stroke="#6b4a24"
          strokeWidth={1.6}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={0.9}
        />
        {shade > 0.02 && <circle r={R} fill="#33291a" opacity={shade * 0.4} />}
      </g>
    </g>
  )
}

type LedProps = {
  part: Extract<Part, { kind: 'led' }>
  brightness: number
  onLoad: (id: string) => void
}

export function Led({ part, brightness, onLoad }: LedProps) {
  const a = getTerminal(part.a)
  const b = getTerminal(part.b)
  if (!a || !b) return null

  const tint = LED_TINT[part.color]
  const dx = b.x - a.x
  const dy = b.y - a.y
  const midX = (a.x + b.x) / 2
  const midY = (a.y + b.y) / 2
  const R = 17
  const lit = brightness > 0.015
  // 0 = dark, 1 = full colour; most LEDs driven through a resistor saturate.
  const k = Math.min(1, brightness * 2.5)
  const glowId = `led-glow-${part.id}`
  const bodyId = `led-body-${part.id}`
  // The anode is leg a: a small + beside it marks which way the LED faces.
  const length = Math.hypot(dx, dy) || 1
  const ux = dx / length
  const uy = dy / length
  const plusX = midX - ux * (R * 0.55) - uy * (R + 7)
  const plusY = midY - uy * (R * 0.55) + ux * (R + 7)

  return (
    <g
      className="part-led"
      data-part={part.id}
      onPointerDown={(event) => {
        if (event.button === 0) onLoad(part.id)
      }}
    >
      <defs>
        <radialGradient id={glowId}>
          <stop offset="0%" stopColor={tint} stopOpacity={0.9} />
          <stop offset="28%" stopColor={tint} stopOpacity={0.5} />
          <stop offset="62%" stopColor={tint} stopOpacity={0.16} />
          <stop offset="100%" stopColor={tint} stopOpacity={0} />
        </radialGradient>
        <radialGradient id={bodyId} cx="34%" cy="28%" r="78%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity={0.92} />
          <stop offset="22%" stopColor={tint} stopOpacity={0.95} />
          <stop offset="70%" stopColor={tint} stopOpacity={1} />
          <stop offset="100%" stopColor="#000000" stopOpacity={0.35} />
        </radialGradient>
      </defs>

      {/* legs */}
      <g>
        <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#2a251c" strokeOpacity={0.25} strokeWidth={4} strokeLinecap="round" />
        <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#d4d4cc" strokeWidth={2.2} strokeLinecap="round" />
        <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#ffffff" strokeOpacity={0.55} strokeWidth={0.8} strokeLinecap="round" transform="translate(0,-0.7)" />
      </g>

      <circle cx={midX + 3} cy={midY + 5} r={R} fill="#2a2418" opacity={0.13} />
      {lit && <circle cx={midX} cy={midY} r={R + 12 + brightness * 30} fill={`url(#${glowId})`} opacity={brightness} pointerEvents="none" />}
      {lit && <circle cx={midX} cy={midY} r={R + 2} fill={`url(#${glowId})`} opacity={brightness * 0.75} pointerEvents="none" />}

      <g className="led-plus" pointerEvents="none">
        <line x1={plusX - 3} y1={plusY} x2={plusX + 3} y2={plusY} />
        <line x1={plusX} y1={plusY - 3} x2={plusX} y2={plusY + 3} />
      </g>

      {/*
       * The body is drawn unrotated so its single highlight stays in the
       * top-left corner whichever way the part is turned; only the cathode
       * flat follows the legs. An unlit LED is a dark, dull disc and the
       * colour only comes up with current, so on and off cannot be confused.
       */}
      <circle cx={midX} cy={midY} r={R + 5} fill="transparent" />
      <circle cx={midX} cy={midY} r={R} fill={`url(#${bodyId})`} stroke="#22160f" strokeOpacity={0.35} strokeWidth={1.2} />
      {k < 0.999 && <circle cx={midX} cy={midY} r={R - 0.7} fill="#14110d" opacity={0.56 * (1 - k)} />}
      {k > 0.02 && <circle cx={midX} cy={midY} r={R * 0.34} fill="#ffffff" opacity={0.78 * k} />}
    </g>
  )
}

type GhostProps = {
  part: Part
  /** The leg that stays plugged in, or null while a whole part is carried. */
  anchor: string | null
  at: { x: number; y: number }
}

/**
 * The part in your hand: a faint copy of the real thing with the leg you
 * grabbed following the pointer, so every part moves the way a wire does.
 */
export function Ghost({ part, anchor, at }: GhostProps) {
  if (part.kind === 'wire' && anchor) {
    const path = previewPath(anchor, at)
    if (!path) return null
    return (
      <g className="held-part" pointerEvents="none">
        <path d={path} stroke="#2a251c" strokeOpacity={0.18} strokeWidth={5} fill="none" strokeLinecap="round" />
        <path d={path} stroke={part.color} strokeWidth={3.6} fill="none" strokeLinecap="round" />
        <circle cx={at.x} cy={at.y} r={3.4} fill={part.color} stroke="#2a251c" strokeOpacity={0.35} strokeWidth={0.9} />
      </g>
    )
  }

  // A trimmer has three legs, so it is carried whole and dropped onto a hole.
  if (part.kind === 'pot') {
    return (
      <g className="held-part" transform={`translate(${at.x},${at.y})`} pointerEvents="none">
        <line x1={0} y1={0} x2={34} y2={0} stroke="#d4d4cc" strokeWidth={2} strokeLinecap="round" />
        <circle cx={0} cy={0} r={3} fill="#d4d4cc" />
        <circle cx={17} cy={0} r={3} fill="#d4d4cc" />
        <circle cx={34} cy={0} r={3} fill="#d4d4cc" />
        <rect x={-4} y={-14} width={42} height={26} rx={5} fill="#ddceb1" stroke="#a79877" strokeWidth={0.9} opacity={0.92} />
        <circle cx={17} cy={-1} r={8.4} fill="#c9a55a" opacity={0.92} />
      </g>
    )
  }

  const from = anchor ? getTerminal(anchor) : undefined
  if (!from) return null

  const dist = Math.hypot(at.x - from.x, at.y - from.y)
  const angle = (Math.atan2(at.y - from.y, at.x - from.x) * 180) / Math.PI
  const midX = (from.x + at.x) / 2
  const midY = (from.y + at.y) / 2
  const bar =
    part.kind === 'button'
      ? Math.min(30, Math.max(16, dist - 8))
      : Math.min(58, Math.max(22, dist - 16))
  const half = bar / 2

  const body = (() => {
    if (part.kind === 'resistor') {
      const bands = resistorBands(part.ohms) ?? []
      const bandPos = [-0.34, -0.18, -0.02, 0.34]
      return (
        <>
          <rect x={-half} y={-9.5} width={bar} height={19} rx={9} fill="#e7d3ac" stroke="#b49b74" strokeWidth={0.8} opacity={0.92} />
          {bands.map((band, i) => (
            <rect
              key={i}
              x={bandPos[i] * bar - 2.3}
              y={-9}
              width={4.6}
              height={18}
              fill={band.hex}
              opacity={0.92}
            />
          ))}
        </>
      )
    }
    if (part.kind === 'ldr') {
      return <circle r={12.5} fill="#e5cfa6" opacity={0.72} stroke="#b49b74" strokeOpacity={0.6} strokeWidth={1} />
    }
    if (part.kind === 'led') {
      return <circle r={17} fill={LED_TINT[part.color]} opacity={0.62} stroke="#22160f" strokeOpacity={0.3} strokeWidth={1} />
    }
    if (part.kind === 'button') {
      return (
        <>
          <rect x={-half} y={-8} width={bar} height={16} rx={3.2} fill="#3b3933" opacity={0.92} />
          <circle r={5} fill="#8b877c" opacity={0.92} />
        </>
      )
    }
    return null
  })()

  return (
    <g className="held-part" pointerEvents="none">
      <line x1={from.x} y1={from.y} x2={at.x} y2={at.y} stroke="#cfcfc7" strokeWidth={2} strokeLinecap="round" opacity={0.9} />
      <g transform={`translate(${midX},${midY}) rotate(${angle})`}>{body}</g>
      <circle cx={at.x} cy={at.y} r={3.2} fill="#2a251c" opacity={0.3} />
    </g>
  )
}

type PotProps = {
  part: Extract<Part, { kind: 'pot' }>
  onLoad: (id: string) => void
  onTurn: (id: string, position: number) => void
}

/**
 * A 10 kΩ trimmer: three legs in one row with its track and screw on top.
 * Dragging the screw turns it; a plain click loads it into the toolbar.
 */
export function Pot({ part, onLoad, onTurn }: PotProps) {
  const drag = useRef<{ x: number; from: number; moved: boolean } | null>(null)
  const a = getTerminal(part.a)
  const w = getTerminal(part.w)
  const b = getTerminal(part.b)
  if (!a || !w || !b) return null

  const cx = w.x
  const cy = w.y
  const position = Math.min(1, Math.max(0, part.position))
  const angle = -135 + position * 270
  const bodyId = `pot-body-${part.id}`
  const knobId = `pot-knob-${part.id}`

  return (
    <g
      className="part-pot"
      data-part={part.id}
      onPointerDown={(event) => {
        if (event.button !== 0) return
        event.currentTarget.setPointerCapture(event.pointerId)
        drag.current = { x: event.clientX, from: position, moved: false }
      }}
      onPointerMove={(event) => {
        const state = drag.current
        if (!state) return
        const dx = event.clientX - state.x
        if (Math.abs(dx) > 3) state.moved = true
        onTurn(part.id, Math.min(1, Math.max(0, state.from + dx / 150)))
      }}
      onPointerUp={(event) => {
        const state = drag.current
        drag.current = null
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
          event.currentTarget.releasePointerCapture(event.pointerId)
        }
        if (state && !state.moved) onLoad(part.id)
      }}
      onPointerCancel={() => {
        drag.current = null
      }}
    >
      <defs>
        <linearGradient id={bodyId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#efe6d5" />
          <stop offset="55%" stopColor="#ddceb1" />
          <stop offset="100%" stopColor="#b9aa8c" />
        </linearGradient>
        <linearGradient id={knobId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#e8cf92" />
          <stop offset="48%" stopColor="#c9a55a" />
          <stop offset="100%" stopColor="#99722f" />
        </linearGradient>
      </defs>

      {/* legs into the three holes, under the body */}
      <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#2a251c" strokeOpacity={0.2} strokeWidth={3.6} strokeLinecap="round" />
      <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#d4d4cc" strokeWidth={2} strokeLinecap="round" />

      <rect x={cx - 20} y={cy - 11} width={40} height={26} rx={5} fill="#2a2418" opacity={0.12} />
      <rect x={cx - 21} y={cy - 14} width={42} height={26} rx={5} fill={`url(#${bodyId})`} stroke="#a79877" strokeWidth={0.9} />
      <circle cx={cx} cy={cy - 1} r={10.4} fill="#cdbb96" stroke="#a08a63" strokeWidth={0.8} />
      <circle cx={cx} cy={cy - 1} r={8.4} fill={`url(#${knobId})`} />
      <g transform={`translate(${cx},${cy - 1}) rotate(${angle})`} pointerEvents="none">
        <line x1={-5.6} y1={0} x2={5.6} y2={0} stroke="#5c4522" strokeWidth={2} strokeLinecap="round" />
      </g>
      <circle cx={cx - 5.4} cy={cy - 7.6} r={3.4} fill="#ffffff" opacity={0.34} />
      <rect x={cx - 21} y={cy + 8} width={42} height={3} rx={1.5} fill="#7d6442" opacity={0.18} />
    </g>
  )
}

type ButtonProps = {
  part: Extract<Part, { kind: 'button' }>
  onPress: (id: string) => void
}

/**
 * A tact switch bridging any two holes. Its body sits halfway along the legs
 * and turns with them, so it reads the same across the centre channel or
 * anywhere else on the board. Clicking it closes the contact.
 */
export function Button({ part, onPress }: ButtonProps) {
  const a = getTerminal(part.a)
  const b = getTerminal(part.b)
  if (!a || !b) return null

  const pressed = part.pressed
  const dist = Math.hypot(b.x - a.x, b.y - a.y)
  const angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI
  const midX = (a.x + b.x) / 2
  const midY = (a.y + b.y) / 2
  // Never wider than a real tact switch, never narrower than its two tabs.
  const bodyW = Math.min(30, Math.max(16, dist - 8))
  const half = bodyW / 2
  const bodyId = `btn-body-${part.id}`
  const capId = `btn-cap-${part.id}`

  return (
    <g
      className={pressed ? 'part-button is-pressed' : 'part-button'}
      data-part={part.id}
      onPointerDown={(event) => {
        if (event.button !== 0) return
        onPress(part.id)
      }}
    >
      <defs>
        <linearGradient id={bodyId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#4b4942" />
          <stop offset="100%" stopColor="#2b2925" />
        </linearGradient>
        <radialGradient id={capId} cx="34%" cy="26%" r="82%">
          <stop offset="0%" stopColor="#8b877c" />
          <stop offset="62%" stopColor="#5d5a52" />
          <stop offset="100%" stopColor="#3a3832" />
        </radialGradient>
      </defs>

      {/* legs down to the two holes */}
      <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#2a251c" strokeOpacity={0.22} strokeWidth={3.8} strokeLinecap="round" />
      <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#d4d4cc" strokeWidth={2} strokeLinecap="round" />

      <g transform={`translate(${midX},${midY}) rotate(${angle})`}>
        <rect x={-half - 5} y={-10} width={bodyW + 10} height={20} fill="transparent" />
        <rect x={-half} y={-6.5} width={bodyW} height={17} rx={3.5} fill="#2a2418" opacity={0.14} />
        <rect x={-half} y={-8} width={bodyW} height={16} rx={3.2} fill={`url(#${bodyId})`} stroke="#232119" strokeWidth={0.9} />
        <rect x={-half + 2.2} y={-5.8} width={Math.max(4, bodyW - 4.4)} height={11.6} rx={2} fill="#000000" opacity={pressed ? 0.36 : 0.16} />
        {/* Pressed: the cap sinks, darkens, and the body rings in the accent
            colour, so the state reads at a glance on a small part. */}
        {pressed && <rect x={-half} y={-8} width={bodyW} height={16} rx={3.2} fill="#0e979d" opacity={0.3} />}
        <circle
          cx={0}
          cy={pressed ? 1.6 : 0}
          r={pressed ? 4.2 : 5}
          fill={`url(#${capId})`}
          stroke="#211f1a"
          strokeWidth={0.7}
          opacity={pressed ? 0.82 : 1}
        />
        <ellipse cx={-1.6} cy={-2.2 + (pressed ? 1.6 : 0)} rx={2.2} ry={1.4} fill="#ffffff" opacity={pressed ? 0.06 : 0.3} />
        {pressed && (
          <rect
            x={-half - 2.4}
            y={-10.4}
            width={bodyW + 4.8}
            height={20.8}
            rx={5}
            fill="none"
            stroke="#0e979d"
            strokeOpacity={0.9}
            strokeWidth={1.7}
          />
        )}
        <rect x={-half + 1.6} y={-7.4} width={Math.max(3, bodyW - 3.2)} height={1.6} rx={0.8} fill="#ffffff" opacity={0.14} />
      </g>
    </g>
  )
}
