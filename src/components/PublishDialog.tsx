import { useEffect, useRef, useState } from 'react'
import { useAuth } from '@clerk/react'
import { RefreshCw, Upload } from 'lucide-react'
import type { Part } from '../lib/circuit'
import { fetchSketch, isGone, publishSketch, updateListing } from '../lib/gallery'
import { Button } from './ui/Button'
import { Modal } from './ui/Modal'

const MAX_TITLE = 80
const MAX_DESCRIPTION = 300

type Props = {
  open: boolean
  onClose: () => void
  sketch: string
  parts: Part[]
  publishedId?: string | null
  defaultTitle: string
  onPublished: (result: { id: string; title: string; updated: boolean }) => void
  /** The remembered listing is gone, so the board has none to update. */
  onUnlinked?: () => void
}

export function PublishDialog({
  open,
  onClose,
  sketch,
  parts,
  publishedId,
  defaultTitle,
  onPublished,
  onUnlinked,
}: Props) {
  const { getToken } = useAuth()
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [linked, setLinked] = useState(Boolean(publishedId))
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const inFlight = useRef(false)

  useEffect(() => {
    if (!open) return
    setError(null)
    setLinked(Boolean(publishedId))
    setName(defaultTitle)
    setDescription('')
    if (!publishedId) return
    // Fill in what the listing says today, and find out if it still exists.
    let live = true
    fetchSketch(publishedId)
      .then((entry) => {
        if (!live) return
        setName(entry.title)
        setDescription(entry.description)
      })
      .catch((err: unknown) => {
        if (!live) return
        // Offline is not gone: keep the link and let the next try say so.
        if (!isGone(err)) {
          setError(err instanceof Error ? err.message : String(err))
          return
        }
        setLinked(false)
        onUnlinked?.()
        setError('That listing is no longer in the gallery - publishing will put this board up again.')
      })
    return () => {
      live = false
    }
  }, [defaultTitle, onUnlinked, open, publishedId, sketch])

  const publish = async () => {
    // Enter twice is two publishes otherwise.
    if (!getToken || inFlight.current) return
    inFlight.current = true
    setBusy(true)
    setError(null)
    try {
      const token = await getToken()
      if (!token) throw new Error('sign in again to publish')
      const title = name.trim() || 'Untitled board'
      const nextDescription = description.trim()
      if (linked && publishedId) {
        await updateListing({
          id: publishedId,
          title,
          description: nextDescription,
          token,
          board: { sketch, parts },
        })
        onPublished({ id: publishedId, title, updated: true })
      } else {
        const entry = await publishSketch({
          title,
          description: nextDescription,
          sketch,
          parts,
          token,
        })
        onPublished({ id: entry.id, title: entry.title, updated: false })
      }
      setName('')
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }

  const count = name.trim().length

  return (
    <Modal
      open={open}
      title={linked ? 'Update this listing' : 'Publish this board'}
      subtitle={
        linked
          ? 'The gallery copy is replaced with the board and code you have here.'
          : 'Anyone can open a copy from the gallery.'
      }
      onClose={onClose}
    >
      <div className="publish-row">
        <input
          autoFocus
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Name this board"
          aria-label="Name this board"
          maxLength={MAX_TITLE}
          onKeyDown={(event) => {
            if (event.key === 'Enter') void publish()
          }}
        />
      </div>
      <div className="field">
        <label className="field-label" htmlFor="publish-description">
          Description <span className="field-optional">optional</span>
        </label>
        <textarea
          id="publish-description"
          className="field-input"
          rows={2}
          value={description}
          maxLength={MAX_DESCRIPTION}
          placeholder="What does this board do?"
          onChange={(event) => setDescription(event.target.value)}
        />
        <span className={description.length >= MAX_DESCRIPTION ? 'field-count full' : 'field-count'}>
          {description.length}/{MAX_DESCRIPTION}
        </span>
      </div>
      <p className="publish-hint">
        {parts.length} part{parts.length === 1 ? '' : 's'} and the sketch go to the public gallery.{' '}
        <span className={count >= MAX_TITLE ? 'publish-count full' : 'publish-count'}>
          {count}/{MAX_TITLE}
        </span>
      </p>
      <div className="dialog-actions">
        <Button onClick={onClose}>Cancel</Button>
        <Button
          variant="primary"
          icon={
            linked ? (
              <RefreshCw size={12} strokeWidth={2} aria-hidden />
            ) : (
              <Upload size={12} strokeWidth={2} aria-hidden />
            )
          }
          onClick={() => void publish()}
          disabled={busy}
        >
          {busy ? (linked ? 'Updating…' : 'Publishing…') : linked ? 'Update listing' : 'Publish'}
        </Button>
      </div>
      {error && <p className="form-error">{error}</p>}
    </Modal>
  )
}
