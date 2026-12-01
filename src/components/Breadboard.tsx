import {
  BREADBOARD,
  BREADBOARD_COLS,
  BB_RAIL_Y,
  BB_ROW_Y,
  BB_TRENCH,
  BREADBOARD_HOLES,
  ROWS,
  colX,
} from '../lib/geometry'

const RAILS = [
  { key: 'tp' as const, tone: 'red' as const },
  { key: 'tm' as const, tone: 'blue' as const },
  { key: 'bm' as const, tone: 'blue' as const },
  { key: 'bp' as const, tone: 'red' as const },
]

export function Breadboard() {
  const left = colX(1) - 9
  const right = colX(BREADBOARD_COLS) + 9
  const holes = BREADBOARD_HOLES

  return (
    <g>
      <defs>
        <linearGradient id="bb-body" x1="0" y1="0" x2="0.15" y2="1">
          <stop offset="0%" stopColor="#f7f3ea" />
          <stop offset="55%" stopColor="#efe9dd" />
          <stop offset="100%" stopColor="#e3dbcb" />
        </linearGradient>
        <linearGradient id="bb-plate" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fbf8f1" />
          <stop offset="100%" stopColor="#f2ede2" />
        </linearGradient>
        <linearGradient id="bb-trench" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#a99e88" />
          <stop offset="26%" stopColor="#c4b9a3" />
          <stop offset="62%" stopColor="#d3c9b5" />
          <stop offset="100%" stopColor="#dcd3c0" />
        </linearGradient>
        <linearGradient id="bb-trench-shade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#4f452f" stopOpacity="0.3" />
          <stop offset="40%" stopColor="#4f452f" stopOpacity="0.06" />
          <stop offset="100%" stopColor="#4f452f" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="bb-trench-lip" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0.26" />
        </linearGradient>
        <radialGradient id="bb-socket" cx="50%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#5d564a" />
          <stop offset="60%" stopColor="#3c362d" />
          <stop offset="100%" stopColor="#201c17" />
        </radialGradient>
      </defs>

      {/* shadow + plastic body */}
      <rect
        x={BREADBOARD.x + 3}
        y={BREADBOARD.y + 7}
        width={BREADBOARD.w}
        height={BREADBOARD.h}
        rx={13}
        fill="#2a2418"
        opacity={0.12}
      />
      <rect
        x={BREADBOARD.x}
        y={BREADBOARD.y}
        width={BREADBOARD.w}
        height={BREADBOARD.h}
        rx={11}
        fill="url(#bb-body)"
      />
      <rect
        x={BREADBOARD.x + 0.6}
        y={BREADBOARD.y + 0.6}
        width={BREADBOARD.w - 1.2}
        height={BREADBOARD.h - 1.2}
        rx={10.4}
        fill="none"
        stroke="#ffffff"
        strokeOpacity={0.75}
        strokeWidth={1}
      />

      {/* raised working surface */}
      <rect
        x={BREADBOARD.x + 5}
        y={BREADBOARD.y + 5}
        width={BREADBOARD.w - 10}
        height={BREADBOARD.h - 12}
        rx={8}
        fill="url(#bb-plate)"
        stroke="#e6dfd1"
        strokeWidth={0.9}
      />
      <rect
        x={BREADBOARD.x + 5}
        y={BREADBOARD.y + BREADBOARD.h - 7}
        width={BREADBOARD.w - 10}
        height={6}
        rx={3}
        fill="#d8cfbe"
        opacity={0.55}
      />

      {/* centre trench - a soft recessed channel, no hard rim or highlight bar */}
      <rect
        x={BREADBOARD.x + 8}
        y={BB_TRENCH.y}
        width={BREADBOARD.w - 16}
        height={BB_TRENCH.h}
        rx={3}
        fill="url(#bb-trench)"
      />
      <rect
        x={BREADBOARD.x + 8}
        y={BB_TRENCH.y}
        width={BREADBOARD.w - 16}
        height={BB_TRENCH.h}
        rx={3}
        fill="url(#bb-trench-shade)"
      />
      <rect
        x={BREADBOARD.x + 9}
        y={BB_TRENCH.y + BB_TRENCH.h - 2.4}
        width={BREADBOARD.w - 18}
        height={2.4}
        rx={1.2}
        fill="url(#bb-trench-lip)"
      />

      {/* power rails */}
      {RAILS.map(({ key, tone }) => {
        const color = tone === 'red' ? '#c8503f' : '#3f68a6'
        return (
          <g key={key}>
            <line
              x1={left}
              y1={BB_RAIL_Y[key]}
              x2={right}
              y2={BB_RAIL_Y[key]}
              stroke={color}
              strokeWidth={1.3}
              opacity={0.5}
            />
            {[-1, 1].map((edge) => (
              <text
                key={edge}
                x={edge < 0 ? left - 8 : right + 8}
                y={BB_RAIL_Y[key] + 2.4}
                textAnchor="middle"
                fontSize={7.4}
                fontWeight={600}
                fill={color}
                opacity={0.8}
              >
                {tone === 'red' ? '+' : '−'}
              </text>
            ))}
          </g>
        )
      })}

      {/* row letters */}
      {ROWS.map((row) => (
        <g key={row}>
          <text x={BREADBOARD.x + 21} y={BB_ROW_Y[row] + 2.2} textAnchor="middle" fontSize={6} fill="#a89d89">
            {row}
          </text>
          <text
            x={BREADBOARD.x + BREADBOARD.w - 21}
            y={BB_ROW_Y[row] + 2}
            textAnchor="middle"
            fontSize={6}
            fill="#a89d89"
          >
            {row}
          </text>
        </g>
      ))}

      {/* column numbers */}
      {Array.from({ length: BREADBOARD_COLS }, (_, i) => i + 1).map((n) => (
        <g key={`n-${n}`}>
          <text x={colX(n)} y={BREADBOARD.y + 61} textAnchor="middle" fontSize={4.8} fill="#b3a894">
            {n}
          </text>
          <text x={colX(n)} y={BREADBOARD.y + 257} textAnchor="middle" fontSize={4.8} fill="#b3a894">
            {n}
          </text>
        </g>
      ))}

      {/* sockets */}
      {holes.map((h) => (
        <g key={h.id}>
          <rect
            x={h.x - 4.1}
            y={h.y - 4.1}
            width={8.2}
            height={8.2}
            rx={1.7}
            fill="#f4efe4"
            stroke="#d8cfbd"
            strokeWidth={0.6}
          />
          <circle cx={h.x} cy={h.y} r={2.9} fill="url(#bb-socket)" />
          <circle cx={h.x} cy={h.y} r={2.9} fill="none" stroke="#000000" strokeOpacity={0.18} strokeWidth={0.5} />
          <circle cx={h.x - 0.9} cy={h.y - 0.9} r={0.65} fill="#ffffff" opacity={0.35} />
        </g>
      ))}
    </g>
  )
}
