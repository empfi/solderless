// The public sketch gallery: anyone can read, only a signed-in Clerk user can
// publish. Every field that goes into D1 is validated here, because the body
// comes from a browser.

import { sessionFrom } from './clerk.js'
import { MAX_DESCRIPTION, MAX_TITLE, boardFrom, cleanDescription, cleanTitle, newId } from './board.js'
import { handleSaves } from './saves.js'
import { fail, json, slowDown } from './http.js'
import { DAY, HOUR, MINUTE, clientIp, rateLimit } from './ratelimit.js'

const MAX_BODY = 200_000
const LIST_LIMIT = 60

// Reads are cheap, so they get a generous budget; publishing is not.
const READ_PER_MINUTE = 120
const PUBLISH_PER_IP_HOUR = 30
const PUBLISH_PER_USER_HOUR = 12
const PUBLISH_PER_USER_DAY = 48
// Changing or removing a listing is cheap, but it still needs a ceiling.
const MANAGE_PER_HOUR = 120

function toEntry(row) {
  return {
    id: row.id,
    title: row.title,
    description: row.description ?? '',
    partCount: row.part_count,
    createdAt: row.created_at,
    updatedAt: row.updated_at ?? row.created_at,
  }
}

function parseStored(parts) {
  try {
    const value = JSON.parse(parts)
    return Array.isArray(value) ? value : []
  } catch {
    return []
  }
}

async function listSketches(env) {
  const { results } = await env.DB.prepare(
    'SELECT id, title, description, parts, part_count, created_at, updated_at FROM sketches ORDER BY created_at DESC LIMIT ?',
  )
    .bind(LIST_LIMIT)
    .all()

  return json({ sketches: results.map((row) => ({ ...toEntry(row), parts: parseStored(row.parts) })) })
}

async function readSketch(env, id) {
  const row = await env.DB.prepare(
    'SELECT id, title, description, sketch, parts, part_count, created_at, updated_at FROM sketches WHERE id = ?',
  )
    .bind(id)
    .first()

  if (!row) return fail(404, 'that sketch is not on the shelf')
  return json({
    ...toEntry(row),
    sketch: row.sketch,
    parts: parseStored(row.parts),
  })
}

async function publishSketch(request, env) {
  if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY) {
    return fail(413, 'that board is too large to publish')
  }

  // Before sign-in: an unauthenticated flood should not reach Clerk either.
  const fromIp = await rateLimit(env, [
    { bucket: `publish:ip:${clientIp(request)}`, limit: PUBLISH_PER_IP_HOUR, windowMs: HOUR },
  ])
  if (!fromIp.ok) return slowDown(fromIp.retryAfter)

  let session
  try {
    session = await sessionFrom(request, env.CLERK_PUBLISHABLE_KEY)
  } catch (error) {
    // The server is not configured, which is not the visitor's fault.
    console.error('clerk:', error instanceof Error ? error.message : error)
    return fail(500, 'sign-in is not set up on this server')
  }
  if (!session) return fail(401, 'sign in to publish a board')

  const fromUser = await rateLimit(env, [
    { bucket: `publish:user:${session.userId}`, limit: PUBLISH_PER_USER_HOUR, windowMs: HOUR },
    { bucket: `publish:day:${session.userId}`, limit: PUBLISH_PER_USER_DAY, windowMs: DAY },
  ])
  if (!fromUser.ok) return slowDown(fromUser.retryAfter)

  let body
  try {
    body = await request.json()
  } catch {
    return fail(400, 'the body must be JSON')
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return fail(400, 'the body must be a JSON object')
  }

  const board = boardFrom(body)
  if (board.error) return fail(400, board.error)

  const id = newId()
  const createdAt = new Date().toISOString()
  const finalTitle = board.title

  try {
    await env.DB.prepare(
      'INSERT INTO sketches (id, title, description, sketch, parts, part_count, owner, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    )
      .bind(
        id,
        finalTitle,
        board.description,
        board.sketch,
        JSON.stringify(board.parts),
        board.parts.length,
        session.userId,
        createdAt,
        createdAt,
      )
      .run()
  } catch (error) {
    console.error('d1:', error instanceof Error ? error.message : error)
    return fail(500, 'the shelf could not take that board')
  }

  return json({ id, title: finalTitle, description: board.description, createdAt, updatedAt: createdAt }, 201)
}

/** The listings this user owns, so the gallery can offer to edit them. */
async function mySketches(env, owner) {
  const { results } = await env.DB.prepare('SELECT id FROM sketches WHERE owner = ?').bind(owner).all()
  return json({ ids: results.map((row) => row.id) })
}

async function updateSketch(request, env, owner, id) {
  let body
  try {
    body = await request.json()
  } catch {
    return fail(400, 'the body must be JSON')
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return fail(400, 'the body must be a JSON object')
  }

  const title = (typeof body.title === 'string' ? cleanTitle(body.title) : '') || 'Untitled board'
  if ([...title].length > MAX_TITLE) return fail(400, `a title can be at most ${MAX_TITLE} characters`)
  const description = cleanDescription(body.description)
  if ([...description].length > MAX_DESCRIPTION) {
    return fail(400, `a description can be at most ${MAX_DESCRIPTION} characters`)
  }

  // A board posted with the words replaces what the listing holds, which is
  // how publishing a board again updates it instead of adding a second one.
  const withBoard = body.sketch !== undefined || body.parts !== undefined
  let board = null
  if (withBoard) {
    board = boardFrom(body)
    if (board.error) return fail(400, board.error)
  }

  const updatedAt = new Date().toISOString()
  try {
    const result = board
      ? await env.DB.prepare(
          'UPDATE sketches SET title = ?, description = ?, sketch = ?, parts = ?, part_count = ?, updated_at = ? WHERE id = ? AND owner = ?',
        )
          .bind(
            board.title,
            board.description,
            board.sketch,
            JSON.stringify(board.parts),
            board.parts.length,
            updatedAt,
            id,
            owner,
          )
          .run()
      : await env.DB.prepare(
          'UPDATE sketches SET title = ?, description = ?, updated_at = ? WHERE id = ? AND owner = ?',
        )
          .bind(title, description, updatedAt, id, owner)
          .run()
    if (!result.meta.changes) return fail(404, 'that listing is not yours to change')
  } catch (error) {
    console.error('d1:', error instanceof Error ? error.message : error)
    return fail(500, 'the listing could not be changed')
  }

  return json({
    id,
    title: board?.title ?? title,
    description: board?.description ?? description,
    updatedAt,
  })
}

async function deleteSketch(env, owner, id) {
  try {
    const result = await env.DB.prepare('DELETE FROM sketches WHERE id = ? AND owner = ?').bind(id, owner).run()
    if (!result.meta.changes) return fail(404, 'that listing is not yours to remove')
  } catch (error) {
    console.error('d1:', error instanceof Error ? error.message : error)
    return fail(500, 'the listing could not be removed')
  }
  return json({ id, deleted: true })
}

/** A signed-in session, or the response to send instead. */
async function manageSession(request, env) {
  const gate = await rateLimit(env, [
    { bucket: `manage:${clientIp(request)}`, limit: MANAGE_PER_HOUR, windowMs: HOUR },
  ])
  if (!gate.ok) return { response: slowDown(gate.retryAfter) }

  try {
    const session = await sessionFrom(request, env.CLERK_PUBLISHABLE_KEY)
    if (!session) return { response: fail(401, 'sign in to manage your listings') }
    return { session }
  } catch (error) {
    console.error('clerk:', error instanceof Error ? error.message : error)
    return { response: fail(500, 'sign-in is not set up on this server') }
  }
}

export async function handleApi(request, env) {
  const { pathname } = new URL(request.url)
  const route = pathname.replace(/\/+$/, '') || '/'

  if (route === '/api/saves' || route.startsWith('/api/saves/')) {
    return handleSaves(request, env, route)
  }

  if (route === '/api/sketches') {
    if (request.method === 'GET') {
      const read = await rateLimit(env, [
        { bucket: `read:${clientIp(request)}`, limit: READ_PER_MINUTE, windowMs: MINUTE },
      ])
      if (!read.ok) return slowDown(read.retryAfter)
      return listSketches(env)
    }
    if (request.method === 'POST') return publishSketch(request, env)
    return fail(405, 'this endpoint takes GET and POST')
  }

  if (route === '/api/sketches/mine') {
    if (request.method !== 'GET') return fail(405, 'this endpoint takes GET')
    const gate = await manageSession(request, env)
    if (gate.response) return gate.response
    return mySketches(env, gate.session.userId)
  }

  const single = /^\/api\/sketches\/([a-z2-9]{10})$/.exec(route)
  if (single) {
    if (request.method === 'GET') {
      const read = await rateLimit(env, [
        { bucket: `read:${clientIp(request)}`, limit: READ_PER_MINUTE, windowMs: MINUTE },
      ])
      if (!read.ok) return slowDown(read.retryAfter)
      return readSketch(env, single[1])
    }
    if (request.method === 'PATCH' || request.method === 'DELETE') {
      const gate = await manageSession(request, env)
      if (gate.response) return gate.response
      if (request.method === 'PATCH') return updateSketch(request, env, gate.session.userId, single[1])
      return deleteSketch(env, gate.session.userId, single[1])
    }
    return fail(405, 'this endpoint takes GET, PATCH and DELETE')
  }

  return fail(404, 'no such endpoint')
}
