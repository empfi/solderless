import { useEffect, useRef, useState } from 'react'
import { useAuth } from '@clerk/react'
import { Check } from 'lucide-react'
import { updateListing, type GalleryEntry } from '../lib/gallery'
import { Button } from './ui/Button'
import { Modal } from './ui/Modal'

const MAX_TITLE = 80
const MAX_DESCRIPTION = 300

type Props = {
  entry: GalleryEntry | null
  onClose: () => void
  onSaved: (patch: { title: string; description: string }) => void
}

export function ListingDialog({ entry, onClose, onSaved }: Props) {
  const { getToken } = useAuth()
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const inFlight = useRef(false)

  useEffect(() => {
    if (!entry) return
    setTitle(entry.title)
    setDescription(entry.description)
    setError(null)
  }, [entry])

  const save = async () => {
    if (!entry || !getToken || inFlight.current) return
    inFlight.current = true
    setBusy(true)
    setError(null)
    try {
      const token = await getToken()
      if (!token) throw new Error('sign in again to change your listing')
      const nextTitle = title.trim() || 'Untitled board'
      const nextDescription = description.trim()
      await updateListing({ id: entry.id, title: nextTitle, description: nextDescription, token })
      onSaved({ title: nextTitle, description: nextDescription })
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }

  return (
    <Modal
      open={Boolean(entry)}
      title="Edit this listing"
      subtitle="The board and its code stay as they are."
      onClose={onClose}
    >
      <div className="field">
        <label className="field-label" htmlFor="listing-title">
          Title
        </label>
        <input
          id="listing-title"
          className="field-input"
          value={title}
          maxLength={MAX_TITLE}
          onChange={(event) => setTitle(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') void save()
          }}
        />
      </div>

      <div className="field">
        <label className="field-label" htmlFor="listing-description">
          Description
        </label>
        <textarea
          id="listing-description"
          className="field-input"
          rows={3}
          value={description}
          maxLength={MAX_DESCRIPTION}
          placeholder="What does this board do?"
          onChange={(event) => setDescription(event.target.value)}
        />
        <span className={description.length >= MAX_DESCRIPTION ? 'field-count full' : 'field-count'}>
          {description.length}/{MAX_DESCRIPTION}
        </span>
      </div>

      {error && <p className="form-error">{error}</p>}

      <div className="dialog-actions">
        <Button onClick={onClose}>Cancel</Button>
        <Button
          variant="primary"
          icon={<Check size={12} strokeWidth={2.2} aria-hidden />}
          onClick={() => void save()}
          disabled={busy}
        >
          {busy ? 'Saving…' : 'Save changes'}
        </Button>
      </div>
    </Modal>
  )
}
