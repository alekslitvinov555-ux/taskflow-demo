const API_BASE_URL = (
  import.meta.env.VITE_API_URL || 'http://localhost:8787'
).replace(/\/$/, '')

async function request(path, method = 'GET', data) {
  const options = { method, headers: { Accept: 'application/json' } }
  if (data !== undefined) {
    options.headers['Content-Type'] = 'application/json'
    options.body = JSON.stringify(data)
  }

  const response = await fetch(`${API_BASE_URL}/api${path}`, options)
  if (response.status === 204) return null
  const payload = await response.json().catch(() => null)
  if (!response.ok) {
    throw new Error(payload?.error || `Помилка сервера: ${response.status}`)
  }
  return payload?.data ?? payload
}

function makeResource(name) {
  const collection = `/${name}`
  const item = (id) => `${collection}/${encodeURIComponent(id)}`
  return {
    list: (params = {}) => {
      const query = new URLSearchParams()
      if (params.status) query.set('status', params.status)
      if (params.q) query.set('q', params.q)
      const suffix = query.toString()
      return request(`${collection}${suffix ? `?${suffix}` : ''}`)
    },
    get: (id) => request(item(id)),
    create: (data) => request(collection, 'POST', data),
    update: (id, data) => request(item(id), 'PUT', data),
    remove: (id) => request(item(id), 'DELETE'),
  }
}

export const projectsApi = makeResource('projects')
export const tasksApi = makeResource('tasks')
