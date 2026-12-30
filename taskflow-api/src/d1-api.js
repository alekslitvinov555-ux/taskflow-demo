const allowedOrigins = new Set([
  'http://localhost:5173',
  'http://127.0.0.1:5173',
])

const statuses = ['todo', 'in_progress', 'done']
const priorities = ['low', 'medium', 'high']
const resources = {
  projects: ['name', 'description'],
  tasks: ['title', 'description', 'status', 'priority', 'projectId'],
}

class ApiError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

function getCorsHeaders(origin) {
  const headers = new Headers({
    Vary: 'Origin',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '600',
  })
  if (origin && allowedOrigins.has(origin)) {
    headers.set('Access-Control-Allow-Origin', origin)
  }
  return headers
}

function jsonResponse(data, status, corsHeaders) {
  const headers = new Headers(corsHeaders)
  headers.set('Content-Type', 'application/json; charset=utf-8')
  headers.set('Cache-Control', 'no-store')
  return new Response(JSON.stringify(data), { status, headers })
}

function fail(message, status = 400) {
  throw new ApiError(status, message)
}

async function readBody(request) {
  if (!request.headers.get('Content-Type')?.includes('application/json')) {
    fail('Потрібен Content-Type application/json.', 415)
  }
  let body
  try {
    body = await request.json()
  } catch {
    fail('Некоректний JSON.')
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    fail('Очікується JSON-об’єкт.')
  }
  return body
}

function textValue(value, field, maxLength, required = false) {
  if (typeof value !== 'string') fail(`Поле ${field} має бути текстом.`)
  const text = value.trim()
  if ((required && !text) || text.length > maxLength) {
    fail(`Перевірте довжину поля ${field}.`)
  }
  return text
}

function validateProject(body) {
  return {
    name: textValue(body.name, 'name', 100, true),
    description: textValue(body.description ?? '', 'description', 2000),
  }
}

async function validateTask(db, body) {
  const title = textValue(body.title, 'title', 150, true)
  const description = textValue(body.description ?? '', 'description', 2000)
  const status = body.status ?? 'todo'
  const priority = body.priority ?? 'medium'
  const projectId = body.projectId ?? null
  if (!statuses.includes(status)) fail('Невідомий статус завдання.')
  if (!priorities.includes(priority)) fail('Невідомий пріоритет завдання.')
  if (projectId !== null) {
    if (typeof projectId !== 'string' || !projectId) {
      fail('Некоректний ідентифікатор проєкту.')
    }
    const project = await db.prepare('SELECT id FROM projects WHERE id = ?')
      .bind(projectId).first()
    if (!project) fail('Проєкт не знайдено.')
  }
  return { title, description, status, priority, projectId }
}

async function listTasks(request, db, json) {
  const url = new URL(request.url)
  const status = url.searchParams.get('status') || ''
  const query = (url.searchParams.get('q') || '').trim()
  if (status && !statuses.includes(status)) fail('Невідомий статус фільтра.')
  if (query.length > 100) fail('Пошуковий текст задовгий.')
  const where = []
  const values = []
  if (status) {
    where.push('status = ?')
    values.push(status)
  }
  if (query) {
    where.push('(title LIKE ? COLLATE NOCASE OR description LIKE ? COLLATE NOCASE)')
    values.push(`%${query}%`, `%${query}%`)
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : ''
  const result = await db.prepare(
    `SELECT * FROM tasks ${whereSql} ORDER BY createdAt DESC, id DESC`,
  ).bind(...values).all()
  return json({ data: result.results, total: result.results.length })
}

async function handleResource(request, db, resource, id, json) {
  const fields = resources[resource]
  const method = request.method
  if (resource === 'tasks' && method === 'GET' && !id) {
    return listTasks(request, db, json)
  }
  if (method === 'GET' && !id) {
    const result = await db.prepare(
      `SELECT * FROM ${resource} ORDER BY createdAt DESC, id DESC`,
    ).all()
    return json({ data: result.results, total: result.results.length })
  }
  if (method === 'GET' && id) {
    const row = await db.prepare(`SELECT * FROM ${resource} WHERE id = ?`)
      .bind(id).first()
    if (!row) fail('Запис не знайдено.', 404)
    return json({ data: row })
  }
  if (method === 'POST' && !id) {
    const input = await readBody(request)
    const data = resource === 'projects'
      ? validateProject(input)
      : await validateTask(db, input)
    const now = new Date().toISOString()
    const columns = ['id', ...fields, 'createdAt', 'updatedAt']
    const placeholders = columns.map(() => '?').join(', ')
    const row = await db.prepare(
      `INSERT INTO ${resource} (${columns.join(', ')}) VALUES (${placeholders}) RETURNING *`,
    ).bind(crypto.randomUUID(), ...fields.map((field) => data[field]), now, now).first()
    return json({ data: row }, 201)
  }
  if (method === 'PUT' && id) {
    const input = await readBody(request)
    const data = resource === 'projects'
      ? validateProject(input)
      : await validateTask(db, input)
    const assignments = fields.map((field) => `${field} = ?`).join(', ')
    const row = await db.prepare(
      `UPDATE ${resource} SET ${assignments}, updatedAt = ? WHERE id = ? RETURNING *`,
    ).bind(...fields.map((field) => data[field]), new Date().toISOString(), id).first()
    if (!row) fail('Запис не знайдено.', 404)
    return json({ data: row })
  }
  if (method === 'DELETE' && id) {
    const result = await db.prepare(`DELETE FROM ${resource} WHERE id = ?`)
      .bind(id).run()
    if (!result.meta.changes) fail('Запис не знайдено.', 404)
    return json.noContent()
  }
  const allowed = id ? 'GET, PUT, DELETE, OPTIONS' : 'GET, POST, OPTIONS'
  return json({ error: 'HTTP-метод не підтримується.', allowed }, 405)
}

export async function handleApi(request, env) {
  const url = new URL(request.url)
  const origin = request.headers.get('Origin')
  const cors = getCorsHeaders(origin)
  const json = (data, status = 200) => jsonResponse(data, status, cors)
  json.noContent = () => new Response(null, { status: 204, headers: cors })

  try {
    if (origin && !allowedOrigins.has(origin)) fail('Джерело запиту не дозволене.', 403)
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors })
    }
    if (url.pathname === '/api/health') {
      if (request.method !== 'GET') {
        return json({ error: 'HTTP-метод не підтримується.', allowed: 'GET, OPTIONS' }, 405)
      }
      await env.DB.prepare('SELECT 1 AS ok').first()
      return json({ status: 'ok', database: 'connected' })
    }
    const match = /^\/api\/(projects|tasks)(?:\/([^/]+))?\/?$/.exec(url.pathname)
    if (!match) fail('Маршрут не знайдено.', 404)
    return await handleResource(request, env.DB, match[1], match[2], json)
  } catch (error) {
    if (error instanceof ApiError) return json({ error: error.message }, error.status)
    console.error(error)
    return json({ error: 'Внутрішня помилка сервера.' }, 500)
  }
}
