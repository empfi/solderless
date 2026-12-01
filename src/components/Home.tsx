import { useEffect, useRef, useState } from 'react'
import { useAuth } from '@clerk/react'
import { ChevronDown, ChevronUp, Cloud, Loader2, Pencil, Play, Trash2 } from 'lucide-react'
import { BoardThumb } from './BoardThumb'
import { ListingDialog } from './ListingDialog'
import { RenameDialog } from './RenameDialog'
import type { Part } from '../lib/circuit'
import { boardTitle, type LocalSketch } from '../lib/library'
import { deleteSketch, listSketches, type GalleryEntry } from '../lib/gallery'
import type { ToastKind } from './Toasts'
import type { CloudSave } from '../lib/saves'
import { Button } from './ui/Button'
import { IconButton } from './ui/IconButton'
import { Modal } from './ui/Modal'
import { cx } from '../lib/cx'

type Props = {
  local: LocalSketch[]
  currentId: string
  /** Boards saved in the account, or null while they load. */
  cloud: CloudSave[] | null
  cloudId: string | null
  signedIn: boolean
  /** The listings this account published, so they can be edited or removed. */
  mine: Set<string>
  onUnlisted: (id: string) => void
  onOpenLocal: (id: string) => void
  onOpenCloud: (id: string) => void
  onRenameLocal: (id: string, name: string) => void
  onRenameCloud: (id: string, name: string) => void
  onDeleteLocal: (id: string) => void
  onDeleteCloud: (id: string) => void
  /** Open a published board by id (the route does the loading). */
  onOpenPublished: (id: string) => void
  onContinue: () => void
  onNotify: (kind: ToastKind, text: string) => void
}

type Pending =
  | { kind: 'local'; id: string; title: string }
  | { kind: 'cloud'; id: string; title: string }
  | { kind: 'listing'; entry: GalleryEntry }

/** A board or account save being renamed; listings use their own dialog. */
type RenameTarget = { kind: 'local' | 'cloud'; id: string; title: string }

function day(value: number | string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
}

function parts(n: number): string {
  return `${n} part${n === 1 ? '' : 's'}`
}

/**
 * The cloud on an account board, with a small note saying why it is there.
 * It answers a pointer that settles on it, and nothing else: a click, or a card
 * that comes back into view under a still pointer, does not open it.
 */
function CloudBadge() {
  const [open, setOpen] = useState(false)
  const timer = useRef<number | null>(null)

  const clear = () => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current)
      timer.current = null
    }
  }

  const show = () => {
    clear()
    timer.current = window.setTimeout(() => {
      timer.current = null
      setOpen(true)
    }, 220)
  }

  const hide = () => {
    clear()
    setOpen(false)
  }

  useEffect(() => clear, [])

  return (
    <span
      className="card-cloud"
      role="img"
      aria-label="Saved in your account, on every device you sign in on"
      onPointerMove={show}
      onMouseLeave={hide}
      onPointerDown={hide}
    >
      <Cloud size={11} strokeWidth={2} aria-hidden />
      {open && (
        <span className="card-cloud-tip" aria-hidden>
          Saved in your account, on every device you sign in on
        </span>
      )}
    </span>
  )
}

type OpenSections = { sketches: boolean; published: boolean }

const DEFAULT_OPEN: OpenSections = { sketches: true, published: true }

const OPEN_KEY = 'breadboard.sections'

function readOpenSections(): OpenSections {
  try {
    const raw = localStorage.getItem(OPEN_KEY)
    if (!raw) return DEFAULT_OPEN
    const value = JSON.parse(raw) as Partial<OpenSections>
    return {
      sketches: typeof value.sketches === 'boolean' ? value.sketches : true,
      published: typeof value.published === 'boolean' ? value.published : true,
    }
  } catch {
    return DEFAULT_OPEN
  }
}

function saveOpenSections(state: OpenSections) {
  try {
    localStorage.setItem(OPEN_KEY, JSON.stringify(state))
  } catch {
    /* a browser with no storage simply starts open */
  }
}

function SectionHead({
  id,
  title,
  sub,
  open,
  onToggle,
}: {
  id: string
  title: string
  sub: string
  open: boolean
  onToggle: () => void
}) {
  return (
    <div className="home-section-head">
      <h2>
        <button
          type="button"
          className="home-toggle"
          onClick={onToggle}
          aria-expanded={open}
          aria-controls={id}
        >
          {open ? (
            <ChevronUp size={14} strokeWidth={2.2} aria-hidden />
          ) : (
            <ChevronDown size={14} strokeWidth={2.2} aria-hidden />
          )}
          {title}
        </button>
      </h2>
      <span className="home-sub">{sub}</span>
    </div>
  )
}

function SkeletonCard() {
  return (
    <div className="card skeleton" aria-hidden="true">
      <span className="skel-thumb" />
      <div className="card-body">
        <span className="skel-line" />
        <span className="skel-line short" />
      </div>
    </div>
  )
}

function Card({
  title,
  description,
  board,
  meta,
  current,
  busy,
  inCloud,
  onClick,
  onEdit,
  onDelete,
}: {
  title: string
  description?: string
  board: Part[]
  meta: string
  current?: boolean
  busy?: boolean
  inCloud?: boolean
  onClick: () => void
  onEdit?: () => void
  onDelete?: () => void
}) {
  return (
    <article className={cx('card', current && 'is-current')}>
      <button type="button" className="card-open" onClick={onClick} title={title}>
        <span className="card-thumb">
          <BoardThumb parts={board} />
          {inCloud && <CloudBadge />}
        </span>
        <span className="card-body">
          <span className="card-title">{title}</span>
          {description && <span className="card-desc">{description}</span>}
          <span className="card-meta">{meta}</span>
        </span>
      </button>
      {(onEdit || onDelete) && (
        <div className="card-actions">
          {onEdit && (
            <IconButton
              className="card-act"
              label={`Edit ${title}`}
              icon={<Pencil size={12} strokeWidth={1.9} aria-hidden />}
              onClick={onEdit}
              disabled={busy}
            />
          )}
          {onDelete && (
            <IconButton
              className="card-act danger"
              label={`Delete ${title}`}
              icon={
                busy ? (
                  <Loader2 size={12} strokeWidth={2} aria-hidden className="spin" />
                ) : (
                  <Trash2 size={12} strokeWidth={1.9} aria-hidden />
                )
              }
              onClick={onDelete}
              disabled={busy}
            />
          )}
        </div>
      )}
    </article>
  )
}

export function Home({
  local,
  currentId,
  cloud,
  cloudId,
  signedIn,
  mine,
  onUnlisted,
  onOpenLocal,
  onOpenCloud,
  onRenameLocal,
  onRenameCloud,
  onDeleteLocal,
  onDeleteCloud,
  onOpenPublished,
  onContinue,
  onNotify,
}: Props) {
  const { getToken } = useAuth()
  const [publicList, setPublicList] = useState<GalleryEntry[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState<GalleryEntry | null>(null)
  const [removing, setRemoving] = useState<string | null>(null)
  const [pending, setPending] = useState<Pending | null>(null)
  const [renaming, setRenaming] = useState<RenameTarget | null>(null)
  const [open, setOpen] = useState<OpenSections>(readOpenSections)

  const toggleSection = (key: keyof OpenSections) => {
    setOpen((prev) => {
      const next = { ...prev, [key]: !prev[key] }
      saveOpenSections(next)
      return next
    })
  }

  // getToken changes identity on every render; deleting only needs the newest.
  const tokenRef = useRef(getToken)
  tokenRef.current = getToken

  useEffect(() => {
    let live = true
    setError(null)
    listSketches()
      .then((list) => {
        if (live) setPublicList(list)
      })
      .catch((err: unknown) => {
        if (!live) return
        setError(err instanceof Error ? err.message : String(err))
        setPublicList([])
      })
    return () => {
      live = false
    }
  }, [])

  const saveListing = (patch: { title: string; description: string }) => {
    if (!editing) return
    const id = editing.id
    setPublicList((list) => list?.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry)) ?? list)
    onNotify('success', `Updated “${patch.title}”.`)
    setEditing(null)
  }

  const removeListing = async (entry: GalleryEntry) => {
    const token = await tokenRef.current?.()
    if (!token) {
      setError('sign in again to change your listing')
      return
    }
    setRemoving(entry.id)
    setError(null)
    try {
      await deleteSketch(entry.id, token)
      setPublicList((list) => list?.filter((row) => row.id !== entry.id) ?? list)
      onUnlisted(entry.id)
      onNotify('success', `Removed “${entry.title}” from the gallery.`)
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      setError(message)
      onNotify('error', `Could not remove that listing - ${message}`)
    } finally {
      setRemoving(null)
    }
  }

  /**
   * One list: boards from this browser and boards from the account. The copies
   * the editor keeps of account boards are working files, not extra sketches,
   * so they stay out of it.
   */
  const boards = [
    ...local
      .filter((entry) => !entry.draft && !entry.source?.startsWith('cloud/'))
      .map((entry) => ({
        kind: 'local' as const,
        id: entry.id,
        title: boardTitle(entry),
        sketch: entry.sketch,
        board: entry.parts,
        count: entry.parts.length,
        at: entry.updatedAt,
      })),
    ...(cloud ?? []).map((entry) => ({
      kind: 'cloud' as const,
      id: entry.id,
      title: entry.title,
      sketch: '',
      board: entry.parts,
      count: entry.partCount,
      at: Date.parse(entry.updatedAt) || Date.parse(entry.createdAt) || 0,
    })),
  ].sort((a, b) => b.at - a.at)

  const askDelete = () => {
    if (!pending) return
    if (pending.kind === 'local') {
      onDeleteLocal(pending.id)
      onNotify('success', `Deleted “${pending.title}”.`)
    } else if (pending.kind === 'cloud') {
      onDeleteCloud(pending.id)
    } else {
      void removeListing(pending.entry)
    }
    setPending(null)
  }

  const pendingTitle =
    pending?.kind === 'listing' ? pending.entry.title : pending ? pending.title : ''
  const pendingNote =
    pending?.kind === 'cloud'
      ? 'It is removed from your account, on every device you sign in on.'
      : pending?.kind === 'listing'
        ? 'It is removed from the public gallery.'
        : 'This board is only saved in this browser.'

  return (
    <main className="home">
      <div className="home-inner">
        <div className="home-top">
          <Button
            variant="primary"
            onClick={onContinue}
            icon={<Play size={12} strokeWidth={2.2} fill="currentColor" aria-hidden />}
          >
            Continue building
          </Button>
        </div>

        {error && <p className="form-error">{error}</p>}

        <section className="home-section">
          <SectionHead
            id="your-sketches"
            title="Your sketches"
            sub={signedIn ? 'on this device and in your account' : 'saved in this browser'}
            open={open.sketches}
            onToggle={() => toggleSection('sketches')}
          />
          <div id="your-sketches" hidden={!open.sketches}>
            {boards.length === 0 && cloud === null ? (
              <div className="card-grid" aria-busy="true">
                <SkeletonCard />
                <SkeletonCard />
                <SkeletonCard />
              </div>
            ) : boards.length === 0 ? (
              <p className="home-hint">Nothing saved yet. Open the editor to start a board.</p>
            ) : (
              <div className="card-grid" aria-busy={signedIn && cloud === null}>
                {boards.map((entry) =>
                  entry.kind === 'cloud' ? (
                    <Card
                      key={`cloud-${entry.id}`}
                      title={entry.title}
                      board={entry.board}
                      meta={`${parts(entry.count)} · ${day(entry.at)}`}
                      current={entry.id === cloudId}
                      inCloud
                      onClick={() => onOpenCloud(entry.id)}
                      onEdit={() =>
                        setRenaming({ kind: 'cloud', id: entry.id, title: entry.title })
                      }
                      onDelete={() =>
                        setPending({ kind: 'cloud', id: entry.id, title: entry.title })
                      }
                    />
                  ) : (
                    <Card
                      key={`local-${entry.id}`}
                      title={entry.title}
                      board={entry.board}
                      meta={`${parts(entry.count)} · ${day(entry.at)}`}
                      current={entry.id === currentId}
                      onClick={() => onOpenLocal(entry.id)}
                      onEdit={() =>
                        setRenaming({ kind: 'local', id: entry.id, title: entry.title })
                      }
                      onDelete={() =>
                        setPending({ kind: 'local', id: entry.id, title: entry.title })
                      }
                    />
                  ),
                )}
                {signedIn && cloud === null && (
                  <>
                    <SkeletonCard />
                    <SkeletonCard />
                  </>
                )}
              </div>
            )}
          </div>
        </section>

        <section className="home-section">
          <SectionHead
            id="public-sketches"
            title="Public sketches"
            sub={signedIn ? 'published by everyone - yours are marked' : 'published by everyone'}
            open={open.published}
            onToggle={() => toggleSection('published')}
          />
          <div id="public-sketches" hidden={!open.published}>
            {publicList === null ? (
              <div className="card-grid" aria-busy="true">
                <SkeletonCard />
                <SkeletonCard />
                <SkeletonCard />
              </div>
            ) : publicList.length === 0 ? (
              <p className="home-hint">Nothing published yet. Be the first.</p>
            ) : (
              <div className="card-grid">
                {publicList.map((entry) => (
                  <Card
                    key={entry.id}
                    title={entry.title}
                    description={entry.description}
                    board={entry.parts}
                    meta={`${parts(entry.partCount)} · ${day(entry.createdAt)}`}
                    onClick={() => onOpenPublished(entry.id)}
                    onEdit={mine.has(entry.id) ? () => setEditing(entry) : undefined}
                    onDelete={
                      mine.has(entry.id) ? () => setPending({ kind: 'listing', entry }) : undefined
                    }
                    busy={removing === entry.id}
                  />
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      <ListingDialog entry={editing} onClose={() => setEditing(null)} onSaved={saveListing} />

      <RenameDialog
        board={renaming}
        onClose={() => setRenaming(null)}
        onRenamed={(name) => {
          if (!renaming) return
          if (renaming.kind === 'local') {
            onRenameLocal(renaming.id, name)
            onNotify('success', `Renamed to “${name}”.`)
          } else {
            onRenameCloud(renaming.id, name)
          }
        }}
      />

      <Modal
        open={Boolean(pending)}
        title={`Delete “${pendingTitle}”?`}
        subtitle={pendingNote}
        onClose={() => setPending(null)}
      >
        <div className="dialog-actions">
          <Button onClick={() => setPending(null)}>Cancel</Button>
          <Button variant="primary" onClick={askDelete}>
            Delete
          </Button>
        </div>
      </Modal>
    </main>
  )
}
