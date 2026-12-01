// A small, read-only render of a board: the same breadboard and parts the
// editor draws, scaled down to a card.

import { memo } from 'react'
import { ArduinoBoard } from './ArduinoBoard'
import { Breadboard } from './Breadboard'
import { Button, Ldr, Led, Pot, Resistor, Wire } from './Parts'
import { SCENE } from '../lib/geometry'
import type { Part } from '../lib/circuit'

const ignore = () => {}

export const BoardThumb = memo(function BoardThumb({ parts }: { parts: Part[] }) {
  return (
    <svg
      className="thumb-svg"
      viewBox={`0 0 ${SCENE.w} ${SCENE.h}`}
      preserveAspectRatio="xMidYMid meet"
      aria-hidden
      focusable="false"
    >
      <Breadboard />
      <ArduinoBoard />

      {parts
        .filter((part) => part.kind === 'wire')
        .map((part, lane) => (
          <Wire key={part.id} part={part as Extract<Part, { kind: 'wire' }>} lane={lane} onLoad={ignore} />
        ))}

      {parts
        .filter((part) => part.kind === 'resistor')
        .map((part) => (
          <Resistor key={part.id} part={part as Extract<Part, { kind: 'resistor' }>} onLoad={ignore} />
        ))}

      {parts
        .filter((part) => part.kind === 'led')
        .map((part) => (
          <Led
            key={part.id}
            part={part as Extract<Part, { kind: 'led' }>}
            brightness={0}
            onLoad={ignore}
          />
        ))}

      {parts
        .filter((part) => part.kind === 'ldr')
        .map((part) => (
          <Ldr key={part.id} part={part as Extract<Part, { kind: 'ldr' }>} onLoad={ignore} />
        ))}

      {parts
        .filter((part) => part.kind === 'pot')
        .map((part) => (
          <Pot key={part.id} part={part as Extract<Part, { kind: 'pot' }>} onLoad={ignore} onTurn={ignore} />
        ))}

      {parts
        .filter((part) => part.kind === 'button')
        .map((part) => (
          <Button key={part.id} part={part as Extract<Part, { kind: 'button' }>} onPress={ignore} />
        ))}
    </svg>
  )
})
