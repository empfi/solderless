// Cloudflare Pages entry: /api is the same code the Worker runs locally, and
// every other path is either a real file or a client-side route that renders
// the app shell (/editor, /gallery/<id>).
import { handleApi } from '../worker/api.js'

export async function onRequest({ request, env, next }) {
  const url = new URL(request.url)
  if (url.pathname === '/api' || url.pathname.startsWith('/api/')) return handleApi(request, env)

  const response = await next()
  if (response.status !== 404) return response
  return env.ASSETS.fetch(new Request(new URL('/index.html', url), request))
}
