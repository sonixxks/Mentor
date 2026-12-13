import { http, HttpResponse } from 'msw'
import { API, currentUser, error, save, tokensFor, unauthorized, users } from '../db'
import type { MockUser } from '../db'

type RegisterBody = {
  role: 'student' | 'mentor'
  email: string
  password: string
  first_name: string
  last_name: string
  middle_name?: string
}

const pending = new Map<string, RegisterBody>()

const codeSent = { expires_in_seconds: 600, resend_after_seconds: 60 }

const isBadCode = (code: string) => code === '000000'

const YANDEX_EMAIL = 'yandex@test.ru'

export const authHandlers = [
  http.post(`${API}/auth/register`, async ({ request }) => {
    const body = (await request.json()) as RegisterBody
    if (users.some((user) => user.email === body.email)) {
      return error(409, 'CONFLICT', 'Аккаунт с такой почтой уже существует')
    }
    pending.set(body.email, body)
    return HttpResponse.json(codeSent)
  }),

  http.post(`${API}/auth/verify-email`, async ({ request }) => {
    const { email, code } = (await request.json()) as { email: string; code: string }
    const data = pending.get(email)
    if (!data || isBadCode(code)) {
      return error(400, 'INVALID_CODE', 'Неверный или просроченный код')
    }
    const user: MockUser = {
      id: crypto.randomUUID(),
      email,
      password: data.password,
      role: data.role,
      profile: {
        first_name: data.first_name,
        last_name: data.last_name,
        middle_name: data.middle_name,
        onboarding_completed: false,
      },
    }
    users.push(user)
    save()
    pending.delete(email)
    return HttpResponse.json(tokensFor(user), { status: 201 })
  }),

  http.post(`${API}/auth/resend-code`, () => HttpResponse.json(codeSent)),

  http.post(`${API}/auth/login`, async ({ request }) => {
    const { email, password } = (await request.json()) as { email: string; password: string }
    const user = users.find((item) => item.email === email && item.password === password)
    if (!user) return error(401, 'UNAUTHORIZED', 'Неверная почта или пароль')
    return HttpResponse.json(tokensFor(user))
  }),

  http.post(`${API}/auth/yandex`, async ({ request }) => {
    const body = (await request.json()) as {
      role?: 'student' | 'mentor'
      terms_accepted?: boolean
    }

    const existing = users.find((user) => user.email === YANDEX_EMAIL)
    if (existing) return HttpResponse.json(tokensFor(existing))

    if (!body.role || !body.terms_accepted) {
      return error(409, 'ROLE_REQUIRED', 'Выберите роль и примите условия, чтобы создать аккаунт')
    }

    const user: MockUser = {
      id: crypto.randomUUID(),
      email: YANDEX_EMAIL,
      password: '',
      role: body.role,
      profile: { first_name: 'Яна', last_name: 'Тестова', onboarding_completed: false },
    }
    users.push(user)
    save()
    return HttpResponse.json(tokensFor(user), { status: 201 })
  }),

  http.post(`${API}/auth/refresh`, async ({ request }) => {
    const { refresh_token } = (await request.json()) as { refresh_token: string }
    const user = users.find((item) => `refresh-${item.id}` === refresh_token)
    if (!user) return unauthorized()
    return HttpResponse.json(tokensFor(user))
  }),

  http.get(`${API}/users/me`, ({ request }) => {
    const user = currentUser(request)
    if (!user) return unauthorized()
    return HttpResponse.json({
      id: user.id,
      email: user.email,
      role: user.role,
      has_password: true,
      password_changed_at: user.profile.password_changed_at ?? null,
    })
  }),

  http.post(`${API}/users/me/email/change-request`, async ({ request }) => {
    const user = currentUser(request)
    if (!user) return unauthorized()
    const body = (await request.json()) as { new_email?: string; password?: string }
    const email = body.new_email?.trim().toLowerCase() ?? ''
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return error(400, 'VALIDATION_ERROR', 'Некорректная почта')
    }
    if (body.password !== user.password) {
      return error(400, 'VALIDATION_ERROR', 'неверный пароль')
    }
    if (users.some((item) => item.email === email)) {
      return error(409, 'CONFLICT', 'Почта уже занята')
    }
    return HttpResponse.json(codeSent)
  }),

  http.post(`${API}/users/me/email/confirm`, async ({ request }) => {
    const user = currentUser(request)
    if (!user) return unauthorized()
    const body = (await request.json()) as { new_email?: string; code?: string }
    if (!body.new_email || !body.code || isBadCode(body.code)) {
      return error(400, 'INVALID_CODE', 'Неверный код')
    }
    user.email = body.new_email.trim().toLowerCase()
    save()
    return HttpResponse.json({
      id: user.id,
      email: user.email,
      role: user.role,
      has_password: true,
      password_changed_at: user.profile.password_changed_at ?? null,
    })
  }),

  http.post(`${API}/users/me/password`, async ({ request }) => {
    const user = currentUser(request)
    if (!user) return unauthorized()
    const body = (await request.json()) as { current_password?: string; new_password?: string }
    if (!body.current_password) return error(400, 'VALIDATION_ERROR', 'укажите текущий пароль')
    if (body.current_password !== user.password) {
      return error(400, 'VALIDATION_ERROR', 'неверный текущий пароль')
    }
    if (!body.new_password || body.new_password.length < 8) {
      return error(400, 'VALIDATION_ERROR', 'новый пароль должен содержать не менее 8 символов')
    }
    user.password = body.new_password
    user.profile.password_changed_at = new Date().toISOString()
    save()
    return new HttpResponse(null, { status: 204 })
  }),

  http.post(`${API}/auth/password/forgot`, () => HttpResponse.json(codeSent)),

  http.post(`${API}/auth/password/verify-code`, async ({ request }) => {
    const { code } = (await request.json()) as { code: string }
    if (isBadCode(code)) return error(400, 'INVALID_CODE', 'Неверный код')
    return new HttpResponse(null, { status: 204 })
  }),

  http.post(`${API}/auth/password/reset`, async ({ request }) => {
    const body = (await request.json()) as { email: string; code: string; new_password: string }
    const user = users.find((item) => item.email === body.email)
    if (!user || isBadCode(body.code)) return error(400, 'INVALID_CODE', 'Неверный код')
    user.password = body.new_password
    save()
    return HttpResponse.json(tokensFor(user))
  }),
]
