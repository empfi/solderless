import { TERMINALS, getTerminal } from './geometry'
import type { Part } from './circuit'

/**
 * Holes and pins that sit underneath a placed component. Its body covers those
 * sockets, so they cannot take another part: anything placed there would sit
 * inside the component that is already on the board. The component's own two
 * legs stay available, since wires have to be able to reach them.
 */
export function coveredTerminals(parts: Part[]): Set<string> {
  const covered = new Set<string>()

  for (const part of parts) {
    if (part.kind === 'wire') continue
    // A trimmer covers exactly the three holes it plugs into.
    if (part.kind === 'pot') continue
    const a = getTerminal(part.a)
    const b = getTerminal(part.b)
    if (!a || !b) continue

    const midX = (a.x + b.x) / 2
    const midY = (a.y + b.y) / 2

    if (part.kind === 'led') {
      for (const t of TERMINALS) {
        if (t.id === part.a || t.id === part.b) continue
        if (Math.hypot(t.x - midX, t.y - midY) <= 20) covered.add(t.id)
      }
      continue
    }

    const length = Math.hypot(b.x - a.x, b.y - a.y)
    if (length === 0) continue
    const ux = (b.x - a.x) / length
    const uy = (b.y - a.y) / length
    // Same body length the resistor is drawn with, so the blocked sockets are
    // exactly the ones hidden under the bands.
    // The same body sizes the components are drawn with, so the blocked
    // sockets are exactly the ones hidden under them.
    const half =
      part.kind === 'button'
        ? Math.min(30, Math.max(16, length - 8)) / 2
        : Math.min(58, Math.max(22, length - 16)) / 2
    const across = part.kind === 'button' ? 8.5 : 9

    for (const t of TERMINALS) {
      if (t.id === part.a || t.id === part.b) continue
      const px = t.x - midX
      const py = t.y - midY
      if (Math.abs(px * ux + py * uy) > half) continue
      if (Math.abs(-px * uy + py * ux) > across) continue
      covered.add(t.id)
    }
  }

  return covered
}
