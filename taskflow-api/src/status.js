import { HttpError, json, readBody } from './http.js'

const statuses = ['todo', 'in_progress', 'done']

export async function changeStatus(request, db, id, owner) {
  if (request.method !== 'PATCH') throw new HttpError(405, 'HTTP-метод не підтримується.')

  const { status, version } = await readBody(request)
  if (!statuses.includes(status) || !Number.isSafeInteger(version) || version < 0) {
    throw new HttpError(400, 'Некоректний статус або версія.')
  }

  const result = await db.prepare(
    `UPDATE tasks SET status = ?
     WHERE id = ? AND owner_id = ? AND status_version = ?`,
  ).bind(status, id, owner, version).run()
  if (result.meta.changes) return json({ ok: true })

  // Рядок не оновлено: це повтор, конфлікт або недоступна картка.
  const task = await db.prepare('SELECT status FROM tasks WHERE id = ? AND owner_id = ?')
    .bind(id, owner).first()
  if (!task) throw new HttpError(404, 'Завдання не знайдено.')
  if (task.status === status) return json({ ok: true })
  throw new HttpError(409, 'Статус уже змінено на сервері.')
}
