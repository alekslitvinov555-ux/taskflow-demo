// Потрібен запущений локальний Worker: npm run build, потім npm run local.
import assert from 'node:assert/strict'
import test from 'node:test'

const base = process.env.TASKFLOW_URL ?? 'http://127.0.0.1:8787'

async function call(method, path, token, data) {
  const response = await fetch(`${base}/api${path}`, {
    method,
    headers: {
      ...(data ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(data ? { body: JSON.stringify(data) } : {}),
  })
  return { status: response.status, body: await response.json() }
}

async function account(name) {
  const { status, body } = await call('POST', '/auth/register', null, {
    email: `${name}-${crypto.randomUUID()}@example.test`,
    password: crypto.randomUUID(),
  })
  assert.equal(status, 201)
  return body.token
}

test('зміна статусу з перевіркою версії та власника', async (t) => {
  const [a, b] = [await account('a'), await account('b')]
  const { body: task } = await call('POST', '/tasks', a, { title: 'Перевірити мобільну версію' })
  const patch = (token, status, version) =>
    call('PATCH', `/tasks/${task.id}/status`, token, { status, version })
  const state = async () => {
    const { body } = await call('GET', `/tasks/${task.id}`, a)
    return [body.status, body.status_version]
  }

  await t.test('перший перехід: 200, версія 1', async () => {
    assert.deepEqual(await state(), ['todo', 0])
    assert.equal((await patch(a, 'in_progress', 0)).status, 200)
    assert.deepEqual(await state(), ['in_progress', 1])
  })
  await t.test('повтор зі старою версією: 200, версія та сама', async () => {
    assert.equal((await patch(a, 'in_progress', 0)).status, 200)
    assert.deepEqual(await state(), ['in_progress', 1])
  })
  await t.test('застаріла версія та інший статус: 409', async () => {
    assert.equal((await patch(a, 'done', 0)).status, 409)
    assert.deepEqual(await state(), ['in_progress', 1])
  })
  await t.test('чужий акаунт: 404, без токена: 401', async () => {
    assert.equal((await patch(b, 'done', 1)).status, 404)
    assert.equal((await patch(null, 'done', 1)).status, 401)
    assert.deepEqual(await state(), ['in_progress', 1])
  })
  await t.test('некоректні дані: 400, інший метод: 405', async () => {
    assert.equal((await patch(a, 'archived', 1)).status, 400)
    assert.equal((await patch(a, 'done', -1)).status, 400)
    assert.equal((await patch(a, 'done', '1')).status, 400)
    assert.equal((await call('POST', `/tasks/${task.id}/status`, a, {})).status, 405)
  })
  await t.test('форма: опис не змінює версію, статус змінює', async () => {
    const form = { title: task.title, priority: 'medium', projectId: null }
    await call('PUT', `/tasks/${task.id}`, a, { ...form, status: 'in_progress', description: 'Новий' })
    assert.deepEqual(await state(), ['in_progress', 1])
    await call('PUT', `/tasks/${task.id}`, a, { ...form, status: 'done', description: 'Новий' })
    assert.deepEqual(await state(), ['done', 2])
  })
  await t.test('видалена картка: 404', async () => {
    assert.equal((await call('DELETE', `/tasks/${task.id}`, a)).status, 200)
    assert.equal((await patch(a, 'todo', 2)).status, 404)
  })
})
