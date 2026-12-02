import { http, HttpResponse } from 'msw'
import type { PackageInput } from '../../api/packages'
import type { ServicePackage } from '../../api/mentors'
import { packages, savePackages } from '../data/packages'
import { API, currentUser, error, unauthorized } from '../db'
import type { MockUser } from '../db'

function mine(user: MockUser) {
  packages[user.id] = packages[user.id] ?? []
  return packages[user.id]
}

function missingForPublish(item: ServicePackage) {
  const missing: string[] = []
  if (!item.title?.trim()) missing.push('title')
  if (item.price === undefined || item.price === null) missing.push('price')
  if (!item.session_count) missing.push('session_count')
  return missing
}

function guard(request: Request) {
  const user = currentUser(request)
  if (!user) return { denied: unauthorized() }
  if (user.role !== 'mentor') return { denied: error(403, 'FORBIDDEN', 'Только для наставника') }
  return { user }
}

export const packageHandlers = [
  http.get(`${API}/profiles/me/packages`, ({ request }) => {
    const { user, denied } = guard(request)
    if (!user) return denied
    return HttpResponse.json(mine(user).filter((item) => item.status !== 'archived'))
  }),

  http.post(`${API}/profiles/me/packages`, async ({ request }) => {
    const { user, denied } = guard(request)
    if (!user) return denied

    const body = (await request.json()) as PackageInput
    if (!body.title?.trim()) return error(400, 'VALIDATION_ERROR', 'Нужно название')

    const created: ServicePackage = {
      id: crypto.randomUUID(),
      title: body.title.trim(),
      description: body.description,
      result: body.result,
      price: body.price,
      session_count: body.session_count,
      skills: body.skills ?? [],
      status: 'draft',
      pairs_count: 0,
    }
    mine(user).push(created)
    savePackages()
    return HttpResponse.json(created, { status: 201 })
  }),

  http.patch(`${API}/packages/:id`, async ({ params, request }) => {
    const { user, denied } = guard(request)
    if (!user) return denied

    const item = mine(user).find((pkg) => pkg.id === params.id && pkg.status !== 'archived')
    if (!item) return error(404, 'NOT_FOUND', 'Программа не найдена')

    const body = (await request.json()) as PackageInput
    const next = { ...item, ...body }
    if (next.status === 'published') {
      const missing = missingForPublish(next)
      if (missing.length > 0) {
        return error(400, 'VALIDATION_ERROR', `Для публикации заполните: ${missing.join(', ')}`)
      }
    }

    Object.assign(item, next)
    savePackages()
    return HttpResponse.json(item)
  }),

  http.delete(`${API}/packages/:id`, ({ params, request }) => {
    const { user, denied } = guard(request)
    if (!user) return denied

    const item = mine(user).find((pkg) => pkg.id === params.id)
    if (!item) return error(404, 'NOT_FOUND', 'Программа не найдена')

    item.status = 'archived'
    savePackages()
    return new HttpResponse(null, { status: 204 })
  }),
]
