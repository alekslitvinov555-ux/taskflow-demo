import { authRoute, currentUser } from './auth.js'
import { HttpError, json } from './http.js'
import { resourceRoute } from './resources.js'
import { changeStatus } from './status.js'

export default {
  async fetch(request, env) {
    try {
      const path = new URL(request.url).pathname
      if (path === '/api/health' && request.method === 'GET') {
        return json({ ok: true })
      }
      if (path.startsWith('/api/auth/')) {
        return await authRoute(request, env.DB, path)
      }
      if (/^\/api\/(tasks|projects)(?:\/|$)/.test(path)) {
        const user = await currentUser(request, env.DB)
        const taskId = /^\/api\/tasks\/([^/]+)\/status$/.exec(path)?.[1]
        if (taskId) return await changeStatus(request, env.DB, taskId, user.id)
        return await resourceRoute(request, env.DB, path, user.id)
      }
      return json({ error: 'Маршрут не знайдено.' }, 404)
    } catch (error) {
      if (error instanceof HttpError) {
        return json({ error: error.message }, error.status)
      }
      console.error('Request failed', error.name)
      return json({ error: 'Внутрішня помилка сервера.' }, 500)
    }
  },
}
