import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { EditorPane } from './components/EditorPane'
import { ConsolePanel } from './components/ConsolePanel'
import { BrandMark } from './components/BrandMark'
import { Toasts, useToasts } from './components/Toasts'
import { Home } from './components/Home'
import { galleryPath, sharedId, useRoute } from './lib/router'
import { fetchSketch, mySketchIds } from './lib/gallery'
import { PublishDialog } from './components/PublishDialog'
import { Button } from './components/ui/Button'
import { Workbench } from './components/Workbench'
import { solveCircuit, type Part, type PinStates } from './lib/circuit'
import { DEFAULT_PARTS, saveParts, savedParts } from './lib/scene'
import {
  boardTitle,
  ensureLibrary,
  newLocal,
  readCurrentId,
  savedLibrary,
  sketchTitle,
  writeCurrentId,
  writeLibrary,
  type LocalSketch,
} from './lib/library'
import { parseSetup, saveSetupFile } from './lib/setup'
import { Download, Play, Save, Square, Upload } from 'lucide-react'
import { Show, SignInButton, UserButton, useAuth } from '@clerk/react'
import { Menu } from './components/ui/Menu'
import {
  MAX_SAVES,
  createSave,
  deleteSave,
  fetchSave,
  listSaves,
  readCloudId,
  updateSave,
  writeCloudId,
  type CloudSave,
} from './lib/saves'
import {
  DEFAULT_SKETCH,
  SketchRunner,
  compileSketch,
  saveSketch,
  savedSketch,
  type ConsoleKind,
  type ConsoleLine,
} from './lib/sketch'

type Status = 'ready' | 'running' | 'error'

const CONSOLE_KEY = 'breadboard.console'
const CONSOLE_DEFAULT = 118

function savedConsoleHeight(): number {
  try {
    const saved = Number(localStorage.getItem(CONSOLE_KEY))
    return Number.isFinite(saved) && saved >= 72 ? Math.round(saved) : CONSOLE_DEFAULT
  } catch {
    return CONSOLE_DEFAULT
  }
}

export default function App() {
  const [sketch, setSketch] = useState(() => savedSketch() ?? DEFAULT_SKETCH)
  const [parts, setParts] = useState<Part[]>(() => savedParts() ?? DEFAULT_PARTS)
  const partsRef = useRef<Part[]>(parts)
  const history = useRef<Part[][]>([])
  const [undoDepth, setUndoDepth] = useState(0)
  const [pins, setPins] = useState<PinStates>({})
  const [lines, setLines] = useState<ConsoleLine[]>([])
  const [status, setStatus] = useState<Status>('ready')
  const [consoleHeight, setConsoleHeight] = useState(savedConsoleHeight)
  const [baud, setBaud] = useState(9600)
  const [sketchBaud, setSketchBaud] = useState<number | null>(null)
  const { path, navigate } = useRoute()
  const view = path === '/editor' ? 'editor' : 'home'
  const [publishOpen, setPublishOpen] = useState(false)
  const { toasts, notify, dismiss } = useToasts()
  const { getToken, isSignedIn } = useAuth()
  const [cloud, setCloud] = useState<CloudSave[] | null>(null)
  const [cloudLimit, setCloudLimit] = useState(MAX_SAVES)
  // The gallery listings this account owns, so a copy of one can be linked
  // back to it and published as an update rather than a second listing.
  const [myListings, setMyListings] = useState<Set<string>>(new Set())
  const [cloudId, setCloudId] = useState<string | null>(() => readCloudId())
  const [saving, setSaving] = useState(false)
  const savingRef = useRef(false)
  // A board that is still loading should not start a second copy of itself
  // when the card is clicked again.
  const openingRef = useRef(new Set<string>())
  const [library, setLibrary] = useState<LocalSketch[]>(() => ensureLibrary(sketch, parts))
  const [currentId, setCurrentId] = useState<string>(() => {
    const saved = readCurrentId()
    return library.some((entry) => entry.id === saved) ? (saved as string) : library[0].id
  })
  const paneRef = useRef<HTMLElement | null>(null)
  const [problem, setProblem] = useState<{
    line: number
    message: string
    /** The exact text the problem was found in. */
    source: string
  } | null>(null)

  /** Drag the strip above the console; the editor keeps at least 180px. */
  const startResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return
    const handle = event.currentTarget
    const pane = paneRef.current
    if (!pane) return
    event.preventDefault()
    const startY = event.clientY
    const startHeight = consoleHeight
    const most = Math.max(72, pane.clientHeight - 180)
    const onMove = (move: PointerEvent) => {
      const next = startHeight - (move.clientY - startY)
      setConsoleHeight(Math.round(Math.min(Math.max(next, 72), most)))
    }
    const onUp = () => {
      handle.removeEventListener('pointermove', onMove)
      handle.removeEventListener('pointerup', onUp)
      handle.removeEventListener('pointercancel', onUp)
    }
    handle.setPointerCapture(event.pointerId)
    handle.addEventListener('pointermove', onMove)
    handle.addEventListener('pointerup', onUp)
    handle.addEventListener('pointercancel', onUp)
  }

  const runnerRef = useRef<SketchRunner | null>(null)
  const lineId = useRef(0)
  const serialBuffer = useRef('')
  // Bytes typed into the serial monitor, waiting for Serial.read().
  const serialIn = useRef('')
  const fileRef = useRef<HTMLInputElement | null>(null)

  const sim = useMemo(() => solveCircuit(parts, pins), [parts, pins])
  // The running sketch reads the board through this: digitalRead/analogRead
  // need the settled voltages without waiting for a render.
  const simRef = useRef(sim)
  simRef.current = sim

  // A sketch reads the board with the pins it has set itself. Going through the
  // rendered pins would make pinMode(INPUT_PULLUP) on one line and digitalRead
  // on the next disagree for a frame, so the pin read floating at 0 V.
  const liveSolve = useRef<{ parts: Part[]; version: number; volts: Record<string, number> } | null>(null)
  const readVolts = useCallback((name: string) => {
    const runner = runnerRef.current
    if (!runner) return simRef.current.pinVolts[name] ?? 0
    const cached = liveSolve.current
    if (!cached || cached.parts !== partsRef.current || cached.version !== runner.pinStateVersion) {
      const solved = solveCircuit(partsRef.current, runner.pinStates)
      liveSolve.current = { parts: partsRef.current, version: runner.pinStateVersion, volts: solved.pinVolts }
      return solved.pinVolts[name] ?? 0
    }
    return cached.volts[name] ?? 0
  }, [])

  const updateParts = useCallback((next: Part[], record = true) => {
    if (record) history.current = [...history.current.slice(-24), partsRef.current]
    partsRef.current = next
    setUndoDepth(history.current.length)
    setParts(next)
  }, [])

  const undo = useCallback(() => {
    const previous = history.current.pop()
    if (!previous) return
    partsRef.current = previous
    setUndoDepth(history.current.length)
    setParts(previous)
  }, [])

  useEffect(() => {
    saveSketch(sketch)
  }, [sketch])

  useEffect(() => {
    saveParts(parts)
  }, [parts])

  useEffect(() => {
    try {
      localStorage.setItem(CONSOLE_KEY, String(consoleHeight))
    } catch {
      /* a browser with no storage just starts at the default */
    }
  }, [consoleHeight])

  // The board in the editor is the working copy of the current local sketch,
  // so every edit lands in the library as well. A board opened from the
  // gallery is only a draft until the first of those edits.
  useEffect(() => {
    setLibrary((prev) => {
      const next = prev.map((entry) => {
        if (entry.id !== currentId) return entry
        const touched =
          entry.draft === true &&
          (entry.sketch !== sketch || JSON.stringify(entry.parts) !== JSON.stringify(parts))
        return {
          ...entry,
          sketch,
          parts,
          title: sketchTitle(sketch),
          updatedAt: Date.now(),
          draft: touched ? false : entry.draft,
        }
      })
      writeLibrary(next)
      return next
    })
  }, [currentId, parts, sketch])

  useEffect(() => {
    writeCurrentId(currentId)
  }, [currentId])

  // A sketch printing in a loop makes thousands of lines a second. Queueing
  // them and committing the batch a few times a second keeps the editor and the
  // board from re-rendering at that rate.
  const pendingLines = useRef<ConsoleLine[]>([])
  const lineTimer = useRef<number | null>(null)

  const flushLines = useCallback(() => {
    if (lineTimer.current !== null) {
      window.clearTimeout(lineTimer.current)
      lineTimer.current = null
    }
    const batch = pendingLines.current
    if (!batch.length) return
    pendingLines.current = []
    setLines((prev) => [...prev, ...batch].slice(-160))
  }, [])

  const pushLine = useCallback(
    (kind: ConsoleKind, text: string) => {
      lineId.current += 1
      pendingLines.current.push({ id: lineId.current, kind, text, at: Date.now() })
      // Only the tail is ever shown, so a flood cannot grow the queue.
      if (pendingLines.current.length > 320) pendingLines.current = pendingLines.current.slice(-160)
      if (lineTimer.current === null) lineTimer.current = window.setTimeout(flushLines, 60)
    },
    [flushLines],
  )

  const clearLines = useCallback(() => {
    pendingLines.current = []
    if (lineTimer.current !== null) {
      window.clearTimeout(lineTimer.current)
      lineTimer.current = null
    }
    setLines([])
  }, [])

  const handleSerial = useCallback(
    (text: string) => {
      serialBuffer.current += text
      const chunks = serialBuffer.current.split('\n')
      serialBuffer.current = chunks.pop() ?? ''
      for (const chunk of chunks) pushLine('serial', chunk)
    },
    [pushLine],
  )

  /** Typed into the serial monitor; the sketch reads it byte by byte. */
  const sendSerial = useCallback((text: string) => {
    serialIn.current += text
  }, [])

  const stop = useCallback(() => {
    flushLines()
    runnerRef.current?.stop()
    runnerRef.current = null
    serialBuffer.current = ''
    serialIn.current = ''
    liveSolve.current = null
    setPins({})
    setSketchBaud(null)
    setStatus('ready')
  }, [flushLines])

  const start = useCallback(() => {
    flushLines()
    runnerRef.current?.stop()
    runnerRef.current = null
    serialBuffer.current = ''
    serialIn.current = ''
    liveSolve.current = null
    setPins({})
    setSketchBaud(null)

    const result = compileSketch(sketch)
    if (result.error) {
      pushLine('error', result.line ? `Line ${result.line}: ${result.error}` : result.error)
      setProblem(result.line ? { line: result.line, message: result.error, source: sketch } : null)
      setStatus('error')
      return
    }
    setProblem(null)

    const runner = new SketchRunner({
      onPins: setPins,
      onSerial: handleSerial,
      onNotice: (text) => pushLine('info', text),
      onBaud: setSketchBaud,
      readVolts,
      availableSerial: () => serialIn.current.length,
      readSerial: () => {
        if (!serialIn.current) return -1
        const code = serialIn.current.charCodeAt(0)
        serialIn.current = serialIn.current.slice(1)
        return code
      },
    })
    runnerRef.current = runner
    setStatus('running')

    runner
      .run(result.code)
      .then(() => {
        if (runnerRef.current === runner) {
          runnerRef.current = null
          setStatus('ready')
        }
      })
      .catch((error: unknown) => {
        if (runner.cancelled) return
        runner.stop()
        if (runnerRef.current === runner) runnerRef.current = null
        pushLine('error', error instanceof Error ? error.message : String(error))
        setStatus('error')
      })
  }, [flushLines, handleSerial, pushLine, readVolts, sketch])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
        event.preventDefault()
        start()
        return
      }
      if ((event.metaKey || event.ctrlKey) && !event.shiftKey && event.key.toLowerCase() === 'z') {
        const target = event.target
        if (
          target instanceof HTMLElement &&
          (target.closest('.monaco-editor') || target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')
        )
          return
        event.preventDefault()
        undo()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [start, undo])

  useEffect(() => {
    return () => {
      runnerRef.current?.stop()
    }
  }, [])

  const exportSetup = useCallback(() => {
    saveSetupFile(sketch, parts)
    const text = `Exported ${parts.length} part${parts.length === 1 ? '' : 's'} and the sketch as a file.`
    pushLine('success', text)
    notify('success', text)
  }, [notify, parts, pushLine, sketch])

  const loadSetup = useCallback(
    (next: { sketch: string; parts: Part[] }) => {
      runnerRef.current?.stop()
      runnerRef.current = null
      serialBuffer.current = ''
      serialIn.current = ''
      setPins({})
      setStatus('ready')
      setProblem(null)
      // A loaded setup is a fresh workspace, so old board history does not
      // belong on its undo stack.
      history.current = []
      setUndoDepth(0)
      partsRef.current = next.parts
      setParts(next.parts)
      setSketch(next.sketch)
    },
    [],
  )

  /** Leaving a board opened from the gallery untouched leaves no draft behind. */
  const dropDrafts = useCallback((keep?: string) => {
    setLibrary((prev) => {
      const next = prev.filter((entry) => !entry.draft || entry.id === keep)
      if (next.length === prev.length) return prev
      writeLibrary(next)
      return next
    })
  }, [])

  /**
   * A board someone published: it opens as a draft of your own, so viewing one
   * never overwrites the work saved on this device. It joins your sketches
   * only once you change its code or its board.
   */
  const openFromGallery = useCallback(
    (next: { title: string; sketch: string; parts: Part[] }, source?: string) => {
      const listingId = source?.startsWith('s/') ? source.slice(2) : null
      // A listing that was published from a board you still have opens that
      // board, instead of a second copy of it landing in "Your sketches".
      const same = (entry: LocalSketch) =>
        entry.source === source || (listingId !== null && entry.publishedId === listingId)
      const existing = source
        ? (savedLibrary().find(same) ?? library.find(same))
        : undefined
      dropDrafts(existing?.id)
      if (existing) {
        // It opens as it was left, with its account link, so the gallery copy
        // does not replace the working copy of an account board.
        loadSetup({ sketch: existing.sketch, parts: existing.parts })
        setCurrentId(existing.id)
        const saved = existing.source?.startsWith('cloud/') ? existing.source.slice(6) : null
        setCloudId(saved)
        writeCloudId(saved)
      } else {
        // It keeps the listing's name, so a copy of "Blink" is called Blink
        // even when the sketch's own first comment says something else.
        const copy = {
          ...newLocal(next.sketch, next.parts, source),
          name: next.title,
          draft: true,
          // A copy of a listing of your own is that listing, so editing it and
          // publishing updates the gallery instead of adding a second one.
          ...(listingId && myListings.has(listingId) ? { publishedId: listingId } : {}),
        }
        setLibrary((prev) => {
          const list = [copy, ...prev]
          writeLibrary(list)
          return list
        })
        setCurrentId(copy.id)
        setCloudId(null)
        writeCloudId(null)
        loadSetup(next)
        pushLine('success', `Opened “${next.title}” - it joins your sketches once you change it.`)
      }
      // A shared link becomes the editor in place, so Back leaves the board.
      navigate('/editor', Boolean(source))
    },
    [dropDrafts, library, loadSetup, myListings, navigate, pushLine],
  )

  const openLocal = useCallback(
    (id: string, cloud: string | null = null) => {
      const entry = library.find((item) => item.id === id) ?? savedLibrary().find((item) => item.id === id)
      if (!entry) return
      dropDrafts(id)
      loadSetup({ sketch: entry.sketch, parts: entry.parts })
      setCurrentId(id)
      setCloudId(cloud)
      writeCloudId(cloud)
      navigate('/editor')
    },
    [dropDrafts, library, loadSetup, navigate],
  )

  const unlinkPublished = useCallback(() => {
    setLibrary((prev) => {
      const next = prev.map((entry) => {
        if (entry.id !== currentId || !entry.publishedId) return entry
        const copy = { ...entry }
        delete copy.publishedId
        return copy
      })
      writeLibrary(next)
      return next
    })
  }, [currentId])

  const dropListing = useCallback((id: string) => {
    setMyListings((prev) => {
      if (!prev.has(id)) return prev
      const next = new Set(prev)
      next.delete(id)
      return next
    })
  }, [])

  const removeLocal = useCallback(
    (id: string) => {
      const remaining = library.filter((entry) => entry.id !== id)
      setLibrary(() => {
        writeLibrary(remaining)
        return remaining
      })
      if (id !== currentId) return
      const next =
        remaining.find((entry) => !entry.draft && !entry.source?.startsWith('cloud/')) ??
        remaining[0]
      if (!next) {
        // Nothing left to show but the editor still needs a board: a draft, so
        // an untouched starter does not reappear as a card.
        const fresh = { ...newLocal(DEFAULT_SKETCH, DEFAULT_PARTS), draft: true }
        setLibrary((prev) => {
          const list = [fresh, ...prev]
          writeLibrary(list)
          return list
        })
        setCurrentId(fresh.id)
        setCloudId(null)
        writeCloudId(null)
        loadSetup({ sketch: DEFAULT_SKETCH, parts: DEFAULT_PARTS })
        return
      }
      setCurrentId(next.id)
      const cloudSource = next.source?.startsWith('cloud/') ? next.source.slice(6) : null
      setCloudId(cloudSource)
      writeCloudId(cloudSource)
      loadSetup({ sketch: next.sketch, parts: next.parts })
    },
    [currentId, library, loadSetup],
  )

  const refreshCloud = useCallback(async () => {
    if (!getToken) {
      setCloud([])
      setMyListings(new Set())
      return
    }
    try {
      const token = await getToken()
      if (!token) {
        setCloud([])
        setMyListings(new Set())
        return
      }
      const list = await listSaves(token)
      setCloud(list.saves)
      setCloudLimit(list.limit)
      try {
        setMyListings(new Set(await mySketchIds(token)))
      } catch {
        // The gallery still works without knowing which listings are yours.
      }
    } catch {
      // Offline or signed out: the boards on this device still work.
      setCloud([])
      setMyListings(new Set())
    }
  }, [getToken])

  useEffect(() => {
    void refreshCloud()
  }, [refreshCloud, isSignedIn])

  const renameLocal = useCallback((id: string, name: string) => {
    const clean = name.trim()
    if (!clean) return
    setLibrary((prev) => {
      const next = prev.map((entry) => (entry.id === id ? { ...entry, name: clean } : entry))
      writeLibrary(next)
      return next
    })
  }, [])

  /** An account board's name lives on the server; its board and code stay put. */
  const renameCloud = useCallback(
    async (id: string, name: string, quiet = false) => {
      const clean = name.trim()
      if (!clean) return
      try {
        const token = await getToken?.()
        if (!token) throw new Error('sign in to rename a board in your account')
        const board = await fetchSave(id, token)
        await updateSave({ id, title: clean, sketch: board.sketch, parts: board.parts, token })
        // The working copy keeps the name too, so the next Save does not bring
        // the old one back from the sketch's first comment.
        setLibrary((prev) => {
          const next = prev.map((entry) =>
            entry.source === `cloud/${id}` ? { ...entry, name: clean } : entry,
          )
          writeLibrary(next)
          return next
        })
        await refreshCloud()
        if (!quiet) notify('success', `Renamed to “${clean}”.`)
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        pushLine('error', message)
        notify('error', `Could not rename that board - ${message}`)
      }
    },
    [getToken, notify, pushLine, refreshCloud],
  )

  const saveToAccount = useCallback(async () => {
    if (!getToken || savingRef.current) return
    savingRef.current = true
    setSaving(true)
    const working = library.find((entry) => entry.id === currentId)
    const title = working?.name ?? sketchTitle(sketch)
    try {
      const token = await getToken()
      if (!token) throw new Error('sign in to save boards in your account')
      let id = cloudId
      if (id) {
        await updateSave({ id, title, sketch, parts, token })
      } else {
        id = (await createSave({ title, sketch, parts, token })).id
        setCloudId(id)
        writeCloudId(id)
      }
      // The board on screen is that account board from now on, so the next Save
      // edits it and "Your sketches" shows the account board alone instead of a
      // local copy of it beside the one it was saved as.
      const cloudSource = `cloud/${id}`
      setLibrary((prev) => {
        const next = prev.map((entry) =>
          entry.id === currentId ? { ...entry, source: cloudSource, draft: false } : entry,
        )
        writeLibrary(next)
        return next
      })
      await refreshCloud()
      const done = `Saved “${title}” to your account.`
      pushLine('success', done)
      notify('success', done)
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      pushLine('error', message)
      notify('error', `Could not save to your account - ${message}`)
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }, [cloudId, currentId, getToken, library, parts, pushLine, refreshCloud, sketch])

  const openCloud = useCallback(
    async (id: string) => {
      const source = `cloud/${id}`
      const known =
        savedLibrary().find((item) => item.source === source) ??
        library.find((item) => item.source === source)
      if (known) {
        // The board is already on this device: open it as it was left, so work
        // that has not been saved back to the account keeps its edits.
        openLocal(known.id, id)
        return
      }
      // One click, one copy: a second click while the board is loading joins
      // the first instead of adding another card with the same board.
      if (openingRef.current.has(id)) return
      openingRef.current.add(id)
      try {
        let entry
        try {
          const token = await getToken?.()
          if (!token) throw new Error('sign in to open a board from your account')
          entry = await fetchSave(id, token)
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error)
          pushLine('error', message)
          notify('error', `Could not open that board - ${message}`)
          return
        }
        dropDrafts()
        const copy = { ...newLocal(entry.sketch, entry.parts, source), title: entry.title }
        setLibrary((prev) => {
          if (prev.some((item) => item.source === source)) return prev
          const list = [copy, ...prev]
          writeLibrary(list)
          return list
        })
        setCurrentId(copy.id)
        setCloudId(id)
        writeCloudId(id)
        loadSetup({ sketch: entry.sketch, parts: entry.parts })
        navigate('/editor')
      } finally {
        openingRef.current.delete(id)
      }
    },
    [dropDrafts, getToken, library, loadSetup, navigate, notify, openLocal, pushLine],
  )

  const removeCloud = useCallback(
    async (id: string) => {
      try {
        const token = await getToken?.()
        if (!token) throw new Error('sign in to change your account')
        await deleteSave(id, token)
        if (cloudId === id) {
          setCloudId(null)
          writeCloudId(null)
        }
        const working = library.find((entry) => entry.source === `cloud/${id}`)
        if (working) {
          setLibrary((prev) => {
            const list = prev.filter((entry) => entry.id !== working.id)
            writeLibrary(list)
            return list
          })
          if (working.id === currentId) {
            // Keep the board that is on screen rather than losing it with the row.
            const fresh = newLocal(sketch, parts)
            setLibrary((prev) => {
              const list = [fresh, ...prev]
              writeLibrary(list)
              return list
            })
            setCurrentId(fresh.id)
          }
        }
        await refreshCloud()
        pushLine('success', 'Removed that board from your account.')
        notify('success', 'Removed that board from your account.')
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        pushLine('error', message)
        notify('error', `Could not remove that board - ${message}`)
      }
    },
    [cloudId, currentId, getToken, library, notify, parts, pushLine, refreshCloud, sketch],
  )

  useEffect(() => {
    if (path !== '/' && path !== '/editor' && !sharedId(path)) navigate('/', true)
  }, [navigate, path])

  // Closing the editor for the gallery closes its console with it: the board
  // stops, so nothing keeps printing behind the gallery, and the next board
  // starts without the last one's history and unread badge.
  useEffect(() => {
    if (path === '/editor') return
    stop()
    clearLines()
  }, [clearLines, path, stop])

  const openedShare = useRef<string | null>(null)
  useEffect(() => {
    const id = sharedId(path)
    if (!id) {
      openedShare.current = null
      return
    }
    // An older /s/<id> link moves to the address boards are shared with.
    if (path !== galleryPath(id)) {
      navigate(galleryPath(id), true)
      return
    }
    if (openedShare.current === id) return
    openedShare.current = id
    // Copies are remembered on this device by `s/<id>`; that key is storage,
    // not a path anyone visits.
    const known =
      savedLibrary().find((entry) => entry.source === `s/${id}`) ??
      library.find((entry) => entry.source === `s/${id}`)
    if (known) {
      openFromGallery({ title: boardTitle(known), sketch: known.sketch, parts: known.parts }, `s/${id}`)
      return
    }
    fetchSketch(id)
      .then((shared) => {
        openFromGallery({ title: shared.title, sketch: shared.sketch, parts: shared.parts }, `s/${id}`)
      })
      .catch((err: unknown) => {
        pushLine('error', err instanceof Error ? err.message : String(err))
        navigate('/', true)
      })
  }, [library, navigate, openFromGallery, path, pushLine])

  const importSetup = useCallback(
    async (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0]
      // Let the same file be chosen again next time.
      event.target.value = ''
      if (!file) return
      try {
        const result = parseSetup(await file.text())
        if ('error' in result) {
          pushLine('error', `Import failed - ${result.error}`)
          notify('error', `Import failed - ${result.error}`)
          return
        }
        // The file replaces the board on screen, so an account board keeps its
        // link and Save updates it rather than adding a second one beside it.
        loadSetup(result)
        const lines = result.sketch.split('\n').length
        const text = `Loaded ${file.name} - ${result.parts.length} part${result.parts.length === 1 ? '' : 's'} and ${lines} line${lines === 1 ? '' : 's'} of code.`
        pushLine('success', text)
        notify('success', text)
      } catch (error) {
        const message = `Import failed - ${error instanceof Error ? error.message : String(error)}`
        pushLine('error', message)
        notify('error', message)
      }
    },
    [loadSetup, notify, pushLine],
  )

  const currentEntry = library.find((entry) => entry.id === currentId)

  const brandMark = (
    <>
      <BrandMark className="brand-mark" />
      <div className="brand-text">
        <span className="brand-name">Solderless</span>
        <span className="brand-sub">Arduino Uno simulator</span>
      </div>
    </>
  )

  return (
    <div className="app">
      <header className="topbar">
        {view === 'editor' ? (
          <button
            className="brand brand-link"
            onClick={() => navigate('/')}
            title="Back to the gallery"
            aria-label="Solderless - back to the gallery"
          >
            {brandMark}
          </button>
        ) : (
          <div className="brand">{brandMark}</div>
        )}

        <div className="run-controls">
          {view === 'editor' && (
            <>
              <Menu
                label="Save"
                icon={<Save size={12} strokeWidth={2} aria-hidden />}
                items={[
                  {
                    label: cloudId ? 'Save changes to your account' : 'Save to your account',
                    hint: isSignedIn
                      ? `${cloud?.length ?? 0} of ${cloudLimit} boards used`
                      : 'sign in to keep boards in your account',
                    icon: <Save size={13} strokeWidth={1.9} aria-hidden />,
                    disabled: !isSignedIn || saving,
                    onSelect: () => void saveToAccount(),
                  },
                  {
                    label: 'Export a file',
                    hint: 'the board and the sketch, as JSON',
                    icon: <Download size={13} strokeWidth={1.9} aria-hidden />,
                    onSelect: exportSetup,
                  },
                  {
                    label: 'Import a file',
                    hint: 'replace this board with a file',
                    icon: <Upload size={13} strokeWidth={1.9} aria-hidden />,
                    onSelect: () => fileRef.current?.click(),
                  },
                ]}
              />
              <input
                ref={fileRef}
                className="file-input"
                type="file"
                accept=".json,application/json"
                onChange={importSetup}
                aria-label="Load a setup file"
              />
              {status === 'running' ? (
                <Button
                  onClick={stop}
                  icon={<Square size={10} strokeWidth={0} fill="currentColor" aria-hidden />}
                >
                  Stop
                </Button>
              ) : (
                <Button
                  variant="primary"
                  onClick={start}
                  title="Run sketch (Ctrl+Enter)"
                  icon={<Play size={12} strokeWidth={2.2} fill="currentColor" aria-hidden />}
                >
                  Run
                </Button>
              )}
              <Show when="signed-in">
                <Button
                  onClick={() => setPublishOpen(true)}
                  title={
                    currentEntry?.publishedId
                      ? 'Update the gallery listing for this board'
                      : 'Publish this board to the gallery'
                  }
                >
                  Publish
                </Button>
              </Show>
            </>
          )}
          <Show when="signed-out">
            <SignInButton mode="modal">
              <button className="btn ghost" title="Sign in to save and share boards">
                Sign in
              </button>
            </SignInButton>
          </Show>
          <Show when="signed-in">
            <UserButton
              appearance={{ variables: { colorPrimary: '#0e979d', borderRadius: '6px' } }}
            />
          </Show>
        </div>
      </header>

      {view === 'home' ? (
        <Home
          local={library}
          currentId={currentId}
          cloud={cloud}
          cloudId={cloudId}
          signedIn={Boolean(isSignedIn)}
          mine={myListings}
          onUnlisted={dropListing}
          onOpenLocal={openLocal}
          onOpenCloud={(id) => void openCloud(id)}
          onRenameLocal={renameLocal}
          onRenameCloud={(id, name) => void renameCloud(id, name)}
          onDeleteLocal={removeLocal}
          onDeleteCloud={(id) => void removeCloud(id)}
          onOpenPublished={(id) => navigate(galleryPath(id))}
          onContinue={() => navigate('/editor')}
          onNotify={notify}
        />
      ) : (
      <main className="split">
        <section className="editor-pane" ref={paneRef}>
          <EditorPane value={sketch} onChange={setSketch} problem={problem} />
          <div
            className="console-grip"
            role="separator"
            aria-orientation="horizontal"
            aria-label="Resize console"
            onPointerDown={startResize}
            onDoubleClick={() => setConsoleHeight(CONSOLE_DEFAULT)}
          />
          <ConsolePanel
            lines={lines}
            onClear={clearLines}
            height={consoleHeight}
            onSend={sendSerial}
            running={status === 'running'}
            baud={baud}
            onBaud={setBaud}
            sketchBaud={sketchBaud}
          />
        </section>

        <Workbench
          parts={parts}
          onParts={updateParts}
          onUndo={undo}
          canUndo={undoDepth > 0}
          sim={sim}
          running={status === 'running'}
        />
      </main>
      )}

      <PublishDialog
        open={publishOpen}
        onClose={() => setPublishOpen(false)}
        sketch={sketch}
        parts={parts}
        publishedId={currentEntry?.publishedId ?? null}
        defaultTitle={currentEntry?.name ?? sketchTitle(sketch)}
        onUnlinked={unlinkPublished}
        onPublished={({ id, title, updated }) => {
          // The board takes the listing's name in "Your sketches", keeps the
          // link, and a board that was only a gallery preview becomes a saved
          // one: publishing it is a reason to keep it.
          setLibrary((prev) => {
            const next = prev.map((entry) =>
              entry.id === currentId
                ? { ...entry, publishedId: id, name: title, draft: false }
                : entry,
            )
            writeLibrary(next)
            return next
          })
          setMyListings((prev) => (prev.has(id) ? prev : new Set(prev).add(id)))
          if (currentEntry?.source?.startsWith('cloud/')) {
            void renameCloud(currentEntry.source.slice(6), title, true)
          }
          const text = updated
            ? `Updated “${title}” in the gallery.`
            : `Published “${title}” to the gallery.`
          pushLine('success', text)
          notify('success', text)
        }}
      />

      <Toasts toasts={toasts} onDismiss={dismiss} />
    </div>
  )
}
