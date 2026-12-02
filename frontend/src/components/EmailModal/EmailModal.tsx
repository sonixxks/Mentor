import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { confirmEmailChange, requestEmailChange } from '../../api/auth'
import { ApiError } from '../../api/client'
import { useCountdown } from '../../hooks/useCountdown'
import { errorMessage } from '../../lib/errorMessage'
import { isEmail } from '../../lib/validation'
import { Button } from '../ui/Button'
import { CodeInput } from '../ui/CodeInput'
import { Input } from '../ui/Input'
import { Modal } from '../ui/Modal'
import styles from './EmailModal.module.css'

type EmailModalProps = {
  currentEmail?: string
  onClose: () => void
}

function requestError(error: unknown) {
  if (error instanceof ApiError && error.status === 409)
    return 'Эта почта уже занята другим аккаунтом'
  if (error instanceof ApiError && error.status === 400 && error.message) {
    return error.message[0].toUpperCase() + error.message.slice(1)
  }
  return errorMessage(error)
}

export function EmailModal({ currentEmail, onClose }: EmailModalProps) {
  const queryClient = useQueryClient()
  const [step, setStep] = useState<'form' | 'code'>('form')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [fieldError, setFieldError] = useState('')
  const timer = useCountdown(60)

  const send = useMutation({
    mutationFn: () => requestEmailChange(email.trim().toLowerCase(), password),
    onSuccess: () => {
      setStep('code')
      setCode('')
      timer.restart()
    },
  })

  const confirm = useMutation({
    mutationFn: () => confirmEmailChange(email.trim().toLowerCase(), code),
    onSuccess: (me) => {
      queryClient.setQueryData(['me'], me)
      onClose()
    },
  })

  function submitForm(event: FormEvent) {
    event.preventDefault()
    const value = email.trim().toLowerCase()
    if (!isEmail(value)) return setFieldError('Введите почту в формате name@mail.ru')
    if (value === currentEmail) return setFieldError('Это ваша текущая почта')
    if (!password) return setFieldError('Введите пароль от аккаунта')
    setFieldError('')
    send.mutate()
  }

  function submitCode(event: FormEvent) {
    event.preventDefault()
    if (code.length !== 6) return setFieldError('Введите 6 цифр из письма')
    setFieldError('')
    confirm.mutate()
  }

  if (step === 'code') {
    return (
      <Modal title="Подтвердите почту" onClose={onClose}>
        <form className={styles.form} onSubmit={submitCode} noValidate>
          <p className={styles.text}>
            Отправили код на <b>{email.trim().toLowerCase()}</b>. Он действует 10 минут.
          </p>
          <CodeInput value={code} onChange={setCode} error={fieldError} />
          {confirm.isError ? (
            <p className={styles.error} role="alert">
              {errorMessage(confirm.error)}
            </p>
          ) : null}
          <p className={styles.hint}>
            {timer.left > 0 ? (
              <>Запросить новый код можно через {timer.label}</>
            ) : (
              <button
                type="button"
                className={styles.link}
                disabled={send.isPending}
                onClick={() => send.mutate()}
              >
                Отправить код ещё раз
              </button>
            )}
          </p>
          <div className={styles.actions}>
            <Button variant="secondary" onClick={() => setStep('form')}>
              Назад
            </Button>
            <Button type="submit" disabled={confirm.isPending}>
              {confirm.isPending ? 'Проверяем…' : 'Подтвердить'}
            </Button>
          </div>
        </form>
      </Modal>
    )
  }

  return (
    <Modal title="Сменить почту" onClose={onClose}>
      <form className={styles.form} onSubmit={submitForm} noValidate>
        {currentEmail ? (
          <p className={styles.text}>
            Сейчас: <b>{currentEmail}</b>. На новую почту придёт код из 6 цифр.
          </p>
        ) : null}
        <Input
          label="Новая почта"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value)
            setFieldError('')
          }}
        />
        <Input
          label="Пароль от аккаунта"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => {
            setPassword(e.target.value)
            setFieldError('')
          }}
        />
        {fieldError || send.isError ? (
          <p className={styles.error} role="alert">
            {fieldError || requestError(send.error)}
          </p>
        ) : null}
        <div className={styles.actions}>
          <Button variant="secondary" onClick={onClose}>
            Отмена
          </Button>
          <Button type="submit" disabled={send.isPending}>
            {send.isPending ? 'Отправляем…' : 'Получить код'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
