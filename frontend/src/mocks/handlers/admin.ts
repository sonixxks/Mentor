import { http, HttpResponse } from 'msw'
import type { AdminStatus, AdminUser, CuratorInput } from '../../api/admin'
import { curatorStore } from '../data/curator'
import { MENTORS } from '../data/mentors'
import { MENTOR_ID_BY_USER } from '../data/requests'
import { store } from '../data/workspaces'
import { API, currentUser, error, save, unauthorized, users } from '../db'
import type { MockUser } from '../db'

const DAY = 24 * 60 * 60 * 1000

function daysAgo(days: number) {
  return new Date(Date.now() - days * DAY).toISOString()
}

function statusOf(user: MockUser): AdminStatus {
  if (user.role === 'curator' && !user.password) return 'invited'
  if (user.role === 'mentor' && user.profile.is_published === false) return 'hidden'
  if (user.role === 'student' && user.profile.needs_curator_help === true) return 'awaiting_match'
  return 'active'
}

function allUsers(): AdminUser[] {
  const own: AdminUser[] = users.map((user, index) => ({
    id: user.id,
    first_name: String(user.profile.first_name ?? ''),
    last_name: String(user.profile.last_name ?? ''),
    email: user.email,
    role: user.role,
    status: statusOf(user),
    created_at: String(user.profile.created_at ?? daysAgo(40 - index)),
  }))

  const linked = new Set(Object.values(MENTOR_ID_BY_USER))
  const catalog: AdminUser[] = MENTORS.filter((mentor) => !linked.has(mentor.id)).map(
    (mentor, index) => ({
      id: `adm-${mentor.id}`,
      first_name: mentor.first_name,
      last_name: mentor.last_name,
      email: `${mentor.id}@mentor.test`,
      role: 'mentor',
      status: 'active',
      created_at: daysAgo(60 + index * 3),
    }),
  )

  const fromCurator: AdminUser[] = curatorStore.profiles.map((profile, index) => ({
    id: `adm-${profile.id}`,
    first_name: profile.first_name ?? '',
    last_name: profile.last_name ?? '',
    email: profile.email,
    role: profile.role === 'mentor' ? 'mentor' : 'student',
    status:
      profile.role === 'mentor'
        ? profile.verification_status === 'verified'
          ? 'active'
          : 'hidden'
        : profile.needs_curator_help
          ? 'awaiting_match'
          : 'active',
    created_at: daysAgo(5 + index * 2),
  }))

  return [...own, ...catalog, ...fromCurator].sort((a, b) =>
    b.created_at.localeCompare(a.created_at),
  )
}

function guard(request: Request) {
  const user = currentUser(request)
  if (!user) return unauthorized()
  if (user.role !== 'admin') return error(403, 'FORBIDDEN', 'Только для администратора')
  return null
}

export const adminHandlers = [
  http.get(`${API}/admin/users`, ({ request }) => {
    const denied = guard(request)
    if (denied) return denied

    const url = new URL(request.url)
    const role = url.searchParams.get('role')
    const q = (url.searchParams.get('q') ?? '').trim().toLowerCase()
    const page = Math.max(1, Number(url.searchParams.get('page') ?? 1))
    const limit = Math.min(100, Number(url.searchParams.get('limit') ?? 20))

    const everyone = allUsers().filter((user) => user.role !== 'admin')
    let items = everyone
    if (role) items = items.filter((user) => user.role === role)
    if (q) {
      items = items.filter((user) =>
        `${user.first_name} ${user.last_name} ${user.email}`.toLowerCase().includes(q),
      )
    }

    return HttpResponse.json({
      total: items.length,
      page,
      items: items.slice((page - 1) * limit, page * limit),
      counts: {
        students: everyone.filter((user) => user.role === 'student').length,
        mentors: everyone.filter((user) => user.role === 'mentor').length,
        curators: everyone.filter((user) => user.role === 'curator').length,
        active_pairs:
          store.workspaces.filter((ws) => ws.status === 'active').length +
          curatorStore.pairs.filter((pair) => pair.status !== 'completed').length,
      },
    })
  }),

  http.post(`${API}/admin/curators`, async ({ request }) => {
    const denied = guard(request)
    if (denied) return denied

    const body = (await request.json()) as Partial<CuratorInput>
    const email = body.email?.trim().toLowerCase() ?? ''
    if (
      !body.first_name?.trim() ||
      !body.last_name?.trim() ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ) {
      return error(400, 'VALIDATION_ERROR', 'Нужны имя, фамилия и почта')
    }

    const existing = users.find((user) => user.email === email)
    if (existing && existing.role === 'curator' && !existing.password) {
      const item = allUsers().find((user) => user.id === existing.id)
      return HttpResponse.json(item, { status: 200 })
    }
    if (existing || allUsers().some((user) => user.email === email)) {
      return error(409, 'CONFLICT', 'Почта уже используется')
    }

    const created: MockUser = {
      id: `u-curator-${Date.now()}`,
      email,
      password: '',
      role: 'curator',
      profile: {
        first_name: body.first_name.trim(),
        last_name: body.last_name.trim(),
        onboarding_completed: true,
        created_at: new Date().toISOString(),
      },
    }
    users.push(created)
    save()
    return HttpResponse.json(
      allUsers().find((user) => user.id === created.id),
      { status: 201 },
    )
  }),
]
