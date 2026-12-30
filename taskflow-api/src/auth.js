import { Buffer } from 'node:buffer'
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { HttpError, json, readBody } from './http.js'

const SESSION_SECONDS = 8 * 60 * 60
const derive = promisify(scrypt)
const hashToken = (token) => createHash('sha256').update(token).digest('hex')
const now = () => Math.floor(Date.now() / 1000)

function passwordKey(password, salt) {
  return derive(password, Buffer.from(salt, 'hex'), 32, {
    N: 16384,
    r: 8,
    p: 5,
    maxmem: 64 * 1024 * 1024,
  })
}

function credentials(data) {
  const email = typeof data.email === 'string' ? data.email.trim().toLowerCase() : ''
  const { password } = data
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new HttpError(400, 'Введіть правильний email.')
  }
  if (typeof password !== 'string' || password.length < 12 || password.length > 128) {
    throw new HttpError(400, 'Пароль має містити від 12 до 128 символів.')
  }
  return { email, password }
}

async function startSession(db, user) {
  const token = randomBytes(32).toString('hex')
  await db.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(now()).run()
  await db.prepare(
    'INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)',
  ).bind(hashToken(token), user.id, now() + SESSION_SECONDS).run()
  return { token, user: { id: user.id, email: user.email } }
}

export async function currentUser(request, db) {
  const token = request.headers.get('Authorization')
    ?.match(/^Bearer ([a-f0-9]{64})$/)?.[1]
  if (!token) throw new HttpError(401, 'Потрібно увійти.')
  const tokenHash = hashToken(token)
  const user = await db.prepare(
    `SELECT u.id, u.email FROM sessions s JOIN users u ON s.user_id = u.id
     WHERE s.token_hash = ? AND s.expires_at > ?`,
  ).bind(tokenHash, now()).first()
  if (!user) throw new HttpError(401, 'Сеанс недійсний або завершився.')
  return { ...user, tokenHash }
}

async function register(request, db) {
  const { email, password } = credentials(await readBody(request))
  const salt = randomBytes(16).toString('hex')
  const passwordHash = (await passwordKey(password, salt)).toString('hex')
  const user = { id: crypto.randomUUID(), email }
  const result = await db.prepare(
    `INSERT INTO users (id, email, password_hash, salt) VALUES (?, ?, ?, ?)
     ON CONFLICT(email) DO NOTHING`,
  ).bind(user.id, email, passwordHash, salt).run()
  if (!result.meta.changes) throw new HttpError(409, 'Цей email уже зареєстровано.')
  return json(await startSession(db, user), 201)
}

async function login(request, db) {
  const { email, password } = credentials(await readBody(request))
  const user = await db.prepare('SELECT * FROM users WHERE email = ?').bind(email).first()
  // Для невідомого email теж рахуємо scrypt, щоб час відповіді був подібним.
  const actual = await passwordKey(password, user?.salt ?? '00'.repeat(16))
  const expected = Buffer.from(user?.password_hash ?? '00'.repeat(32), 'hex')
  if (!timingSafeEqual(actual, expected) || !user) {
    throw new HttpError(401, 'Неправильний email або пароль.')
  }
  return json(await startSession(db, user))
}

export async function authRoute(request, db, path) {
  const route = `${request.method} ${path}`
  if (route === 'POST /api/auth/register') return register(request, db)
  if (route === 'POST /api/auth/login') return login(request, db)
  if (route === 'GET /api/auth/me') {
    const { id, email } = await currentUser(request, db)
    return json({ id, email })
  }
  if (route === 'POST /api/auth/logout') {
    const { tokenHash } = await currentUser(request, db)
    await db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run()
    return json({ ok: true })
  }
  throw new HttpError(404, 'Маршрут не знайдено.')
}
