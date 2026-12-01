import { ARDUINO, ARDUINO_PINS } from '../lib/geometry'

const SILK = '#eefaf7'
const PWM_PINS = new Set(['3', '5', '6', '9', '10', '11'])

const TOP_LABELS: Record<string, string> = {
  GND1: 'GND',
  AREF: 'AREF',
  SDA: 'SDA',
  SCL: 'SCL',
}

const BOTTOM_LABELS: Record<string, string> = {
  GND2: 'GND',
  GND3: 'GND',
  RESET: 'RESET',
  IOREF: 'IOREF',
  '3V3': '3.3V',
}

/** Like the real silkscreen: "0".."13", with a ~ in front of the PWM pins. */
function digitalLabel(name: string) {
  const fixed = TOP_LABELS[name]
  if (fixed) return fixed
  const number = name.replace(/^D/, '')
  return PWM_PINS.has(number) ? `~${number}` : number
}

function Chip({
  x,
  y,
  w,
  h,
  legs = 4,
  legW = 5,
}: {
  x: number
  y: number
  w: number
  h: number
  legs?: number
  legW?: number
}) {
  const step = h / legs
  return (
    <g>
      {Array.from({ length: legs }, (_, i) => (
        <g key={`leg-${i}`}>
          <rect x={x - legW} y={y + i * step + step * 0.22} width={legW} height={step * 0.5} rx={0.6} fill="url(#ard-metal)" />
          <rect x={x + w} y={y + i * step + step * 0.22} width={legW} height={step * 0.5} rx={0.6} fill="url(#ard-metal)" />
        </g>
      ))}
      <rect x={x} y={y} width={w} height={h} rx={2} fill="url(#ard-chip)" stroke="#0a0a09" strokeWidth={0.9} />
      <rect x={x} y={y} width={w} height={3.4} rx={1.7} fill="#ffffff" opacity={0.07} />
      <circle cx={x + 7} cy={y + 8} r={2} fill="#4a4a44" />
      <circle cx={x + 7} cy={y + 8} r={0.9} fill="#2a2a26" />
    </g>
  )
}

export function ArduinoBoard() {
  const topPins = ARDUINO_PINS.slice(0, 18)
  const powerPins = ARDUINO_PINS.slice(18, 25)
  const analogPins = ARDUINO_PINS.slice(25)

  return (
    <g>
      <defs>
        <linearGradient id="ard-pcb" x1="0" y1="0" x2="0.25" y2="1">
          <stop offset="0%" stopColor="#19b6b9" />
          <stop offset="42%" stopColor="#0f9aa0" />
          <stop offset="100%" stopColor="#0a7c86" />
        </linearGradient>
        <linearGradient id="ard-pcb-edge" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#0a7d85" stopOpacity="0" />
          <stop offset="100%" stopColor="#053e45" stopOpacity="0.55" />
        </linearGradient>
        <linearGradient id="ard-sheen" x1="0" y1="0" x2="0.6" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.12" />
          <stop offset="40%" stopColor="#ffffff" stopOpacity="0.02" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0.05" />
        </linearGradient>
        <linearGradient id="ard-usb" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#eaeae3" />
          <stop offset="30%" stopColor="#cdcdc5" />
          <stop offset="62%" stopColor="#b2b2aa" />
          <stop offset="88%" stopColor="#96968e" />
          <stop offset="100%" stopColor="#7d7d76" />
        </linearGradient>
        <linearGradient id="ard-metal" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#e8e8e1" />
          <stop offset="45%" stopColor="#c2c2ba" />
          <stop offset="100%" stopColor="#94948c" />
        </linearGradient>
        <linearGradient id="ard-gold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#f1dc9a" />
          <stop offset="50%" stopColor="#d8bb69" />
          <stop offset="100%" stopColor="#a98a42" />
        </linearGradient>
        <linearGradient id="ard-chip" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#2e2e2b" />
          <stop offset="55%" stopColor="#191918" />
          <stop offset="100%" stopColor="#0e0e0e" />
        </linearGradient>
        <linearGradient id="ard-jack" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#4a4a45" />
          <stop offset="45%" stopColor="#242422" />
          <stop offset="100%" stopColor="#111110" />
        </linearGradient>
        <linearGradient id="ard-header" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#2b2b29" />
          <stop offset="45%" stopColor="#1a1a19" />
          <stop offset="100%" stopColor="#111110" />
        </linearGradient>
        <radialGradient id="ard-cap-top" cx="32%" cy="26%" r="82%">
          <stop offset="0%" stopColor="#f7f7f2" />
          <stop offset="55%" stopColor="#d6d6ce" />
          <stop offset="100%" stopColor="#92928b" />
        </radialGradient>
      </defs>

      <g transform={`translate(${ARDUINO.x},${ARDUINO.y})`}>
        {/* board shadow and body */}
        <rect x={3} y={9} width={ARDUINO.w} height={ARDUINO.h} rx={12} fill="#2a2418" opacity={0.13} />
        <rect width={ARDUINO.w} height={ARDUINO.h} rx={10} fill="url(#ard-pcb)" />
        <rect width={ARDUINO.w} height={ARDUINO.h} rx={10} fill="url(#ard-sheen)" />
        <rect y={ARDUINO.h - 14} width={ARDUINO.w} height={14} rx={7} fill="url(#ard-pcb-edge)" />
        <rect
          x={0.6}
          y={0.6}
          width={ARDUINO.w - 1.2}
          height={ARDUINO.h - 1.2}
          rx={9.6}
          fill="none"
          stroke="#ffffff"
          strokeOpacity={0.18}
          strokeWidth={1.2}
        />

        {/* mounting holes */}
        {[
          [14, 14],
          [398, 14],
          [14, 306],
          [398, 306],
        ].map(([x, y]) => (
          <g key={`mh-${x}-${y}`}>
            <circle cx={x} cy={y} r={6} fill="#0a6a71" />
            <circle cx={x} cy={y} r={5.4} fill="none" stroke="#c9a74e" strokeOpacity={0.5} strokeWidth={0.9} />
            <circle cx={x} cy={y} r={2.7} fill="#053a40" />
          </g>
        ))}

        {/* ---- USB socket ---- */}
        <g>
          <rect x={-6} y={41} width={89} height={45} rx={3} fill="#2a2418" opacity={0.14} />
          <rect x={-6} y={40} width={88} height={46} rx={3} fill="url(#ard-usb)" stroke="#7d7d76" strokeWidth={0.9} />
          <rect x={-6} y={40} width={88} height={4} rx={2} fill="#ffffff" opacity={0.45} />
          <rect x={16} y={46} width={50} height={34} rx={1.5} fill="#9b9b93" opacity={0.42} />
          <rect x={-7} y={47} width={12} height={32} rx={1} fill="#31312e" />
          <rect x={-5.5} y={51} width={9} height={24} rx={0.8} fill="#0c0c0b" />
          <path d="M 14 41 V 85 M 64 41 V 85" stroke="#6f6f68" strokeWidth={0.55} opacity={0.5} />
          <rect x={78} y={44} width={7} height={7} rx={1} fill="url(#ard-gold)" opacity={0.5} />
          <rect x={78} y={75} width={7} height={7} rx={1} fill="url(#ard-gold)" opacity={0.5} />
        </g>

        {/* ---- barrel jack ---- */}
        <g>
          <rect x={-8} y={230} width={94} height={68} rx={6} fill="#2a2418" opacity={0.16} />
          <rect x={-8} y={232} width={92} height={64} rx={6} fill="url(#ard-jack)" />
          <rect x={-8} y={232} width={92} height={4} rx={2} fill="#ffffff" opacity={0.16} />
          <rect x={-9} y={244} width={30} height={40} rx={4} fill="#232321" />
          <circle cx={8} cy={264} r={11} fill="#080807" />
          <circle cx={8} cy={264} r={11} fill="none" stroke="#52524c" strokeWidth={1} />
          <circle cx={8} cy={264} r={4.2} fill="url(#ard-gold)" opacity={0.7} />
        </g>

        {/* ---- reset ---- */}
        <g>
          <rect x={45} y={103} width={28} height={28} rx={4} fill="#e9e4d7" stroke="#aca596" strokeWidth={0.9} />
          <rect x={45} y={103} width={28} height={10} rx={4} fill="#ffffff" opacity={0.55} />
          <circle cx={59} cy={117} r={7.2} fill="#c5c0b3" stroke="#a49e91" strokeWidth={0.8} />
          <circle cx={59} cy={115.5} r={5.4} fill="#dfdacd" />
        </g>

        {/* ---- ATmega328P ---- */}
        <Chip x={126} y={188} w={118} h={82} legs={14} legW={7} />
        <text x={186} y={230} textAnchor="middle" fontSize={6} fill="#a2a298" letterSpacing={0.3}>
          ATMEGA328P-PU
        </text>
        <text x={186} y={240} textAnchor="middle" fontSize={4} fill="#74746c" letterSpacing={0.6}>
          AU 1734
        </text>

        {/* ---- USB interface chip ---- */}
        <Chip x={296} y={92} w={30} h={30} legs={7} legW={4} />

        {/* ---- crystal ---- */}
        <rect x={110} y={152} width={38} height={15} rx={7} fill="url(#ard-metal)" stroke="#9a9a93" strokeWidth={0.7} />
        <rect x={115} y={154.5} width={28} height={4} rx={2} fill="#ffffff" opacity={0.45} />
        <rect x={118} y={167} width={2.4} height={6} fill="#b8b8b0" />
        <rect x={138} y={167} width={2.4} height={6} fill="#b8b8b0" />

        {/* ---- filter + storage capacitors ---- */}
        {[
          [162, 159, 5.4],
          [176, 159, 5.4],
        ].map(([cx, cy, r]) => (
          <g key={`c-${cx}`}>
            <circle cx={cx} cy={cy} r={r} fill="#cdc4ad" stroke="#a49b83" strokeWidth={0.6} />
            <circle cx={cx} cy={cy} r={r * 0.55} fill="none" stroke="#9a927c" strokeWidth={0.5} opacity={0.7} />
          </g>
        ))}
        {[
          [96, 190, 10],
          [96, 214, 10],
        ].map(([cx, cy, r]) => (
          <g key={`cap-${cy}`}>
            <circle cx={cx} cy={cy} r={r} fill="#cfcfc7" stroke="#8c8c85" strokeWidth={0.7} />
            <circle cx={cx} cy={cy} r={r * 0.84} fill="url(#ard-cap-top)" />
            <path
              d={`M ${cx - r + 1.4} ${cy - r * 0.6} a ${r * 0.92} ${r * 0.92} 0 0 1 0 ${r * 1.2}`}
              fill="none"
              stroke="#1d1d1b"
              strokeOpacity={0.5}
              strokeWidth={3}
            />
            <rect x={cx - 2.4} y={cy - r - 1.4} width={4.8} height={2.4} fill="url(#ard-metal)" />
          </g>
        ))}

        {/* ---- regulator + ICSP ---- */}
        <rect x={300} y={236} width={34} height={26} rx={2} fill="#1b1b19" />
        <rect x={303} y={240} width={28} height={7} rx={1} fill="#31312d" />
        {[304, 311, 318, 325].map((x) => (
          <rect key={`reg-${x}`} x={x} y={262} width={4} height={4} rx={0.6} fill="url(#ard-metal)" />
        ))}

        <g>
          <rect x={298} y={196} width={34} height={22} rx={1.6} fill="#171716" />
          {[0, 1, 2].map((i) => (
            <g key={`icsp-${i}`}>
              <circle cx={305 + i * 10} cy={202} r={2.7} fill="url(#ard-metal)" />
              <circle cx={305 + i * 10} cy={202} r={1.4} fill="#0a0a09" />
              <circle cx={305 + i * 10} cy={212} r={2.7} fill="url(#ard-metal)" />
              <circle cx={305 + i * 10} cy={212} r={1.4} fill="#0a0a09" />
            </g>
          ))}
        </g>

        {/* ---- status LEDs ---- */}
        <g>
          {[
            { y: 98, label: 'TX' },
            { y: 108, label: 'RX' },
            { y: 122, label: 'ON', colour: '#5fd07a' },
          ].map(({ y, label, colour }) => (
            <g key={label}>
              <circle cx={84} cy={y} r={4.6} fill={colour ?? '#e3c33f'} opacity={0.24} />
              <circle cx={84} cy={y} r={2.9} fill={colour ?? '#e3c33f'} />
              <text x={92} y={y + 2} fontSize={4.4} fill={SILK} opacity={0.65} letterSpacing={0.4}>
                {label}
              </text>
            </g>
          ))}
        </g>

        {/* ---- silkscreen ---- */}
        <text x={233} y={9} textAnchor="middle" fontSize={5.2} fill={SILK} opacity={0.5} letterSpacing={1.2}>
          DIGITAL (PWM ~)
        </text>
        <text x={155} y={280} fontSize={4.6} fill={SILK} opacity={0.42} letterSpacing={0.9}>
          POWER
        </text>
        <text x={288} y={280} fontSize={4.6} fill={SILK} opacity={0.42} letterSpacing={0.9}>
          ANALOG IN
        </text>

        <g opacity={0.9}>
          <path d="M148 114 a5.2 5.2 0 1 0 0 10.4 a5.2 5.2 0 1 0 0 -10.4" fill="none" stroke={SILK} strokeWidth={1.3} />
          <circle cx={148} cy={119.2} r={1.3} fill={SILK} />
          <text x={159} y={123} fontSize={11} fill={SILK} letterSpacing={1.5} fontWeight={500}>
            ARDUINO
          </text>
        </g>
        <text x={300} y={170} fontSize={19} fill={SILK} opacity={0.88} letterSpacing={2.2} fontWeight={600}>
          UNO
        </text>
        <text x={362} y={170} fontSize={5.5} fill={SILK} opacity={0.5} letterSpacing={0.6}>
          R3
        </text>

        {/* ---- headers ---- */}
        <g>
          {[
            [98, 15, 270],
            [103, 293, 104],
            [243, 293, 89],
          ].map(([x, y, w]) => (
            <g key={`hdr-${x}-${y}`}>
              <rect x={x} y={y + 1.2} width={w} height={14} rx={1.6} fill="#0b0b0a" opacity={0.28} />
              <rect x={x} y={y} width={w} height={14} rx={1.6} fill="url(#ard-header)" />
              <rect x={x} y={y} width={w} height={2} rx={1} fill="#6a6a62" opacity={0.45} />
            </g>
          ))}
        </g>

        {/* ---- pins ---- */}
        {topPins.map((p, i) => {
          const label = digitalLabel(p.id.slice(4))
          return (
            <g key={p.id}>
              <rect x={105 + i * 15 - 3.6} y={22 - 3.9} width={7.2} height={7.8} rx={0.9} fill="#131312" stroke="#3f3f39" strokeWidth={0.45} />
              <circle cx={105 + i * 15} cy={22} r={1.7} fill="#070707" />
              <text
                x={105 + i * 15}
                y={39}
                textAnchor="middle"
                fontSize={label.length > 3 ? 4.7 : 5.5}
                fill={SILK}
                opacity={0.85}
              >
                {label}
              </text>
            </g>
          )
        })}

        {powerPins.map((p, i) => {
          const name = p.id.slice(4)
          const label = BOTTOM_LABELS[name] ?? name
          return (
            <g key={p.id}>
              <rect x={110 + i * 15 - 3.6} y={300 - 3.9} width={7.2} height={7.8} rx={0.9} fill="#131312" stroke="#3f3f39" strokeWidth={0.45} />
              <circle cx={110 + i * 15} cy={300} r={1.7} fill="#070707" />
              <text
                x={110 + i * 15}
                y={290}
                textAnchor="middle"
                fontSize={label.length > 3 ? 4.4 : 5}
                fill={SILK}
                opacity={0.85}
              >
                {label}
              </text>
            </g>
          )
        })}

        {analogPins.map((p, i) => {
          const name = p.id.slice(4)
          return (
            <g key={p.id}>
              <rect x={250 + i * 15 - 3.6} y={300 - 3.9} width={7.2} height={7.8} rx={0.9} fill="#131312" stroke="#3f3f39" strokeWidth={0.45} />
              <circle cx={250 + i * 15} cy={300} r={1.7} fill="#070707" />
              <text x={250 + i * 15} y={290} textAnchor="middle" fontSize={5.4} fill={SILK} opacity={0.85}>
                {name}
              </text>
            </g>
          )
        })}
      </g>
    </g>
  )
}
