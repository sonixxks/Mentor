import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { getMyAccount, loginWithYandex } from '../../api/auth'
import { ApiError } from '../../api/client'
import { Card } from '../../components/ui/Card'
import { pathAfterLogin } from '../../lib/afterLogin'
import { clearSession, saveSession, updateTokens } from '../../lib/auth'
import { clearYandexIntent, readYandexIntent, yandexRedirectUri } from '../../lib/yandex'
import type { PublicRole } from '../../types'
import styles from './Auth.module.css'

type Problem = { title: string; text: string }

type Callback =
  | { kind: 'login'; code: string; role?: PublicRole; back: string }
  | { kind: 'problem'; problem: Problem; back: string }

const CANCELLED: Problem = {
  title: 'Вход отменён',
  text: 'Яндекс не передал данные для входа. Попробуйте ещё раз или войдите по почте и паролю.',
}

const EXPIRED: Problem = {
  title: 'Ссылка устарела',
  text: 'Начните вход через Яндекс заново с этой же вкладки.',
}

const started = new Set<string>()

function readCallback(params: URLSearchParams): Callback {
  const intent = readYandexIntent()
  const back = intent?.role ? `/register?role=${intent.role}` : '/login'
  const code = params.get('code')

  if (params.get('error') || !code) return { kind: 'problem', problem: CANCELLED, back }
  if (!intent || intent.state !== params.get('state')) {
    return { kind: 'problem', problem: EXPIRED, back }
  }

  return { kind: 'login', code, role: intent.role, back }
}

function problemFrom(error: unknown): Problem {
  if (!(error instanceof ApiError)) {
    return {
      title: 'Не получилось войти',
      text: 'Не удалось связаться с сервером. Попробуйте позже.',
    }
  }

  if (error.status === 409) {
    return {
      title: 'Почта уже занята',
      text: 'Эта почта привязана к другому аккаунту Яндекса. Войдите по почте и паролю.',
    }
  }

  if (error.code === 'INVALID_CODE') return EXPIRED

  if (error.status === 400) {
    return {
      title: 'В Яндексе нет почты',
      text: 'Добавьте почту в Яндекс ID или зарегистрируйтесь по почте и паролю.',
    }
  }

  if (error.status === 503) {
    return {
      title: 'Вход через Яндекс недоступен',
      text: 'Сейчас он выключен. Войдите по почте и паролю.',
    }
  }

  return { title: 'Не получилось войти', text: 'Попробуйте ещё раз немного позже.' }
}

export function YandexCallbackPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [callback] = useState(() => readCallback(params))
  const [problem, setProblem] = useState<Problem | null>(
    callback.kind === 'problem' ? callback.problem : null,
  )

  useEffect(() => {
    clearYandexIntent()
    if (callback.kind !== 'login' || started.has(callback.code)) return
    started.add(callback.code)

    async function run(code: string, role?: PublicRole) {
      try {
        const tokens = await loginWithYandex({
          code,
          redirect_uri: yandexRedirectUri(),
          ...(role ? { role, terms_accepted: true } : {}),
        })

        updateTokens(tokens.access_token, tokens.refresh_token)
        const account = await getMyAccount()
        saveSession(tokens.access_token, tokens.refresh_token, account.role)
        navigate(await pathAfterLogin(account.role), { replace: true })
      } catch (error) {
        clearSession()
        if (error instanceof ApiError && error.code === 'ROLE_REQUIRED') {
          navigate('/register?yandex=new', { replace: true })
          return
        }
        setProblem(problemFrom(error))
      }
    }

    run(callback.code, callback.role)
  }, [callback, navigate])

  if (!problem) {
    return (
      <Card variant="glass" className={styles.card}>
        <div className={styles.head}>
          <h1 className="t-h1">Входим через Яндекс</h1>
          <p className="t-body text-secondary">Это займёт пару секунд.</p>
        </div>
      </Card>
    )
  }

  return (
    <Card variant="glass" className={styles.card}>
      <div className={styles.head}>
        <h1 className="t-h1">{problem.title}</h1>
        <p className="t-body text-secondary">{problem.text}</p>
      </div>
      <Link to={callback.back} className={styles.footer}>
        {callback.back === '/login' ? 'Вернуться ко входу' : 'Вернуться к регистрации'}
      </Link>
    </Card>
  )
}
