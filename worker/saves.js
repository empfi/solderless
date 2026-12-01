// Boards saved to an account: ten per person, private, updated in place.
// Every row is scoped by the Clerk user id, never by an id from the browser.

import { sessionFrom } from './clerk.js'
import { boardFrom, newId } from './board.js'
import { HOUR, clientIp, rateLimit } from './ratelimit.js'
import { fail, json, slowDown } from './http.js'

export const MAX_SAVES = 10

const SAVES_PER_HOUR = 120

function toEntry(row) {
  let parts = []
  try {
    const stored = JSON.parse(row.parts)
    if (Array.isArray(stored)) parts = stored
  } catch {
    parts = []
  }
  return {
    id: row.id,
    title: row.title,
    partCount: row.part_count,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    parts,
  }
}

async function listSaves(env, owner) {
  const { results } = await env.DB.prepare(
    'SELECT id, title, parts, part_count, created_at, updated_at FROM saves WHERE owner = ? ORDER BY updated_at DESC',
  )
    .bind(owner)
    .all()

  return json({ saves: results.map(toEntry), limit: MAX_SAVES })
}

async function readSave(env, owner, id) {
  const row = await env.DB.prepare(
    'SELECT id, title, sketch, parts, part_count, created_at, updated_at FROM saves WHERE id = ? AND owner = ?',
  )
    .bind(id, owner)
    .first()
  if (!row) return fail(404, 'that board is not in your account')
  return json({ ...toEntry(row), sketch: row.sketch })
}

async function createSave(request, env, owner) {
  const row = await env.DB.prepare('SELECT COUNT(*) AS n FROM saves WHERE owner = ?').bind(owner).first()
  const used = typeof row?.n === 'number' ? row.n : 0
  if (used >= MAX_SAVES) {
    return fail(409, `you can keep ${MAX_SAVES} boards in your account - delete one to make room`)
  }

  let body
  try {
    body = await request.json()
  } catch {
    return fail(400, 'the body must be JSON')
  }
  const board = boardFrom(body)
  if (board.error) return fail(400, board.error)

  const id = newId()
  const now = new Date().toISOString()

  try {
    await env.DB.prepare(
      'INSERT INTO saves (id, owner, title, sketch, parts, part_count, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    )
      .bind(id, owner, board.title, board.sketch, JSON.stringify(board.parts), board.parts.length, now, now)
      .run()
  } catch (error) {
    console.error('d1:', error instanceof Error ? error.message : error)
    return fail(500, 'your account could not take that board')
  }

  return json({ id, title: board.title, partCount: board.parts.length, createdAt: now, updatedAt: now }, 201)
}

async function updateSave(request, env, owner, id) {
  let body
  try {
    body = await request.json()
  } catch {
    return fail(400, 'the body must be JSON')
  }
  const board = boardFrom(body)
  if (board.error) return fail(400, board.error)

  const now = new Date().toISOString()
  try {
    const result = await env.DB.prepare(
      'UPDATE saves SET title = ?, sketch = ?, parts = ?, part_count = ?, updated_at = ? WHERE id = ? AND owner = ?',
    )
      .bind(board.title, board.sketch, JSON.stringify(board.parts), board.parts.length, now, id, owner)
      .run()
    if (!result.meta.changes) return fail(404, 'that board is not in your account')
  } catch (error) {
    console.error('d1:', error instanceof Error ? error.message : error)
    return fail(500, 'your account could not take that board')
  }

  return json({ id, title: board.title, partCount: board.parts.length, updatedAt: now })
}

async function deleteSave(env, owner, id) {
  try {
    const result = await env.DB.prepare('DELETE FROM saves WHERE id = ? AND owner = ?').bind(id, owner).run()
    if (!result.meta.changes) return fail(404, 'that board is not in your account')
  } catch (error) {
    console.error('d1:', error instanceof Error ? error.message : error)
    return fail(500, 'that board could not be removed')
  }
  return json({ id, deleted: true })
}

export async function handleSaves(request, env, route) {
  const single = /^\/api\/saves\/([a-z2-9]{10})$/.exec(route)
  const isList = route === '/api/saves'
  if (!isList && !single) return fail(404, 'no such endpoint')

  const gate = await rateLimit(env, [
    { bucket: `saves:${clientIp(request)}`, limit: SAVES_PER_HOUR, windowMs: HOUR },
  ])
  if (!gate.ok) return slowDown(gate.retryAfter)

  let session
  try {
    session = await sessionFrom(request, env.CLERK_PUBLISHABLE_KEY)
  } catch (error) {
    console.error('clerk:', error instanceof Error ? error.message : error)
    return fail(500, 'sign-in is not set up on this server')
  }
  if (!session) return fail(401, 'sign in to use your account')

  if (isList) {
    if (request.method === 'GET') return listSaves(env, session.userId)
    if (request.method === 'POST') return createSave(request, env, session.userId)
    return fail(405, 'this endpoint takes GET and POST')
  }

  if (request.method === 'GET') return readSave(env, session.userId, single[1])
  if (request.method === 'PUT') return updateSave(request, env, session.userId, single[1])
  if (request.method === 'DELETE') return deleteSave(env, session.userId, single[1])
  return fail(405, 'this endpoint takes GET, PUT and DELETE')
}
