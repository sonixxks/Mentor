import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { clsx } from 'clsx'
import { useState } from 'react'
import { createNote, getNotes } from '../../api/notes'
import type { MeetingNote } from '../../api/notes'
import { fromEkb, todayEkb } from '../../lib/dates'
import { errorMessage } from '../../lib/errorMessage'
import { Button } from '../ui/Button'
import { NoteEditor } from './NoteEditor'
import styles from './MeetingNotes.module.css'

const TEMPLATE = '## Повестка\n1. \n\n## Итоги и договорённости\n- [ ] '

function noteDate(iso: string) {
  const text = new Date(iso).toLocaleDateString('ru-RU', {
    weekday: 'short',
    day: 'numeric',
    month: 'long',
    timeZone: 'Asia/Yekaterinburg',
  })
  return text[0].toUpperCase() + text.slice(1)
}

type MeetingNotesProps = {
  workspaceId: string
}

export function MeetingNotes({ workspaceId }: MeetingNotesProps) {
  const queryClient = useQueryClient()
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const notes = useQuery({
    queryKey: ['notes', workspaceId],
    queryFn: () => getNotes(workspaceId),
  })

  const create = useMutation({
    mutationFn: () =>
      createNote(workspaceId, {
        title: 'Новая встреча',
        content: TEMPLATE,
        meeting_date: fromEkb(todayEkb(), '12:00'),
      }),
    onSuccess: (created) => {
      queryClient.setQueryData<MeetingNote[]>(['notes', workspaceId], (old) => [
        created,
        ...(old ?? []),
      ])
      setSelectedId(created.id)
    },
  })

  const list = [...(notes.data ?? [])].sort((a, b) => b.meeting_date.localeCompare(a.meeting_date))
  const selected = list.find((note) => note.id === selectedId) ?? list[0]

  if (notes.isPending) return <p className={styles.state}>Загружаем заметки…</p>

  if (notes.isError) {
    return (
      <div className={styles.state}>
        <p>Не удалось загрузить заметки.</p>
        <Button variant="secondary" onClick={() => notes.refetch()}>
          Попробовать ещё раз
        </Button>
      </div>
    )
  }

  return (
    <div className={styles.layout}>
      <aside className={styles.list}>
        <button
          type="button"
          className={styles.newNote}
          disabled={create.isPending}
          onClick={() => create.mutate()}
        >
          {create.isPending ? 'Создаём…' : '+ Новая заметка'}
        </button>
        {create.isError ? (
          <p className={styles.error} role="alert">
            {errorMessage(create.error)}
          </p>
        ) : null}
        {list.length > 0 ? <span className={styles.listTitle}>Встречи</span> : null}
        {list.map((note) => (
          <button
            key={note.id}
            type="button"
            className={clsx(styles.item, note.id === selected?.id ? styles.itemActive : '')}
            aria-pressed={note.id === selected?.id}
            onClick={() => setSelectedId(note.id)}
          >
            <span className={styles.itemDate}>{noteDate(note.meeting_date)}</span>
            <span className={styles.itemTitle}>{note.title}</span>
          </button>
        ))}
      </aside>

      {selected ? (
        <NoteEditor
          key={selected.id}
          note={selected}
          workspaceId={workspaceId}
          onDeleted={() => setSelectedId(null)}
        />
      ) : (
        <div className={clsx(styles.editor, styles.empty)}>
          <p className={styles.emptyTitle}>Заметок пока нет</p>
          <p className={styles.muted}>
            Записывайте повестку и договорённости каждой встречи — заметку видят оба участника пары.
          </p>
        </div>
      )}
    </div>
  )
}
