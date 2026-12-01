import { useEffect, useState } from 'react'
import { Check } from 'lucide-react'
import { Button } from './ui/Button'
import { Modal } from './ui/Modal'

const MAX_TITLE = 80

type Props = {
  board: { id: string; title: string } | null
  onClose: () => void
  onRenamed: (name: string) => void
}

export function RenameDialog({ board, onClose, onRenamed }: Props) {
  const [name, setName] = useState('')

  useEffect(() => {
    if (board) setName(board.title)
  }, [board])

  const save = () => {
    const clean = name.trim()
    if (!clean) return
    onRenamed(clean)
    onClose()
  }

  return (
    <Modal
      open={Boolean(board)}
      title="Rename this board"
      subtitle="Only the name on the card changes."
      onClose={onClose}
    >
      <div className="field">
        <label className="field-label" htmlFor="rename-board">
          Name
        </label>
        <input
          id="rename-board"
          className="field-input"
          value={name}
          maxLength={MAX_TITLE}
          autoFocus
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') save()
          }}
        />
        <span className={name.length >= MAX_TITLE ? 'field-count full' : 'field-count'}>
          {name.length}/{MAX_TITLE}
        </span>
      </div>
      <div className="dialog-actions">
        <Button
          variant="primary"
          icon={<Check size={12} strokeWidth={2.2} aria-hidden />}
          onClick={save}
          disabled={!name.trim()}
        >
          Rename
        </Button>
      </div>
    </Modal>
  )
}
