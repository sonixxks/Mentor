import { http, HttpResponse } from 'msw'
import type { NotifyTarget, Severity, VerificationDecision } from '../../api/curator'
import type { WorkspaceStatus } from '../../api/workspaces'
import { curatorStore, saveCurator } from '../data/curator'
import type { MockPair } from '../data/curator'
import { MENTORS } from '../data/mentors'
import { API, currentUser, error, save, tokensFor, unauthorized, users } from '../db'

const DAY = 24 * 60 * 60 * 1000
const SEVERITY_ORDER: Record<Severity, number> = { red: 0, yellow: 1, green: 2 }
const STATUSES: WorkspaceStatus[] = ['active', 'paused', 'stagnation', 'completed']
const TARGETS: NotifyTarget[] = ['student', 'mentor', 'both']

function guard(request: Request) {
  const user = currentUser(request)
  if (!user) return unauthorized()
  if (user.role !== 'curator' && user.role !== 'admin') {
    return error(403, 'FORBIDDEN', 'Только для куратора')
  }
  return null
}

function severityOf(pair: MockPair): Severity {
  if (pair.status === 'stagnation' || pair.signals.length >= 2) return 'red'
  if (pair.signals.length === 1) return 'yellow'
  return 'green'
}

function daysAgo(days: number) {
  return new Date(Date.now() - days * DAY).toISOString()
}

function toRow(pair: MockPair) {
  return {
    id: pair.id,
    status: pair.status,
    severity: severityOf(pair),
    student_name: pair.student_name,
    mentor_name: pair.mentor_name,
    progress_percent: pair.progress_percent,
    started_at: daysAgo(pair.started_days_ago),
    last_activity_at: pair.inactive_days === null ? null : daysAgo(pair.inactive_days),
    signals: pair.signals,
  }
}

function findProfile(id: string) {
  return curatorStore.profiles.find((p) => p.id === id)
}

export const curatorHandlers = [
  http.post(`${API}/auth/invitation/accept`, async ({ request }) => {
    const body = (await request.json()) as { token?: string; new_password?: string }
    if (!body.token || body.token === 'expired') {
      return error(400, 'INVALID_TOKEN', 'Приглашение недействительно')
    }
    if (!body.new_password || body.new_password.length < 8) {
      return error(400, 'VALIDATION_ERROR', 'Пароль слишком короткий')
    }

    const curator =
      users.find((user) => user.role === 'curator' && !user.password) ??
      users.find((user) => user.role === 'curator')
    if (!curator) return error(400, 'INVALID_TOKEN', 'Приглашение недействительно')

    curator.password = body.new_password
    save()
    return HttpResponse.json(tokensFor(curator))
  }),

  http.get(`${API}/curator/workspaces`, ({ request }) => {
    const denied = guard(request)
    if (denied) return denied

    const url = new URL(request.url)
    const q = (url.searchParams.get('q') ?? '').trim().toLowerCase()
    const sort = url.searchParams.get('sort') ?? 'severity'
    const hasSignals = url.searchParams.get('has_signals') === 'true'

    const open = curatorStore.pairs.filter((p) => p.status !== 'completed')

    let rows = open.map(toRow)
    if (q) {
      rows = rows.filter(
        (r) => r.student_name.toLowerCase().includes(q) || r.mentor_name.toLowerCase().includes(q),
      )
    }
    if (hasSignals) rows = rows.filter((r) => r.signals.length > 0)

    rows.sort((a, b) => {
      if (sort === 'severity' && a.severity !== b.severity) {
        return SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]
      }
      return (b.last_activity_at ?? '').localeCompare(a.last_activity_at ?? '')
    })

    return HttpResponse.json({
      total: rows.length,
      page: 1,
      items: rows,
      counts: {
        total: open.length,
        active: open.filter((p) => p.status === 'active').length,
        paused: open.filter((p) => p.status === 'paused').length,
        stagnation: open.filter((p) => p.status === 'stagnation').length,
      },
    })
  }),

  http.patch(`${API}/curator/workspaces/:id/status`, async ({ params, request }) => {
    const denied = guard(request)
    if (denied) return denied

    const pair = curatorStore.pairs.find((p) => p.id === params.id)
    if (!pair) return error(404, 'NOT_FOUND', 'Пара не найдена')

    const body = (await request.json()) as { status?: WorkspaceStatus }
    if (!body.status || !STATUSES.includes(body.status)) {
      return error(400, 'VALIDATION_ERROR', 'Неизвестный статус')
    }

    pair.status = body.status
    saveCurator()
    return HttpResponse.json(toRow(pair))
  }),

  http.post(`${API}/curator/workspaces/:id/notify`, async ({ params, request }) => {
    const denied = guard(request)
    if (denied) return denied

    const pair = curatorStore.pairs.find((p) => p.id === params.id)
    if (!pair) return error(404, 'NOT_FOUND', 'Пара не найдена')

    const body = (await request.json()) as { target?: NotifyTarget; message?: string }
    if (!body.target || !TARGETS.includes(body.target) || !body.message?.trim()) {
      return error(400, 'VALIDATION_ERROR', 'Нужны получатель и текст')
    }

    return new HttpResponse(null, { status: 204 })
  }),

  http.get(`${API}/curator/profiles`, ({ request }) => {
    const denied = guard(request)
    if (denied) return denied

    const url = new URL(request.url)
    const needsHelp = url.searchParams.get('needs_help') === 'true'
    const verification = url.searchParams.get('verification_status')

    let items = curatorStore.profiles
    if (needsHelp) items = items.filter((p) => p.needs_curator_help)
    if (verification) items = items.filter((p) => p.verification_status === verification)

    return HttpResponse.json({ total: items.length, page: 1, items })
  }),

  http.patch(`${API}/curator/profiles/:id/help-resolved`, async ({ params, request }) => {
    const denied = guard(request)
    if (denied) return denied

    const profile = findProfile(String(params.id))
    if (!profile) return error(404, 'NOT_FOUND', 'Профиль не найден')

    const body = (await request.json()) as { comment?: string }
    if (!body.comment?.trim()) return error(400, 'VALIDATION_ERROR', 'Нужна причина')

    profile.needs_curator_help = false
    saveCurator()
    return HttpResponse.json(profile)
  }),

  http.patch(`${API}/curator/profiles/:id/verification`, async ({ params, request }) => {
    const denied = guard(request)
    if (denied) return denied

    const profile = findProfile(String(params.id))
    if (!profile || profile.role !== 'mentor') return error(404, 'NOT_FOUND', 'Профиль не найден')
    if (profile.verification_status !== 'pending') {
      return error(409, 'CONFLICT', 'Профиль уже проверен')
    }

    const body = (await request.json()) as { status?: VerificationDecision; comment?: string }
    if (body.status !== 'verified' && body.status !== 'rejected') {
      return error(400, 'VALIDATION_ERROR', 'Неизвестный статус')
    }
    if (body.status === 'rejected' && !body.comment?.trim()) {
      return error(400, 'VALIDATION_ERROR', 'Нужен комментарий')
    }

    profile.verification_status = body.status
    profile.is_published = body.status === 'verified'
    saveCurator()
    return HttpResponse.json(profile)
  }),

  http.post(
    `${API}/curator/profiles/:id/verification/request-documents`,
    async ({ params, request }) => {
      const denied = guard(request)
      if (denied) return denied

      const profile = findProfile(String(params.id))
      if (!profile || profile.role !== 'mentor') return error(404, 'NOT_FOUND', 'Профиль не найден')

      const body = (await request.json()) as { comment?: string }
      if (!body.comment?.trim()) return error(400, 'VALIDATION_ERROR', 'Нужен комментарий')

      return new HttpResponse(null, { status: 204 })
    },
  ),

  http.get(`${API}/curator/profiles/:id/candidates`, ({ params, request }) => {
    const denied = guard(request)
    if (denied) return denied

    const profile = findProfile(String(params.id))
    if (!profile || profile.role !== 'student') return error(404, 'NOT_FOUND', 'Профиль не найден')
    if (profile.id === 'cp-s3') return HttpResponse.json([])

    const candidates = MENTORS.filter((m) => m.free_slots > 0)
      .map((m, index) => ({
        ...m,
        match: m.match ?? {
          percent: 80 - index * 4,
          breakdown: { skills: 80, goals: 75, time: 70, style: 85 },
        },
      }))
      .sort((a, b) => b.match.percent - a.match.percent)
      .slice(0, 5)

    return HttpResponse.json(candidates)
  }),

  http.post(`${API}/curator/requests`, async ({ request }) => {
    const denied = guard(request)
    if (denied) return denied

    const body = (await request.json()) as { student_id?: string; mentor_id?: string }
    const student = curatorStore.profiles.find((p) => p.user_id === body.student_id)
    const mentor = MENTORS.find((m) => m.id === body.mentor_id)

    if (!student || !mentor) return error(404, 'NOT_FOUND', 'Ученик или наставник не найден')
    if (!student.needs_curator_help) return error(409, 'CONFLICT', 'Запрос уже обработан')
    if (mentor.free_slots < 1) {
      return error(409, 'MENTOR_LIMIT_REACHED', 'У наставника нет свободных мест')
    }

    student.needs_curator_help = false
    saveCurator()

    const now = new Date().toISOString()
    return HttpResponse.json(
      {
        id: `req-${Date.now()}`,
        student_id: student.user_id,
        mentor_id: mentor.id,
        status: 'pending',
        created_at: now,
        updated_at: now,
      },
      { status: 201 },
    )
  }),
]
