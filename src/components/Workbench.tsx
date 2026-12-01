import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { ArrowLeftRight, Minus, Plus, Undo2 } from 'lucide-react'
import { ArduinoBoard } from './ArduinoBoard'
import { Breadboard } from './Breadboard'
import { Button, Ghost, Ldr, Led, Pot, Resistor, Wire } from './Parts'
import { PartLibrary } from './PartLibrary'
import { IconButton } from './ui/IconButton'
import { previewPath } from '../lib/wiring'
import { BREADBOARD_COLS, SCENE, TERMINALS, getTerminal } from '../lib/geometry'
import { coveredTerminals } from '../lib/occupancy'
import { ldrOhms, partTerminals, type LedColor, type Part, type SimResult } from '../lib/circuit'
import { LED_CHOICES, POT_OHMS, WIRE_COLORS, nextId } from '../lib/scene'
import { OHM_CHOICES, bandLabel, formatOhms, resistorBands } from '../lib/resistor'

type Tool = 'wire' | 'resistor' | 'led' | 'ldr' | 'pot' | 'button' | null
type Kind = 'wire' | 'resistor' | 'led' | 'ldr' | 'pot' | 'button'

/**
 * A part taken off the board. Two-legged parts keep the end you did not grab
 * plugged in; a trimmer, with three legs, is carried whole (`anchor` null).
 */
type Held = { part: Part; anchor: string | null }

type Props = {
  parts: Part[]
  onParts: (parts: Part[], recordHistory?: boolean) => void
  onUndo: () => void
  canUndo: boolean
  sim: SimResult
  running: boolean
}

const MemoBreadboard = memo(Breadboard)

/** Zoom is relative to the size at which the whole board fits the canvas. */
const MAX_ZOOM = 4

const TerminalLayer = memo(function TerminalLayer({
  pendingId,
  blocked,
  taken,
  onPick,
  onHover,
}: {
  pendingId: string | null
  blocked: Set<string>
  taken: Set<string>
  onPick: (id: string, clientX: number, clientY: number) => void
  onHover: (id: string | null) => void
}) {
  return (
    <g>
      {TERMINALS.map((t) => {
        // A socket hidden under a component is part of that component: it takes
        // no new parts, and it offers no hover cue of its own. One that already
        // holds a lead keeps its label but takes nothing else.
        const covered = blocked.has(t.id)
        const occupied = taken.has(t.id)
        return (
          <g
            key={t.id}
            data-term={t.id}
            className={`term ${pendingId === t.id ? 'is-pending' : ''} ${covered ? 'is-blocked' : ''} ${occupied ? 'is-taken' : ''}`}
          >
            <title>{t.label}</title>
            <circle
              cx={t.x}
              cy={t.y}
              r={t.kind === 'pin' ? 6.2 : 6.6}
              className="term-hit"
              onPointerDown={(event) => {
                if (event.button === 0 && !covered) onPick(t.id, event.clientX, event.clientY)
              }}
              onPointerEnter={() => {
                if (!covered) onHover(t.id)
              }}
              onPointerLeave={() => onHover(null)}
            />
            <circle cx={t.x} cy={t.y} r={t.kind === 'pin' ? 5.4 : 5.2} className="term-ring" />
          </g>
        )
      })}
    </g>
  )
})

function MiniResistor({ ohms }: { ohms: number }) {
  const bands = resistorBands(ohms) ?? []
  const positions = [0, 5, 10, 22]
  return (
    <svg className="mini-resistor" width={62} height={22} viewBox="0 0 62 22" aria-label={bandLabel(ohms)}>
      <defs>
        <linearGradient id="mini-res" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#c8b18b" />
          <stop offset="24%" stopColor="#f0e2c3" />
          <stop offset="78%" stopColor="#cfb692" />
          <stop offset="100%" stopColor="#a78e6a" />
        </linearGradient>
      </defs>
      <line x1={0} y1={11} x2={62} y2={11} stroke="#b9b9b1" strokeWidth={1.6} />
      <rect x={12} y={4} width={38} height={14} rx={7} fill="url(#mini-res)" stroke="#b49b74" strokeWidth={0.7} />
      {bands.map((band, i) => (
        <rect key={i} x={16 + positions[i]} y={4.4} width={3.4} height={13.2} fill={band.hex} />
      ))}
      <title>{`${formatOhms(ohms)} · ${bandLabel(ohms)}`}</title>
    </svg>
  )
}

function hoveredTip(id: string) {
  const t = getTerminal(id)
  if (!t) return null
  const text = t.label.replace(/^(Arduino|Breadboard)\s*/, '')
  const w = Math.max(26, text.length * 5 + 12)
  const above = t.y > 92
  return { x: t.x, y: above ? t.y - 22 : t.y + 26, w, text }
}

export const Workbench = memo(function Workbench({ parts, onParts, onUndo, canUndo, sim, running }: Props) {
  const [tool, setTool] = useState<Tool>('wire')
  const [wireColor, setWireColor] = useState(WIRE_COLORS[0].hex)
  const [ohms, setOhms] = useState(220)
  const [ledColor, setLedColor] = useState<LedColor>('red')
  const [potPosition, setPotPosition] = useState(0.5)
  const [ldrLight, setLdrLight] = useState(0.35)
  const [pending, setPending] = useState<string | null>(null)
  const [pointer, setPointer] = useState<{ x: number; y: number } | null>(null)
  const [hovered, setHovered] = useState<string | null>(null)
  // Hovering an LDR shades it, the way leaning over it with your hand would.
  const [covering, setCovering] = useState<{ id: string; amount: number } | null>(null)
  const [held, setHeld] = useState<Held | null>(null)
  // The placed part currently loaded into the toolbar, if any: its value is
  // edited in place instead of becoming the default for the next part.
  const [editing, setEditing] = useState<string | null>(null)
  const [zoom, setZoom] = useState(1)
  const [pane, setPane] = useState({ w: 0, h: 0 })
  const [panning, setPanning] = useState(false)
  const svgRef = useRef<SVGSVGElement | null>(null)
  const stageRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLDivElement | null>(null)
  const zoomRef = useRef(1)
  const dragRef = useRef<{ x: number; y: number; left: number; top: number } | null>(null)
  // Where the pointer sits on the board when a zoom starts, so that the board
  // grows and shrinks under the pointer instead of drifting away from it.
  const anchorRef = useRef<{ x: number; y: number; dx: number; dy: number } | null>(null)

  // The light each shaded LDR had before the pointer touched it: hovering only
  // shades it for as long as the pointer is there, it never rewrites the dial.
  const coverBase = useRef(new Map<string, number>())
  const coverApplied = useRef(new Map<string, number>())
  const coveringRef = useRef(covering)
  coveringRef.current = covering

  useEffect(() => {
    for (const id of [...coverApplied.current.keys()].filter((key) => key !== covering?.id)) {
      const base = coverBase.current.get(id)
      coverApplied.current.delete(id)
      coverBase.current.delete(id)
      if (base === undefined) continue
      onParts(parts.map((p) => (p.id === id && p.kind === 'ldr' ? { ...p, light: base } : p)), false)
    }
    if (!covering) return

    if (!coverBase.current.has(covering.id)) {
      const part = parts.find((p) => p.id === covering.id)
      if (part?.kind !== 'ldr') return
      coverBase.current.set(covering.id, part.light)
    }
    const applied = coverApplied.current.get(covering.id)
    if (applied !== undefined && Math.abs(applied - covering.amount) < 0.05) return
    coverApplied.current.set(covering.id, covering.amount)

    const base = coverBase.current.get(covering.id) ?? 0
    const light = base * (1 - 0.92 * covering.amount)
    onParts(parts.map((p) => (p.id === covering.id && p.kind === 'ldr' ? { ...p, light } : p)), false)
  }, [covering, onParts, parts])

  const blocked = useMemo(() => coveredTerminals(parts), [parts])
  // One lead per hole, wire or component: whatever is already plugged into a
  // socket owns it, so nothing else can be placed there.
  const used = useMemo(() => new Set(parts.flatMap(partTerminals)), [parts])

  const toScene = useCallback((clientX: number, clientY: number) => {
    const svg = svgRef.current
    if (!svg) return undefined
    const ctm = svg.getScreenCTM()
    if (!ctm) return undefined
    const point = svg.createSVGPoint()
    point.x = clientX
    point.y = clientY
    const local = point.matrixTransform(ctm.inverse())
    return { x: local.x, y: local.y }
  }, [])

  const activeKind: Kind | null = tool

  const choose = useCallback((next: Exclude<Tool, null>) => {
    setTool((current) => (current === next ? null : next))
    setPending(null)
    setEditing(null)
  }, [])

  const loadPart = useCallback(
    (id: string) => {
      // Mid-placement clicks belong to the new part, not to what is under them.
      if (pending || held) return
      const part = parts.find((p) => p.id === id)
      if (!part) return
      setEditing(id)
      setPending(null)
      setTool(part.kind)
      if (part.kind === 'wire') setWireColor(part.color)
      else if (part.kind === 'resistor') setOhms(part.ohms)
      else if (part.kind === 'pot') setPotPosition(part.position)
      else if (part.kind === 'ldr') setLdrLight(part.light)
      else if (part.kind === 'led') setLedColor(part.color)
    },
    [held, parts, pending],
  )

  /**
   * Taking a part off the board leaves it in your hand, whatever it is: it
   * stays anchored at the leg you did not grab, and the free leg follows the
   * pointer until you click a hole. A trimmer is carried whole because it has
   * three legs.
   */
  const pickUp = useCallback(
    (id: string, at?: { x: number; y: number }) => {
      const part = parts.find((p) => p.id === id)
      if (!part) return
      onParts(parts.filter((p) => p.id !== id))
      setPending(null)
      setEditing((current) => (current === id ? null : current))

      if (part.kind === 'pot') {
        setHeld({ part, anchor: null })
        if (at) setPointer(at)
        return
      }

      const a = getTerminal(part.a)
      const b = getTerminal(part.b)
      // Keep the farther end plugged in; the end you grabbed is what you carry.
      const anchor =
        at && a && b && Math.hypot(a.x - at.x, a.y - at.y) < Math.hypot(b.x - at.x, b.y - at.y)
          ? part.b
          : part.a
      setHeld({ part, anchor })
      if (at) setPointer(at)
    },
    [onParts, parts],
  )

  /**
   * The part under the pointer, looked at from the outside in. A socket counts
   * as the part plugged into it, so a lead can be picked up by its pin as well
   * as by its body: the ring around the pin is the easiest place to aim.
   */
  const partAt = useCallback(
    (clientX: number, clientY: number) => {
      for (const element of document.elementsFromPoint(clientX, clientY)) {
        const id = element.closest('[data-part]')?.getAttribute('data-part')
        if (id) {
          const part = parts.find((p) => p.id === id)
          if (part) return part
        }
        const socket = element.closest('.term')?.getAttribute('data-term')
        if (!socket) continue
        // Components first: a lead ending on a leg is the leg's own socket.
        const on = parts.filter((p) => partTerminals(p).includes(socket))
        const part = on.find((p) => p.kind !== 'wire') ?? on[0]
        if (part) return part
      }
      return undefined
    },
    [parts],
  )

  const removeAt = useCallback(
    (clientX: number, clientY: number) => {
      const part = partAt(clientX, clientY)
      if (part) pickUp(part.id, toScene(clientX, clientY))
    },
    [partAt, pickUp, toScene],
  )

  /** Patch the loaded part in place; otherwise just set the next part's value. */
  const patchEditing = (change: Partial<Part>) => {
    if (!editing) return
    onParts(parts.map((p) => (p.id === editing ? ({ ...p, ...change } as Part) : p)))
  }

  /** Change a placed part without pushing a step onto the undo stack. */
  const patchPart = useCallback(
    (id: string, change: Partial<Part>) => {
      onParts(parts.map((p) => (p.id === id ? ({ ...p, ...change } as Part) : p)), false)
    },
    [onParts, parts],
  )

  const turnPot = useCallback((id: string, position: number) => patchPart(id, { position }), [patchPart])

  const pressButton = useCallback(
    (id: string) => {
      const part = parts.find((p) => p.id === id)
      if (part?.kind !== 'button') return
      patchPart(id, { pressed: !part.pressed })
    },
    [parts, patchPart],
  )

  /**
   * A trimmer takes three neighbouring holes in one row. Dropping a carried
   * one reuses it, so moving it keeps its value and its setting.
   */
  const placePot = useCallback(
    (holeId: string, carried?: Extract<Part, { kind: 'pot' }>) => {
      const match = /^bb:(\d+):([a-j])$/.exec(holeId)
      if (!match) return false
      const col = Number(match[1])
      const row = match[2]
      if (col > BREADBOARD_COLS - 2) return false
      const legs = [col, col + 1, col + 2].map((c) => `bb:${c}:${row}`)
      if (legs.some((id) => blocked.has(id) || used.has(id))) return false
      const pot: Part = carried
        ? { ...carried, a: legs[0], w: legs[1], b: legs[2] }
        : {
            id: nextId('pot'),
            kind: 'pot',
            a: legs[0],
            w: legs[1],
            b: legs[2],
            ohms: POT_OHMS,
            position: potPosition,
          }
      onParts([...parts, pot])
      return true
    },
    [blocked, onParts, parts, potPosition, used],
  )

  const applyPotPosition = (position: number) => {
    const clamped = Math.min(1, Math.max(0, position))
    setPotPosition(clamped)
    setTool('pot')
    const loaded = editing ? parts.find((p) => p.id === editing) : undefined
    if (loaded?.kind === 'pot') patchPart(loaded.id, { position: clamped })
  }

  const applyLdrLight = (light: number) => {
    const clamped = Math.min(1, Math.max(0, light))
    setLdrLight(clamped)
    setTool('ldr')
    const loaded = editing ? parts.find((p) => p.id === editing) : undefined
    if (loaded?.kind === 'ldr') patchPart(loaded.id, { light: clamped })
  }

  const applyWireColor = (hex: string) => {
    setWireColor(hex)
    setTool('wire')
    if (editing) patchEditing({ color: hex })
  }

  const applyLedColor = (color: LedColor) => {
    setLedColor(color)
    setTool('led')
    if (editing) patchEditing({ color })
  }

  const applyOhms = (value: number) => {
    setOhms(value)
    setTool('resistor')
    if (editing) patchEditing({ ohms: value })
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      const typing =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      if (event.key === 'Escape') {
        setPending(null)
        setHeld(null)
        setEditing(null)
        return
      }
      if (typing) return
      if (held && (event.key === 'Delete' || event.key === 'Backspace')) {
        event.preventDefault()
        setHeld(null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [held])

  const pick = useCallback(
    (id: string, clientX?: number, clientY?: number) => {
      // Sockets under a component are not free: nothing may be placed there.
      if (blocked.has(id)) return

      // A socket that already holds a lead takes nothing else, so clicking it
      // loads whatever is plugged in instead of stacking a second part on it.
      if (used.has(id)) {
        if (!pending && !held) {
          // Buttons have no toolbar options, so a socket holding one loads
          // whatever else is plugged in there instead.
          const occupant = parts.find((p) => p.kind !== 'button' && partTerminals(p).includes(id))
          if (occupant) loadPart(occupant.id)
        }
        return
      }

      // A socket sitting under a resistor or LED belongs to that part: clicking
      // it loads the part into the toolbar instead of starting a wire. The
      // part's own two holes still start wires.
      if (clientX !== undefined && clientY !== undefined && !pending && !held) {
        const under = partAt(clientX, clientY)
        if (under && under.kind !== 'wire') {
          // The part's own legs start wires; the body around them loads it.
          const ownLeg = under.a === id || under.b === id || (under.kind === 'pot' && under.w === id)
          if (!ownLeg) {
            loadPart(under.id)
            return
          }
        }
      }
      if (held) {
        // A carried trimmer lands on three holes at once.
        if (held.anchor === null && held.part.kind === 'pot') {
          if (placePot(id, held.part)) setHeld(null)
          return
        }
        if (id === held.anchor) {
          // Dropping it back on the leg that never left puts it back as it was.
          onParts([...parts, held.part])
          setHeld(null)
          return
        }
        const movingKey = held.part.a === held.anchor ? 'b' : 'a'
        const part = { ...held.part, [movingKey]: id } as Part
        onParts([...parts, part])
        setHeld(null)
        return
      }
      if (tool === 'pot') {
        placePot(id)
        return
      }
      if (!tool) {
        setPending(null)
        return
      }
      if (!pending) {
        setPending(id)
        setEditing(null)
        return
      }
      if (pending === id) {
        setPending(null)
        return
      }

      let part: Part
      if (tool === 'wire') {
        part = { id: nextId('wire'), kind: 'wire', a: pending, b: id, color: wireColor }
      } else if (tool === 'resistor') {
        part = { id: nextId('res'), kind: 'resistor', a: pending, b: id, ohms }
      } else if (tool === 'ldr') {
        part = { id: nextId('ldr'), kind: 'ldr', a: pending, b: id, light: ldrLight }
      } else if (tool === 'button') {
        part = { id: nextId('btn'), kind: 'button', a: pending, b: id, pressed: false }
      } else {
        part = { id: nextId('led'), kind: 'led', a: pending, b: id, color: ledColor }
      }
      onParts([...parts, part])
      setPending(null)
    },
    [
      blocked,
      held,
      ldrLight,
      ledColor,
      loadPart,
      ohms,
      onParts,
      partAt,
      parts,
      pending,
      placePot,
      tool,
      used,
      wireColor,
    ],
  )

  // The board is laid out at a size of its own inside a scrolling canvas, so
  // the wheel scrolls it like any other panel and the edges stay inside the
  // canvas instead of painting over the toolbar. The wrapper is measured, not
  // the scroller: its own scrollbars must not feed back into the fit.
  useLayoutEffect(() => {
    const el = stageRef.current
    if (!el) return
    const measure = () => {
      const w = el.clientWidth
      const h = el.clientHeight
      setPane((prev) => (prev.w === w && prev.h === h ? prev : { w, h }))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  // A non-passive listener, so the browser's own zoom can be turned off in
  // favour of zooming the board. Plain wheel events scroll the canvas itself.
  useEffect(() => {
    const stage = stageRef.current
    if (!stage) return
    const onWheel = (event: WheelEvent) => {
      const canvas = canvasRef.current
      if (!canvas || (!event.ctrlKey && !event.metaKey)) return
      event.preventDefault()
      const step = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 90 : 1
      const current = zoomRef.current
      const next = Math.min(
        MAX_ZOOM,
        Math.max(1, current * Math.exp((-event.deltaY * step) / 420)),
      )
      if (next === current) return
      const svg = svgRef.current
      if (!svg) return
      const box = canvas.getBoundingClientRect()
      const drawn = svg.getBoundingClientRect()
      anchorRef.current = {
        // Where the pointer sits on the board, in scene units…
        x: ((event.clientX - drawn.left) / Math.max(1, drawn.width)) * SCENE.w,
        y: ((event.clientY - drawn.top) / Math.max(1, drawn.height)) * SCENE.h,
        // …and where it should stay on screen.
        dx: event.clientX - box.left,
        dy: event.clientY - box.top,
      }
      zoomRef.current = next
      setZoom(next)
    }
    stage.addEventListener('wheel', onWheel, { passive: false })
    return () => stage.removeEventListener('wheel', onWheel)
  }, [])

  // Keep the point under the pointer still once the new size is on screen.
  useLayoutEffect(() => {
    const canvas = canvasRef.current
    const svg = svgRef.current
    const anchor = anchorRef.current
    anchorRef.current = null
    if (!canvas || !svg || !anchor) return
    const box = canvas.getBoundingClientRect()
    const drawn = svg.getBoundingClientRect()
    const atX = drawn.left + (anchor.x / SCENE.w) * drawn.width
    const atY = drawn.top + (anchor.y / SCENE.h) * drawn.height
    canvas.scrollLeft += atX - (box.left + anchor.dx)
    canvas.scrollTop += atY - (box.top + anchor.dy)
  }, [zoom])

  const resetView = () => {
    zoomRef.current = 1
    setZoom(1)
    const canvas = canvasRef.current
    if (canvas) {
      canvas.scrollLeft = 0
      canvas.scrollTop = 0
    }
  }

  /** One zoom step, around whatever is in the middle of the canvas. */
  const zoomBy = (factor: number) => {
    const canvas = canvasRef.current
    const svg = svgRef.current
    if (!canvas || !svg) return
    const next = Math.min(MAX_ZOOM, Math.max(1, zoomRef.current * factor))
    if (Math.abs(next - zoomRef.current) < 0.001) return
    const box = canvas.getBoundingClientRect()
    const drawn = svg.getBoundingClientRect()
    anchorRef.current = {
      x: ((box.left + box.width / 2 - drawn.left) / Math.max(1, drawn.width)) * SCENE.w,
      y: ((box.top + box.height / 2 - drawn.top) / Math.max(1, drawn.height)) * SCENE.h,
      dx: box.width / 2,
      dy: box.height / 2,
    }
    zoomRef.current = next
    setZoom(next)
  }

  /**
   * Dragging the board scrolls it, like a map. Sockets and placed parts keep
   * their own press behaviour, so a drag that starts on one is not a move.
   */
  const startPan = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (event.button !== 0 && event.button !== 1) return
    const occupied = (event.target as Element | null)?.closest?.('.term, [data-part]')
    if (occupied && event.button !== 1) return
    const canvas = canvasRef.current
    if (!canvas) return
    event.currentTarget.setPointerCapture(event.pointerId)
    dragRef.current = {
      x: event.clientX,
      y: event.clientY,
      left: canvas.scrollLeft,
      top: canvas.scrollTop,
    }
    setPanning(true)
  }

  const endPan = () => {
    if (!dragRef.current) return
    dragRef.current = null
    setPanning(false)
  }

  const handleMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current
    const canvas = canvasRef.current
    if (drag && canvas) {
      canvas.scrollLeft = drag.left - (event.clientX - drag.x)
      canvas.scrollTop = drag.top - (event.clientY - drag.y)
      return
    }
    // How much of an LDR the pointer is sitting over. Its face is a disc of
    // radius ~12.5, so a little way past that the light is back to normal.
    const scene = toScene(event.clientX, event.clientY)
    let next: { id: string; amount: number } | null = null
    if (scene) {
      for (const part of parts) {
        if (part.kind !== 'ldr') continue
        const a = getTerminal(part.a)
        const b = getTerminal(part.b)
        if (!a || !b) continue
        const d = Math.hypot(scene.x - (a.x + b.x) / 2, scene.y - (a.y + b.y) / 2)
        if (d > 24) continue
        next = { id: part.id, amount: Math.round((1 - d / 24) * 20) / 20 }
        break
      }
    }
    const current = coveringRef.current
    if (next?.id !== current?.id || (next && current && Math.abs(next.amount - current.amount) >= 0.05)) {
      setCovering(next)
    }

    if (!pending && !held) return
    if (scene) setPointer(scene)
  }

  const fit = pane.w > 0 && pane.h > 0 ? Math.min(pane.w / SCENE.w, pane.h / SCENE.h) : 0
  const scale = fit * zoom

  const tip = hovered ? hoveredTip(hovered) : null
  const editingPart = editing ? parts.find((p) => p.id === editing) : undefined
  const editingName = editingPart
    ? editingPart.kind === 'wire'
      ? 'wire'
      : editingPart.kind === 'resistor'
        ? `${formatOhms(editingPart.ohms)} resistor`
        : editingPart.kind === 'pot'
          ? `${formatOhms(editingPart.ohms)} trimmer`
          : editingPart.kind === 'ldr'
            ? `LDR at ${formatOhms(ldrOhms(editingPart.light))}`
            : editingPart.kind === 'button'
            ? 'button'
            : `${editingPart.color} LED`
    : null

  const heldName = held
    ? held.part.kind === 'wire'
      ? 'Wire'
      : held.part.kind === 'resistor'
        ? `${formatOhms(held.part.ohms)} resistor`
        : held.part.kind === 'pot'
          ? `${formatOhms(held.part.ohms)} trimmer`
          : held.part.kind === 'ldr'
            ? 'LDR'
            : held.part.kind === 'led'
            ? `${held.part.color} LED`
            : 'Button'
    : ''

  const hint = held
    ? `${heldName} in hand - click a hole or pin to plug it in, right-click or Esc to put it away.`
    : pending
      ? tool === 'led'
        ? 'Now click the second hole - that is the cathode (−).'
        : tool === 'button'
          ? 'Now click the second hole - the switch bridges the two.'
          : 'Now click the second point.'
      : editingName
        ? `${editingName} loaded - change it in the toolbar above. Right-click it to unplug it, Esc to stop editing.`
        : tool === 'wire'
        ? 'Click a pin or hole, then a second one to run a wire. Click a placed part to edit it, right-click to pick it up.'
        : tool === 'resistor'
          ? 'Click the two holes the resistor should bridge.'
          : tool === 'led'
            ? 'Click the anode (+) hole first, then the cathode. Give it a series resistor or it will burn out.'
            : tool === 'ldr'
              ? 'Click the two holes the LDR bridges, then set the light in the toolbar: dark is about 1 MΩ, bright about 1 kΩ. Hover over a placed one to shade it with your hand.'
              : tool === 'pot'
              ? 'Click a hole - the trimmer covers it and the two holes to its right. Drag its screw to turn it.'
              : tool === 'button'
                ? 'Click any two holes to bridge them with a switch, then click the switch on the board to press it.'
                : 'Pick a part to start adding it to the breadboard.'

  return (
    <section className="workbench">
      <div className="toolbar">
        <PartLibrary
          active={activeKind}
          onPick={choose}
          wireHex={wireColor}
          ledHex={LED_CHOICES.find((c) => c.id === ledColor)?.hex ?? LED_CHOICES[0].hex}
          ohms={ohms}
        />

        <div className="tool-options">
          {activeKind === 'wire' && (
            <div className="swatches" role="group" aria-label="Wire colour">
              {WIRE_COLORS.map((c) => (
                <button
                  key={c.hex}
                  className={wireColor === c.hex ? 'swatch is-active' : 'swatch'}
                  style={{ background: c.hex }}
                  title={c.name}
                  aria-label={c.name}
                  onClick={() => applyWireColor(c.hex)}
                />
              ))}
            </div>
          )}

          {activeKind === 'resistor' && (
            <div className="resistor-options">
              <MiniResistor ohms={ohms} />
              <input
                className="ohm-input"
                type="number"
                min={1}
                max={1000000}
                step={1}
                value={ohms}
                onChange={(event) => {
                  const next = Number(event.target.value)
                  if (Number.isFinite(next)) applyOhms(Math.min(1000000, Math.max(1, Math.round(next))))
                }}
              />
              <span className="unit">Ω</span>
              <select
                className="preset"
                value={OHM_CHOICES.includes(ohms) ? ohms : ''}
                onChange={(event) => applyOhms(Number(event.target.value))}
              >
                <option value="">Common…</option>
                {OHM_CHOICES.map((value) => (
                  <option key={value} value={value}>
                    {formatOhms(value)}
                  </option>
                ))}
              </select>
            </div>
          )}

          {activeKind === 'led' && (
            <div className="swatches" role="group" aria-label="LED colour">
              {LED_CHOICES.map((c) => (
                <button
                  key={c.id}
                  className={ledColor === c.id ? 'swatch is-active' : 'swatch'}
                  style={{ background: c.hex }}
                  title={c.name}
                  aria-label={c.name}
                  onClick={() => applyLedColor(c.id)}
                />
              ))}
              {editingPart?.kind === 'led' && (
                <span className="led-current" title="Current through the loaded LED">
                  {Math.round((sim.ledCurrent[editingPart.id] ?? 0) * 1000)} mA
                </span>
              )}
              {editingPart?.kind === 'led' && (
                <button
                  className="flip"
                  onClick={() => patchEditing({ a: editingPart.b, b: editingPart.a })}
                  title="Turn the loaded LED around: swaps the anode and cathode"
                >
                  <ArrowLeftRight size={12} strokeWidth={2} aria-hidden />
                  Flip
                </button>
              )}
            </div>
          )}

          {activeKind === 'pot' && (
            <div className="pot-options">
              <input
                className="range"
                type="range"
                min={0}
                max={100}
                step={1}
                value={Math.round(potPosition * 100)}
                aria-label="Trimmer position"
                onChange={(event) => applyPotPosition(Number(event.target.value) / 100)}
              />
              <span className="pot-value">{Math.round(potPosition * 100)}%</span>
              <span className="unit">{formatOhms(POT_OHMS)}</span>
              {editingPart?.kind === 'pot' && (
                <button
                  className="flip"
                  onClick={() => patchEditing({ a: editingPart.b, b: editingPart.a })}
                  title="Reverse the loaded trimmer: swaps its two ends"
                >
                  <ArrowLeftRight size={12} strokeWidth={2} aria-hidden />
                  Flip
                </button>
              )}
            </div>
          )}

          {activeKind === 'ldr' && (
            <div className="pot-options">
              <input
                className="range"
                type="range"
                min={0}
                max={100}
                step={1}
                value={Math.round(ldrLight * 100)}
                aria-label="Light falling on the LDR"
                onChange={(event) => applyLdrLight(Number(event.target.value) / 100)}
              />
              <span className="pot-value">{Math.round(ldrLight * 100)}%</span>
              <span className="unit">{formatOhms(ldrOhms(ldrLight))}</span>
            </div>
          )}

          {activeKind === 'button' && <span className="muted">Click it on the board to press it.</span>}

          {!activeKind && <span className="muted">No tool selected</span>}
        </div>

        <div className="zoom" role="group" aria-label="Zoom">
          <IconButton
            label="Zoom out"
            icon={<Minus size={13} strokeWidth={2} aria-hidden />}
            onClick={() => zoomBy(1 / 1.3)}
            disabled={zoom <= 1.001}
          />
          <button
            className="zoom-value"
            onClick={resetView}
            disabled={zoom <= 1.001}
            title="Fit the whole board"
          >
            {Math.round(zoom * 100)}%
          </button>
          <IconButton
            label="Zoom in"
            icon={<Plus size={13} strokeWidth={2} aria-hidden />}
            onClick={() => zoomBy(1.3)}
            disabled={zoom >= MAX_ZOOM - 0.001}
          />
        </div>

        <button className="undo" onClick={onUndo} disabled={!canUndo} title="Undo (Ctrl+Z)">
          <Undo2 size={14} strokeWidth={1.9} aria-hidden />
          Undo
        </button>
      </div>

      <div className="canvas-stage" ref={stageRef}>
        <div className="canvas" ref={canvasRef}>
          <div className="canvas-plane">
            <svg
            ref={svgRef}
            className={panning ? 'is-panning' : undefined}
            width={scale > 0 ? SCENE.w * scale : undefined}
            height={scale > 0 ? SCENE.h * scale : undefined}
            viewBox={`0 0 ${SCENE.w} ${SCENE.h}`}
            preserveAspectRatio="xMidYMid meet"
            onPointerDown={startPan}
            onPointerUp={endPan}
            onPointerCancel={endPan}
            onDoubleClick={(event) => {
              if (event.target === event.currentTarget) resetView()
            }}
          onPointerMove={handleMove}
          onPointerLeave={() => {
            setPointer(null)
            setCovering(null)
          }}
          onContextMenu={(event) => {
            // The canvas is an app surface, not a document: never show the
            // browser menu here - a right-click removes the part underneath.
            event.preventDefault()
            setPending(null)
            setEditing(null)
            // A wire in hand is no longer on the board, so there is nothing
            // under the pointer to pick up: put the wire away instead.
            if (held) {
              setHeld(null)
              return
            }
            removeAt(event.clientX, event.clientY)
          }}
        >
          <MemoBreadboard />
          <ArduinoBoard />

          {/*
           * Sockets sit below the parts, so a highlight or a label can never be
           * painted over a component: a socket a part covers is the part's.
           */}
          <TerminalLayer pendingId={pending} blocked={blocked} taken={used} onPick={pick} onHover={setHovered} />

          {parts.filter((p) => p.kind === 'wire').map((part, lane) => (
            <Wire
              key={part.id}
              part={part as Extract<Part, { kind: 'wire' }>}
              lane={lane}
              onLoad={loadPart}
            />
          ))}

          {parts.filter((p) => p.kind === 'resistor').map((part) => (
            <Resistor key={part.id} part={part as Extract<Part, { kind: 'resistor' }>} onLoad={loadPart} />
          ))}

          {parts.filter((p) => p.kind === 'led').map((part) => (
            <Led
              key={part.id}
              part={part as Extract<Part, { kind: 'led' }>}
              brightness={sim.ledBrightness[part.id] ?? 0}
              onLoad={loadPart}
            />
          ))}

          {parts.filter((p) => p.kind === 'ldr').map((part) => (
            <Ldr
              key={part.id}
              part={part as Extract<Part, { kind: 'ldr' }>}
              onLoad={loadPart}
            />
          ))}

          {parts.filter((p) => p.kind === 'pot').map((part) => (
            <Pot
              key={part.id}
              part={part as Extract<Part, { kind: 'pot' }>}
              onLoad={loadPart}
              onTurn={turnPot}
            />
          ))}

          {parts.filter((p) => p.kind === 'button').map((part) => (
            <Button
              key={part.id}
              part={part as Extract<Part, { kind: 'button' }>}
              onPress={pressButton}
            />
          ))}

          {pending && pointer && <path d={previewPath(pending, pointer) ?? ''} className="preview-wire" />}

          {pending && tool === 'led' && (() => {
            // The first click is the anode: mark it while the second is chosen.
            const start = getTerminal(pending)
            if (!start) return null
            return (
              <g className="led-plus is-pending" pointerEvents="none">
                <line x1={start.x - 3.5} y1={start.y - 13} x2={start.x + 3.5} y2={start.y - 13} />
                <line x1={start.x} y1={start.y - 16.5} x2={start.x} y2={start.y - 9.5} />
              </g>
            )
          })()}

          {held && pointer && <Ghost part={held.part} anchor={held.anchor} at={pointer} />}

          {tip && (
            <g className="pin-tip" pointerEvents="none">
              <rect x={tip.x - tip.w / 2} y={tip.y - 11} width={tip.w} height={17} rx={5} />
              <text x={tip.x} y={tip.y + 1.5} textAnchor="middle">
                {tip.text}
              </text>
            </g>
          )}
            </svg>
          </div>
        </div>
      </div>

      <div className="hintbar">
        <span className="hint" title={hint}>
          {hint}
        </span>
        {sim.warnings.length > 0 ? (
          // One warning fits; the rest are counted, so the bar never grows.
          <ul className="warnings" aria-live="polite" title={sim.warnings.join('\n')}>
            <li className="warning">{sim.warnings[0]}</li>
            {sim.warnings.length > 1 && (
              <li className="warning warning-more">+{sim.warnings.length - 1} more</li>
            )}
          </ul>
        ) : (
          running && <span className="live">Circuit live</span>
        )}
      </div>
    </section>
  )
})
