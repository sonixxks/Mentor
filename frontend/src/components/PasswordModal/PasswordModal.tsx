import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { changePassword } from '../../api/auth'
import { ApiError } from '../../api/client'
import { useSession } from '../../hooks/useSession'
import { errorMessage } from '../../lib/errorMessage'
import { PASSWORD_MIN } from '../../lib/validation'
import { Button } from '../ui/Button'
import { Input } from '../ui/Input'
import { Modal } from '../ui/Modal'
import styles from './PasswordModal.module.css'

type Errors = { current?: string; next?: string; repeat?: string }

type PasswordModalProps = {
  onClose: () => void
}

export function PasswordModal({ onClose }: PasswordModalProps) {
  const { logout } = useSession()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [repeat, setRepeat] = useState('')
  const [errors, setErrors] = useState<Errors>({})

  const change = useMutation({ mutationFn: () => changePassword(current, next) })

  function submit(event: FormEvent) {
    event.preventDefault()
    const found: Errors = {}
    if (!current) found.current = 'Введите текущий пароль'
    if (next.length < PASSWORD_MIN) found.next = `Минимум ${PASSWORD_MIN} символов`
    else if (next === current) found.next = 'Новый пароль совпадает с текущим'
    if (repeat !== next) found.repeat = 'Пароли не совпадают'
    setErrors(found)
    if (Object.keys(found).length === 0) change.mutate()
  }

  if (change.isSuccess) {
    return (
      <Modal title="Пароль изменён" onClose={logout}>
        <p className={styles.text}>
          Из соображений безопасности мы завершили все сеансы. Войдите заново с новым паролем.
        </p>
        <div className={styles.actions}>
          <Button onClick={logout}>Войти заново</Button>
        </div>
      </Modal>
    )
  }

  const serverError =
    change.error instanceof ApiError && change.error.status === 400
      ? change.error.message
      : change.isError
        ? errorMessage(change.error)
        : ''

  return (
    <Modal title="Сменить пароль" onClose={onClose}>
      <form className={styles.form} onSubmit={submit} noValidate>
        <Input
          label="Текущий пароль"
          type="password"
          autoComplete="current-password"
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
          error={errors.current}
        />
        <Input
          label="Новый пароль"
          type="password"
          autoComplete="new-password"
          placeholder={`Минимум ${PASSWORD_MIN} символов`}
          value={next}
          onChange={(e) => setNext(e.target.value)}
          error={errors.next}
        />
        <Input
          label="Повторите новый пароль"
          type="password"
          autoComplete="new-password"
          value={repeat}
          onChange={(e) => setRepeat(e.target.value)}
          error={errors.repeat}
        />

        {serverError ? (
          <p className={styles.error} role="alert">
            {serverError[0].toUpperCase() + serverError.slice(1)}
          </p>
        ) : null}

        <p className={styles.hint}>
          После смены пароля нужно будет войти заново на всех устройствах.
        </p>

        <div className={styles.actions}>
          <Button variant="secondary" onClick={onClose}>
            Отмена
          </Button>
          <Button type="submit" disabled={change.isPending}>
            {change.isPending ? 'Сохраняем…' : 'Сменить пароль'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
