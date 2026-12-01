// Freebuff Sites supplies the ASSETS binding for the built website; everything
// under /api is answered here first.
import { handleApi } from './api.js'

export default {
  fetch(request, env) {
    const { pathname } = new URL(request.url)
    if (pathname === '/api' || pathname.startsWith('/api/')) return handleApi(request, env)
    return env.ASSETS.fetch(request)
  },
}
