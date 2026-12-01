import { ARDUINO, getTerminal, type Terminal } from './geometry'

function isTopHeaderPin(t: Terminal) {
  return t.kind === 'pin' && Math.abs(t.y - (ARDUINO.y + 22)) < 1
}

/**
 * Jumper wires leave the digital header sideways, run past the edge of the PCB
 * and drop into their hole. `lane` shifts each cable onto its own track so two
 * leads never sit on top of one another.
 */
export function wirePath(aId: string, bId: string, lane = 0): string | null {
  const a = getTerminal(aId)
  const b = getTerminal(bId)
  if (!a || !b) return null

  const laneIdx = Math.min(lane, 6)
  const top = isTopHeaderPin(a) ? a : isTopHeaderPin(b) ? b : null
  const other = top ? (top === a ? b : a) : null

  if (top && other && other.y > ARDUINO.y + ARDUINO.h) {
    const side = top.x >= ARDUINO.x + ARDUINO.w / 2 ? 1 : -1
    const edgeX = side > 0
      ? ARDUINO.x + ARDUINO.w + 16 + laneIdx * 9
      : ARDUINO.x - 16 - laneIdx * 9
    const y1 = top.y
    const y2 = other.y
    // Approach from above the power rail so the lead never lies along it.
    const runY = y2 - (44 + laneIdx * 9)

    if (runY > y1 + 90) {
      return [
        `M ${top.x} ${y1}`,
        `C ${top.x + side * 32} ${y1 + 2}, ${edgeX} ${y1 + 20}, ${edgeX} ${y1 + 56}`,
        `L ${edgeX} ${runY - 26}`,
        `C ${edgeX} ${runY - 4}, ${other.x + side * 26} ${runY}, ${other.x} ${runY}`,
        `L ${other.x} ${y2}`,
      ].join(' ')
    }
  }

  const dx = b.x - a.x
  const dy = b.y - a.y
  const len = Math.hypot(dx, dy)

  // Local jumpers arc just above the sockets - a short hop must stay short, so
  // the lane stagger is only a nudge here (it matters on the long header runs).
  if (Math.abs(dx) >= Math.abs(dy)) {
    const bow = Math.min(30, 12 + len * 0.22) + laneIdx * 2
    return `M ${a.x} ${a.y} C ${a.x + dx * 0.22} ${a.y - bow} ${b.x - dx * 0.22} ${b.y - bow} ${b.x} ${b.y}`
  }

  const taut = Math.min(22, 7 + len * 0.05) + laneIdx * 1.5
  const side = a.x + dx / 2 > ARDUINO.x + ARDUINO.w / 2 ? 1 : -1
  return `M ${a.x} ${a.y} C ${a.x + taut * side} ${a.y + dy * 0.3} ${b.x + taut * side} ${b.y - dy * 0.3} ${b.x} ${b.y}`
}

/** Dashed rubber band used while placing a part. */
export function previewPath(aId: string, point: { x: number; y: number }): string | null {
  const a = getTerminal(aId)
  if (!a) return null
  const dx = point.x - a.x
  const dy = point.y - a.y
  const len = Math.hypot(dx, dy)
  const bow = Math.min(70, 18 + len * 0.14)
  const nx = len ? -dy / len : 0
  const ny = len ? dx / len : 0
  return `M ${a.x} ${a.y} Q ${a.x + dx / 2 + nx * bow} ${a.y + dy / 2 + ny * bow} ${point.x} ${point.y}`
}
