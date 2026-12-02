import { useMutation, useQueryClient } from '@tanstack/react-query'
import { clsx } from 'clsx'
import { Bold, Code, Heading, Italic, Link2, List, ListChecks, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { LucideIcon } from 'lucide-react'
import { deleteNote, updateNote } from '../../api/notes'
import type { MeetingNote } from '../../api/notes'
import { ekbDate, fromEkb } from '../../lib/dates'
import { errorMessage } from '../../lib/errorMessage'
import { toggleCheck } from '../../lib/markdown'
import { Markdown } from '../Markdown'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'
import { Segmented } from '../ui/Segmented'
import styles from './MeetingNotes.module.css'

type Tool = { label: string; icon: LucideIcon; wrap?: [string, string]; prefix?: string }

const TOOLS: Tool[] = [
  { label: 'Жирный', icon: Bold, wrap: ['**', '**'] },
  { label: 'Курсив', icon: Italic, wrap: ['*', '*'] },
  { label: 'Заголовок', icon: Heading, prefix: '## ' },
  { label: 'Список', icon: List, prefix: '- ' },
  { label: 'Чек-лист', icon: ListChecks, prefix: '- [ ] ' },
  { label: 'Ссылка', icon: Link2, wrap: ['[', '](https://)'] },
  { label: 'Код', icon: Code, wrap: ['`', '`'] },
]

const MODES = [
  { value: 'view', label: 'Просмотр' },
  { value: 'edit', label: 'Редактировать' },
]

const SAVE_DELAY = 800

type NoteEditorProps = {
  note: MeetingNote
  workspaceId: string
  onDeleted: () => void
}

export function NoteEditor({ note, workspaceId, onDeleted }: NoteEditorProps) {
  const queryClient = useQueryClient()
  const textarea = useRef<HTMLTextAreaElement>(null)
  const [title, setTitle] = useState(note.title)
  const [content, setContent] = useState(note.content)
  const [date, setDate] = useState(ekbDate(note.meeting_date))
  const [mode, setMode] = useState(note.content.trim() ? 'view' : 'edit')
  const [confirmDelete, setConfirmDelete] = useState(false)

  const save = useMutation({
    mutationFn: () =>
      updateNote(note.id, {
        title: title.trim(),
        content,
        meeting_date: fromEkb(date, '12:00'),
      }),
    onSuccess: (saved) => {
      queryClient.setQueryData<MeetingNote[]>(['notes', workspaceId], (old) =>
        old?.map((item) => (item.id === saved.id ? saved : item)),
      )
    },
  })

  const remove = useMutation({
    mutationFn: () => deleteNote(note.id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notes', workspaceId] })
      onDeleted()
    },
  })

  const changed =
    title.trim() !== note.title ||
    content !== note.content ||
    (Boolean(date) && date !== ekbDate(note.meeting_date))
  const valid = Boolean(title.trim() && date)

  useEffect(() => {
    if (!changed || !valid) return
    const timer = setTimeout(() => save.mutate(), SAVE_DELAY)
    return () => clearTimeout(timer)
  }, [title, content, date])

  function applyTool(tool: Tool) {
    const element = textarea.current
    if (!element) return
    const { selectionStart: start, selectionEnd: end } = element
    let next = content
    let cursor = end

    if (tool.wrap) {
      const [left, right] = tool.wrap
      const selected = content.slice(start, end) || (tool.label === 'Ссылка' ? 'текст' : '')
      next = content.slice(0, start) + left + selected + right + content.slice(end)
      cursor = start + left.length + selected.length
    } else if (tool.prefix) {
      const lineStart = content.lastIndexOf('\n', start - 1) + 1
      next = content.slice(0, lineStart) + tool.prefix + content.slice(lineStart)
      cursor = end + tool.prefix.length
    }

    setContent(next)
    requestAnimationFrame(() => {
      element.focus()
      element.setSelectionRange(cursor, cursor)
    })
  }

  const status = save.isPending
    ? 'сохраняем…'
    : save.isError
      ? 'не сохранено'
      : changed
        ? valid
          ? 'есть изменения'
          : 'нужны название и дата'
        : 'сохранено'

  return (
    <section className={styles.editor}>
      <div className={styles.toolbar}>
        <Segmented options={MODES} value={mode} onChange={setMode} />
        {mode === 'edit' ? (
          <div className={styles.tools} role="toolbar" aria-label="Форматирование">
            {TOOLS.map((tool) => (
              <button
                key={tool.label}
                type="button"
                className={styles.tool}
                aria-label={tool.label}
                title={tool.label}
                onClick={() => applyTool(tool)}
              >
                <tool.icon size={18} strokeWidth={2} />
              </button>
            ))}
          </div>
        ) : null}
        <span className={clsx(styles.status, save.isError ? styles.statusError : '')} role="status">
          {status}
        </span>
      </div>

      <div className={styles.body}>
        <div className={styles.meta}>
          <input
            type="date"
            className={styles.date}
            aria-label="Дата встречи"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
          <input
            className={styles.title}
            aria-label="Название заметки"
            placeholder="Название встречи"
            maxLength={120}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>

        {mode === 'edit' ? (
          <textarea
            ref={textarea}
            className={styles.textarea}
            aria-label="Текст заметки"
            placeholder={'## Повестка\n1. …\n\n## Итоги и договорённости\n- [ ] …'}
            value={content}
            onChange={(e) => setContent(e.target.value)}
          />
        ) : (
          <Markdown source={content} onToggle={(line) => setContent(toggleCheck(content, line))} />
        )}

        {save.isError ? (
          <p className={styles.error} role="alert">
            {errorMessage(save.error)}
          </p>
        ) : null}
      </div>

      <div className={styles.footer}>
        <span className={styles.muted}>
          Поддерживается Markdown: ## заголовок, **жирный**, - [ ] задача, `код`
        </span>
        <button type="button" className={styles.delete} onClick={() => setConfirmDelete(true)}>
          <Trash2 size={16} />
          Удалить
        </button>
      </div>

      {confirmDelete ? (
        <Modal title="Удалить заметку?" onClose={() => setConfirmDelete(false)}>
          <p className={styles.confirmText}>
            «{note.title}» удалится у обоих участников пары. Восстановить её не получится.
          </p>
          {remove.isError ? (
            <p className={styles.error} role="alert">
              {errorMessage(remove.error)}
            </p>
          ) : null}
          <div className={styles.confirmActions}>
            <Button variant="secondary" onClick={() => setConfirmDelete(false)}>
              Отмена
            </Button>
            <Button variant="danger" disabled={remove.isPending} onClick={() => remove.mutate()}>
              {remove.isPending ? 'Удаляем…' : 'Удалить'}
            </Button>
          </div>
        </Modal>
      ) : null}
    </section>
  )
}
