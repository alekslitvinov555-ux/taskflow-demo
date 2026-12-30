export class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

export function json(data, status = 200) {
  return Response.json(data, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  })
}

export async function readBody(request) {
  if (!request.headers.get('Content-Type')?.includes('application/json')) {
    throw new HttpError(415, 'Потрібен Content-Type application/json.')
  }
  let data
  try {
    data = await request.json()
  } catch {
    throw new HttpError(400, 'Некоректний JSON.')
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new HttpError(400, 'Очікується JSON-об’єкт.')
  }
  return data
}

export function textValue(value, field, max, required = true) {
  if (typeof value !== 'string') {
    throw new HttpError(400, `Поле ${field} має бути текстом.`)
  }
  const text = value.trim()
  if ((required && !text) || text.length > max) {
    throw new HttpError(400, `Перевірте довжину поля ${field}.`)
  }
  return text
}
