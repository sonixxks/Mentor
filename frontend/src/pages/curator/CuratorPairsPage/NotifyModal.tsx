import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { notifyWorkspace } from '../../../api/curator'
import type { CuratorWorkspace, NotifyTarget } from '../../../api/curator'
import { Button } from '../../../components/ui/Button'
import { Modal } from '../../../components/ui/Modal'
import { Textarea } from '../../../components/ui/Textarea'
import { errorMessage } from '../../../lib/errorMessage'
import styles from './CuratorPairsPage.module.css'

const TITLE: Record<NotifyTarget, string> = {
  both: 'Написать паре',
  student: 'Написать ученику',
  mentor: 'Написать наставнику',
}

export function recipients(pair: CuratorWorkspace, target: NotifyTarget) {
  if (target === 'student') return pair.student_name
  if (target === 'mentor') return pair.mentor_name
  return `${pair.student_name} и ${pair.mentor_name}`
}

type NotifyModalProps = {
  pair: CuratorWorkspace
  target: NotifyTarget
  onClose: () => void
  onSent: () => void
}

export function NotifyModal({ pair, target, onClose, onSent }: NotifyModalProps) {
  const [text, setText] = useState('')

  const send = useMutation({
    mutationFn: () => notifyWorkspace(pair.id, target, text.trim()),
    onSuccess: onSent,
  })

  return (
    <Modal title={TITLE[target]} onClose={onClose}>
      <p className={styles.confirmText}>
        Получатель: <b>{recipients(pair, target)}</b>. Сообщение придёт уведомлением, ответить на
        него нельзя.
      </p>
      <Textarea
        label="Сообщение"
        rows={5}
        maxLength={1000}
        placeholder="Например: заметила, что вы давно не встречались. Всё ли в порядке? Если нужна помощь — напишите мне."
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      {send.isError ? (
        <p className={styles.error} role="alert">
          {errorMessage(send.error)}
        </p>
      ) : null}
      <div className={styles.confirmActions}>
        <Button variant="secondary" onClick={onClose}>
          Отмена
        </Button>
        <Button disabled={!text.trim() || send.isPending} onClick={() => send.mutate()}>
          {send.isPending ? 'Отправляем…' : 'Отправить'}
        </Button>
      </div>
    </Modal>
  )
}
