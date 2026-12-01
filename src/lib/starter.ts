// Work that has not been touched should follow the current starter. A save
// carries a marker saying "this is still the default", so when a default
// changes the next load simply uses the new one instead of pinning the old.

const MARKER = '.starter'

/**
 * The value saved under `key`, or null when nothing is saved or the save is
 * still exactly the starter (and so should give way to the current one).
 */
export function readSaved(key: string): string | null {
  try {
    const saved = localStorage.getItem(key)
    if (saved === null) return null
    return localStorage.getItem(key + MARKER) === '1' ? null : saved
  } catch {
    return null
  }
}

/** Stores `value`, remembering whether it is still the starter default. */
export function writeSaved(key: string, value: string, isStarter: boolean) {
  try {
    localStorage.setItem(key, value)
    if (isStarter) localStorage.setItem(key + MARKER, '1')
    else localStorage.removeItem(key + MARKER)
  } catch {
    /* private mode - the work just is not remembered */
  }
}
