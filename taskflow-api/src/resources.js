import { HttpError, json, readBody, textValue } from './http.js'

const statuses = ['todo', 'in_progress', 'done']
const priorities = ['low', 'medium', 'high']

// Назви таблиць і колонок беруться лише з цього списку.
const resources = {
  projects: ['name', 'description'],
  tasks: ['title', 'description', 'status', 'priority', 'projectId'],
}

function choice(value, allowed, message) {
  if (!allowed.includes(value)) throw new HttpError(400, message)
  return value
}

async function readValues(db, table, data, owner) {
  const description = textValue(data.description ?? '', 'description', 2000, false)
  if (table === 'projects') {
    return [textValue(data.name, 'name', 100), description]
  }
  const title = textValue(data.title, 'title', 150)
  const status = choice(data.status ?? 'todo', statuses, 'Невідомий статус завдання.')
  const priority = choice(data.priority ?? 'medium', priorities, 'Невідомий пріоритет завдання.')
  const projectId = data.projectId ?? null
  if (projectId !== null) {
    if (typeof projectId !== 'string' || !projectId) {
      throw new HttpError(400, 'Некоректний ідентифікатор проєкту.')
    }
    const project = await db.prepare('SELECT id FROM projects WHERE id = ? AND owner_id = ?')
      .bind(projectId, owner).first()
    if (!project) throw new HttpError(404, 'Проєкт не знайдено.')
  }
  return [title, description, status, priority, projectId]
}

async function listRows(request, db, table, owner) {
  const where = ['owner_id = ?']
  const values = [owner]
  if (table === 'tasks') {
    const params = new URL(request.url).searchParams
    const status = params.get('status')
    const query = (params.get('q') ?? '').trim()
    if (status) {
      where.push('status = ?')
      values.push(choice(status, statuses, 'Невідомий статус фільтра.'))
    }
    if (query) {
      if (query.length > 100) throw new HttpError(400, 'Пошуковий текст задовгий.')
      where.push('(title LIKE ? OR description LIKE ?)')
      values.push(`%${query}%`, `%${query}%`)
    }
  }
  const { results } = await db.prepare(
    `SELECT * FROM ${table} WHERE ${where.join(' AND ')} ORDER BY createdAt DESC, id DESC`,
  ).bind(...values).all()
  return json(results)
}

function found(row) {
  if (!row) throw new HttpError(404, 'Запис не знайдено.')
  return row
}

export async function resourceRoute(request, db, path, owner) {
  const match = /^\/api\/(tasks|projects)(?:\/([^/]+))?\/?$/.exec(path)
  if (!match) throw new HttpError(404, 'Маршрут не знайдено.')
  const [, table, id] = match
  const fields = resources[table]
  const { method } = request

  if (method === 'GET' && !id) return listRows(request, db, table, owner)

  if (method === 'GET') {
    return json(found(await db.prepare(
      `SELECT * FROM ${table} WHERE id = ? AND owner_id = ?`,
    ).bind(id, owner).first()))
  }

  if (method === 'POST' && !id) {
    const values = await readValues(db, table, await readBody(request), owner)
    const now = new Date().toISOString()
    const columns = ['id', ...fields, 'createdAt', 'updatedAt', 'owner_id']
    const row = await db.prepare(
      `INSERT INTO ${table} (${columns.join(', ')})
       VALUES (${columns.map(() => '?').join(', ')}) RETURNING *`,
    ).bind(crypto.randomUUID(), ...values, now, now, owner).first()
    return json(row, 201)
  }

  if (method === 'PUT' && id) {
    const values = await readValues(db, table, await readBody(request), owner)
    const assignments = fields.map((field) => `${field} = ?`).join(', ')
    return json(found(await db.prepare(
      `UPDATE ${table} SET ${assignments}, updatedAt = ?
       WHERE id = ? AND owner_id = ? RETURNING *`,
    ).bind(...values, new Date().toISOString(), id, owner).first()))
  }

  if (method === 'DELETE' && id) {
    if (table === 'projects') {
      const task = await db.prepare(
        'SELECT id FROM tasks WHERE projectId = ? AND owner_id = ? LIMIT 1',
      ).bind(id, owner).first()
      if (task) throw new HttpError(409, 'У проєкті є завдання. Спочатку видаліть або перенесіть їх.')
    }
    const result = await db.prepare(`DELETE FROM ${table} WHERE id = ? AND owner_id = ?`)
      .bind(id, owner).run()
    if (!result.meta.changes) throw new HttpError(404, 'Запис не знайдено.')
    return json({ ok: true })
  }

  throw new HttpError(405, 'HTTP-метод не підтримується.')
}
