import { apiFetch } from './client'

export type MeetingNote = {
  id: string
  title: string
  content: string
  meeting_date: string
  author_id: string
  created_at: string
  updated_at?: string
}

export type NoteInput = {
  title?: string
  content?: string
  meeting_date?: string
}

export function getNotes(workspaceId: string) {
  return apiFetch<MeetingNote[]>(`/workspaces/${workspaceId}/notes`)
}

export function createNote(workspaceId: string, input: Required<NoteInput>) {
  return apiFetch<MeetingNote>(`/workspaces/${workspaceId}/notes`, {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export function updateNote(noteId: string, input: NoteInput) {
  return apiFetch<MeetingNote>(`/notes/${noteId}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  })
}

export function deleteNote(noteId: string) {
  return apiFetch<void>(`/notes/${noteId}`, { method: 'DELETE' })
}
