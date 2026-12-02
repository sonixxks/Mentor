import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { createCurator } from '../../../api/admin'
import type { AdminUser } from '../../../api/admin'
import { ApiError } from '../../../api/client'
import { Button } from '../../../components/ui/Button'
import { Input } from '../../../components/ui/Input'
import { Modal } from '../../../components/ui/Modal'
import { errorMessage } from '../../../lib/errorMessage'
import { isEmail } from '../../../lib/validation'
import styles from './AdminUsersPage.module.css'

type Errors = { firstName?: string; lastName?: string; email?: string }

type CuratorModalProps = {
  onClose: () => void
  onSent: (user: AdminUser) => void
}

export function CuratorModal({ onClose, onSent }: CuratorModalProps) {
  const queryClient = useQueryClient()
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [email, setEmail] = useState('')
  const [errors, setErrors] = useState<Errors>({})

  const send = useMutation({
    mutationFn: () =>
      createCurator({
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        email: email.trim().toLowerCase(),
      }),
    onSuccess: (user) => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] })
      onSent(user)
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 409) {
        setErrors({ email: 'Эта почта уже используется' })
      }
    },
  })

  function submit(event: FormEvent) {
    event.preventDefault()
    const found: Errors = {}
    if (!firstName.trim()) found.firstName = 'Введите имя'
    if (!lastName.trim()) found.lastName = 'Введите фамилию'
    if (!isEmail(email.trim())) found.email = 'Введите почту в формате name@urfu.ru'
    setErrors(found)
    if (Object.keys(found).length === 0) send.mutate()
  }

  const serverError =
    send.isError && !(send.error instanceof ApiError && send.error.status === 409)
      ? errorMessage(send.error)
      : ''

  return (
    <Modal title="Новый куратор" onClose={onClose}>
      <form className={styles.form} onSubmit={submit} noValidate>
        <p className={styles.formLead}>
          Регистрация кураторов закрыта — аккаунт создаёт только администратор.
        </p>
        <div className={styles.grid2}>
          <Input
            label="Имя"
            autoComplete="off"
            value={firstName}
            error={errors.firstName}
            onChange={(e) => setFirstName(e.target.value)}
          />
          <Input
            label="Фамилия"
            autoComplete="off"
            value={lastName}
            error={errors.lastName}
            onChange={(e) => setLastName(e.target.value)}
          />
        </div>
        <Input
          label="Рабочая почта"
          type="email"
          autoComplete="off"
          value={email}
          error={errors.email}
          onChange={(e) => {
            setEmail(e.target.value)
            setErrors((current) => ({ ...current, email: undefined }))
          }}
        />
        <p className={styles.hint}>
          На почту придёт приглашение со ссылкой для установки пароля. Ссылка действует 48 часов.
        </p>
        {serverError ? (
          <p className={styles.error} role="alert">
            {serverError}
          </p>
        ) : null}
        <div className={styles.formActions}>
          <Button variant="secondary" onClick={onClose}>
            Отмена
          </Button>
          <Button type="submit" disabled={send.isPending}>
            {send.isPending ? 'Отправляем…' : 'Отправить приглашение'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
