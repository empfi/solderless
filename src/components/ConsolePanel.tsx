import { useEffect, useState, type FormEvent } from 'react'
import { CornerDownLeft } from 'lucide-react'
import type { ConsoleLine } from '../lib/sketch'

type Props = {
  lines: ConsoleLine[]
  onClear: () => void
  height: number
  onSend: (text: string) => void
  running: boolean
  baud: number
  onBaud: (baud: number) => void
  /** What the sketch passed to Serial.begin(), once it runs. */
  sketchBaud: number | null
}

const BAUDS = [300, 1200, 2400, 4800, 9600, 19200, 38400, 57600, 115200]

const pad = (value: number) => (value < 10 ? `0${value}` : String(value))

function stamp(at: number): string {
  if (!Number.isFinite(at)) return ''
  const date = new Date(at)
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

export function ConsolePanel({
  lines,
  onClear,
  height,
  onSend,
  running,
  baud,
  onBaud,
  sketchBaud,
}: Props) {
  const [draft, setDraft] = useState('')
  // The console is the default: notices and errors matter before output does.
  const [tab, setTab] = useState<'serial' | 'console'>('console')
  const [seen, setSeen] = useState({ serial: 0, console: 0 })
  // Keep the newest line in view while it pours in, or hold still to read.
  const [follow, setFollow] = useState(true)

  const serialLines = lines.filter((line) => line.kind === 'serial')
  const consoleLines = lines.filter((line) => line.kind !== 'serial')
  const unread = {
    serial: serialLines.filter((line) => line.id > seen.serial).length,
    console: consoleLines.filter((line) => line.id > seen.console).length,
  }

  useEffect(() => {
    // A sketch that will not compile is worth seeing without hunting for it.
    if (lines[lines.length - 1]?.kind === 'error') setTab('console')
  }, [lines])

  useEffect(() => {
    if (!follow) return
    const body = document.getElementById('console-body')
    if (body) body.scrollTop = body.scrollHeight
  }, [follow, lines, tab])

  // What is on screen is read; the tab you are not looking at keeps counting.
  useEffect(() => {
    setSeen((current) => {
      const newest = lines.reduce((max, line) => {
        const mine = tab === 'serial' ? line.kind === 'serial' : line.kind !== 'serial'
        return mine && line.id > max ? line.id : max
      }, 0)
      const last = tab === 'serial' ? current.serial : current.console
      if (newest <= last) return current
      return { ...current, [tab]: newest }
    })
  }, [tab, lines])

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!running || draft === '') return
    // A line, the way the monitor's "newline" setting sends it.
    onSend(`${draft}\n`)
    setDraft('')
  }

  const shown = lines.filter((line) => (tab === 'serial' ? line.kind === 'serial' : line.kind !== 'serial'))
  const mismatch = sketchBaud !== null && sketchBaud !== baud

  return (
    <section className="console" style={{ height }}>
      <div className="console-head">
        <div className="console-tabs" role="tablist" aria-label="Serial monitor and console">
          <button
            role="tab"
            aria-selected={tab === 'serial'}
            aria-label={unread.serial > 0 ? `Serial monitor, ${unread.serial} new` : undefined}
            className={tab === 'serial' ? 'on' : ''}
            onClick={() => setTab('serial')}
          >
            Serial monitor
            {unread.serial > 0 && (
              <span className="tab-badge" title={`${unread.serial} new line${unread.serial === 1 ? '' : 's'}`}>
                {unread.serial > 99 ? '99+' : unread.serial}
              </span>
            )}
          </button>
          <button
            role="tab"
            aria-selected={tab === 'console'}
            aria-label={unread.console > 0 ? `Console, ${unread.console} new` : undefined}
            className={tab === 'console' ? 'on' : ''}
            onClick={() => setTab('console')}
          >
            Console
            {unread.console > 0 && (
              <span className="tab-badge" title={`${unread.console} new line${unread.console === 1 ? '' : 's'}`}>
                {unread.console > 99 ? '99+' : unread.console}
              </span>
            )}
          </button>
        </div>
        <div className="console-tools">
          <label className="console-follow">
            <input
              type="checkbox"
              checked={follow}
              onChange={(event) => setFollow(event.target.checked)}
            />
            Auto-scroll
          </label>
          <button className="link" onClick={onClear} disabled={lines.length === 0}>
            Clear
          </button>
        </div>
      </div>

      <div className="console-body" id="console-body">
        {shown.length === 0 ? (
          <p className="console-empty">
            {tab === 'serial'
              ? 'Printed by Serial.print() and Serial.println().'
              : 'Sketch errors and notices show up here.'}
          </p>
        ) : (
          shown.map((line) => (
            <p key={line.id} className={`console-line ${line.kind}`}>
              <span className="console-time">{stamp(line.at)}</span>
              {line.text}
            </p>
          ))
        )}
        {tab === 'serial' && mismatch && (
          <p className="console-line info">
            The sketch opened the port at {sketchBaud} baud - set the monitor to {sketchBaud}.
          </p>
        )}
      </div>

      {tab === 'serial' && (
        <form className="serial-send" onSubmit={submit}>
          <input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder={running ? 'Type a line to send to the sketch' : 'Run the sketch to send it data'}
            aria-label="Send to the sketch"
            disabled={!running}
          />
          <select
            className={mismatch ? 'baud warn' : 'baud'}
            value={baud}
            onChange={(event) => onBaud(Number(event.target.value))}
            aria-label="Monitor baud rate"
            title={mismatch ? `The sketch uses ${sketchBaud} baud` : 'Baud rate of the serial monitor'}
          >
            {BAUDS.map((rate) => (
              <option key={rate} value={rate}>
                {rate} baud
              </option>
            ))}
          </select>
          <button type="submit" className="link" disabled={!running || draft === ''}>
            <CornerDownLeft size={12} strokeWidth={2} aria-hidden />
            Send
          </button>
        </form>
      )}
    </section>
  )
}
