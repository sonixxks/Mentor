import { http, HttpResponse } from 'msw'
import type { NoteInput } from '../../api/notes'
import { notes, sampleNote, saveNotes, seeded } from '../data/notes'
import { MENTOR_ID_BY_USER } from '../data/requests'
import { store } from '../data/workspaces'
import { API, currentUser, error, unauthorized } from '../db'
import type { MockUser } from '../db'

function canOpen(user: MockUser, workspaceId: string) {
  const ws = store.workspaces.find((item) => item.id === workspaceId)
  if (!ws) return false
  if (user.role === 'student') return ws.student_id === user.id
  if (user.role === 'mentor') return ws.mentor_id === MENTOR_ID_BY_USER[user.id]
  return false
}

function response(note: (typeof notes)[number]) {
  const { workspace_id, ...rest } = note
  return rest
}

export const noteHandlers = [
  http.get(`${API}/workspaces/:id/notes`, ({ params, request }) => {
    const user = currentUser(request)
    if (!user) return unauthorized()
    const workspaceId = String(params.id)
    if (!canOpen(user, workspaceId)) return error(403, 'FORBIDDEN', 'Нет доступа')

    if (!seeded.includes(workspaceId)) {
      seeded.push(workspaceId)
      notes.push(sampleNote(workspaceId, user.id))
      saveNotes()
    }

    const list = notes
      .filter((note) => note.workspace_id === workspaceId)
      .sort((a, b) => b.meeting_date.localeCompare(a.meeting_date))
      .map(response)
    return HttpResponse.json(list)
  }),

  http.post(`${API}/workspaces/:id/notes`, async ({ params, request }) => {
    const user = currentUser(request)
    if (!user) return unauthorized()
    const workspaceId = String(params.id)
    if (!canOpen(user, workspaceId)) return error(403, 'FORBIDDEN', 'Нет доступа')

    const body = (await request.json()) as NoteInput
    if (!body.title?.trim() || body.content === undefined || !body.meeting_date) {
      return error(400, 'VALIDATION_ERROR', 'Нужны название, текст и дата')
    }

    const now = new Date().toISOString()
    const note = {
      id: crypto.randomUUID(),
      workspace_id: workspaceId,
      title: body.title.trim(),
      content: body.content,
      meeting_date: body.meeting_date,
      author_id: user.id,
      created_at: now,
      updated_at: now,
    }
    notes.push(note)
    saveNotes()
    return HttpResponse.json(response(note), { status: 201 })
  }),

  http.patch(`${API}/notes/:noteId`, async ({ params, request }) => {
    const user = currentUser(request)
    if (!user) return unauthorized()
    const note = notes.find((item) => item.id === params.noteId)
    if (!note) return error(404, 'NOT_FOUND', 'Заметка не найдена')
    if (!canOpen(user, note.workspace_id)) return error(403, 'FORBIDDEN', 'Нет доступа')

    const body = (await request.json()) as NoteInput
    if (body.title !== undefined && !body.title.trim()) {
      return error(400, 'VALIDATION_ERROR', 'Нужно название')
    }
    Object.assign(note, body, { updated_at: new Date().toISOString() })
    saveNotes()
    return HttpResponse.json(response(note))
  }),

  http.delete(`${API}/notes/:noteId`, ({ params, request }) => {
    const user = currentUser(request)
    if (!user) return unauthorized()
    const index = notes.findIndex((item) => item.id === params.noteId)
    if (index < 0) return error(404, 'NOT_FOUND', 'Заметка не найдена')
    if (!canOpen(user, notes[index].workspace_id)) return error(403, 'FORBIDDEN', 'Нет доступа')

    notes.splice(index, 1)
    saveNotes()
    return new HttpResponse(null, { status: 204 })
  }),
]
