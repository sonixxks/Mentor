import type { MeetingNote } from '../../api/notes'

export type MockNote = MeetingNote & { workspace_id: string }

const KEY = 'mock-notes'

function load(): MockNote[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]')
  } catch {
    return []
  }
}

export const notes: MockNote[] = load()

const SEEDED_KEY = 'mock-notes-seeded'

function loadSeeded(): string[] {
  try {
    return JSON.parse(localStorage.getItem(SEEDED_KEY) ?? '[]')
  } catch {
    return []
  }
}

export const seeded: string[] = loadSeeded()

export function saveNotes() {
  localStorage.setItem(KEY, JSON.stringify(notes))
  localStorage.setItem(SEEDED_KEY, JSON.stringify(seeded))
}

export function sampleNote(workspaceId: string, authorId: string): MockNote {
  const date = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000)
  date.setUTCHours(13, 0, 0, 0)
  const iso = date.toISOString()
  return {
    id: `note-${workspaceId}`,
    workspace_id: workspaceId,
    title: 'Знакомство и цели',
    content:
      '## Повестка\n1. Цель на ближайшие месяцы\n2. Что уже получается\n3. План первых задач\n\n## Итоги и договорённости\nОсновная цель — **проект для портфолио**.\n- [x] Выбрать тему проекта\n- [ ] Собрать датасет `v1`\n- [ ] Договориться о времени встреч',
    meeting_date: iso,
    author_id: authorId,
    created_at: iso,
    updated_at: iso,
  }
}
