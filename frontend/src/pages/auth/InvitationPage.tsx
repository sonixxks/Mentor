import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { acceptInvitation, getMyAccount } from '../../api/auth'
import { ApiError } from '../../api/client'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Input } from '../../components/ui/Input'
import { clearSession, homeByRole, saveSession, updateTokens } from '../../lib/auth'
import { PASSWORD_MIN } from '../../lib/validation'
import styles from './Auth.module.css'

type Errors = { password?: string; repeat?: string }

export function InvitationPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''

  const [password, setPassword] = useState('')
  const [repeat, setRepeat] = useState('')
  const [errors, setErrors] = useState<Errors>({})
  const [serverError, setServerError] = useState('')
  const [invalid, setInvalid] = useState(!token)
  const [isLoading, setIsLoading] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const next: Errors = {}
    if (password.length < PASSWORD_MIN) next.password = `Минимум ${PASSWORD_MIN} символов`
    if (repeat !== password) next.repeat = 'Пароли не совпадают'

    setErrors(next)
    setServerError('')
    if (Object.keys(next).length > 0) return

    setIsLoading(true)

    try {
      const tokens = await acceptInvitation(token, password)
      updateTokens(tokens.access_token, tokens.refresh_token)
      const account = await getMyAccount()
      saveSession(tokens.access_token, tokens.refresh_token, account.role)
      navigate(homeByRole[account.role], { replace: true })
    } catch (error) {
      clearSession()
      if (error instanceof ApiError && error.code === 'INVALID_TOKEN') {
        setInvalid(true)
      } else if (error instanceof ApiError && error.status === 400) {
        setServerError('Пароль не подошёл. Попробуйте другой — минимум 8 символов.')
      } else {
        setServerError('Не удалось сохранить пароль. Попробуйте позже.')
      }
    } finally {
      setIsLoading(false)
    }
  }

  if (invalid) {
    return (
      <Card variant="glass" className={styles.card}>
        <div className={styles.head}>
          <h1 className="t-h1">Ссылка недействительна</h1>
          <p className="t-body text-secondary">
            Приглашение устарело или уже использовано. Попросите администратора отправить
            приглашение снова.
          </p>
        </div>
        <Link to="/login" className={styles.footer}>
          Перейти ко входу
        </Link>
      </Card>
    )
  }

  return (
    <Card variant="glass" className={styles.card}>
      <div className={styles.head}>
        <h1 className="t-h1">Установите пароль</h1>
        <p className="t-body text-secondary">
          Вас пригласили куратором Cosmomentor. Придумайте пароль — с ним вы будете входить на
          платформу.
        </p>
      </div>

      <form className={styles.form} onSubmit={submit} noValidate>
        <Input
          label="Пароль"
          type="password"
          autoComplete="new-password"
          placeholder={`Минимум ${PASSWORD_MIN} символов`}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={errors.password}
        />

        <Input
          label="Повторите пароль"
          type="password"
          autoComplete="new-password"
          value={repeat}
          onChange={(e) => setRepeat(e.target.value)}
          error={errors.repeat}
        />

        {serverError ? <p className={styles.formError}>{serverError}</p> : null}

        <Button type="submit" size="lg" fullWidth disabled={isLoading}>
          {isLoading ? 'Сохраняем...' : 'Сохранить и войти'}
        </Button>
      </form>
    </Card>
  )
}
