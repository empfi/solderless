// Three routes, no dependency: the gallery, the editor and a published board.

import { useCallback, useEffect, useState } from 'react'

export function currentPath(): string {
  return window.location.pathname.replace(/\/+$/, '') || '/'
}

export function useRoute() {
  const [path, setPath] = useState(currentPath)

  useEffect(() => {
    const onPop = () => setPath(currentPath())
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  const navigate = useCallback((to: string, replace = false) => {
    const now = currentPath()
    if (to === now) return
    if (replace) window.history.replaceState({}, '', to)
    else window.history.pushState({}, '', to)
    setPath(currentPath())
  }, [])

  return { path, navigate }
}

/** A published board: /gallery/<id>, with /s/<id> kept for older links. */
export function sharedId(path: string): string | null {
  const match = /^\/(?:gallery|s)\/([a-z2-9]{10})$/.exec(path)
  return match ? match[1] : null
}

export function galleryPath(id: string): string {
  return `/gallery/${id}`
}
