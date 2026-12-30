const SESSION_KEY = 'taskflow.session'

export const session = {
  get: () => sessionStorage.getItem(SESSION_KEY),
  set: (token) => sessionStorage.setItem(SESSION_KEY, token),
  clear: () => sessionStorage.removeItem(SESSION_KEY),
}

export async function api(path, method = 'GET', data) {
  const token = session.get()
  const hasBody = data !== undefined
  let response
  try {
    response = await fetch(`/api${path}`, {
      method,
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
        ...(hasBody ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      ...(hasBody ? { body: JSON.stringify(data) } : {}),
    })
  } catch {
    throw new Error('Немає зв’язку із сервером.')
  }

  const result = await response.json().catch(() => null)
  if (!response.ok || result === null) {
    const error = new Error(result?.error ?? `Сервер недоступний (${response.status}).`)
    error.status = response.status
    if (response.status === 401 && !path.startsWith('/auth/login')) {
      session.clear()
      window.dispatchEvent(new Event('taskflow:unauthorized'))
    }
    throw error
  }
  return result
}
