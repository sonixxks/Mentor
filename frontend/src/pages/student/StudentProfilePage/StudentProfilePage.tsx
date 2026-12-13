import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Lock } from 'lucide-react'
import { useState } from 'react'
import { updateMyProfile } from '../../../api/profiles'
import type { NotificationPreferences, ProfileResponse } from '../../../api/profiles'
import { EmailModal } from '../../../components/EmailModal'
import { PasswordModal } from '../../../components/PasswordModal'
import { AvatarUpload } from '../../../components/AvatarUpload'
import { Button } from '../../../components/ui/Button'
import { Switch } from '../../../components/ui/Switch'
import { useMe } from '../../../hooks/useMe'
import { useMyProfile } from '../../../hooks/useMyProfile'
import { formatDate } from '../../../lib/dates'
import { errorMessage } from '../../../lib/errorMessage'
import { EditStepModal } from './EditStepModal'
import { subtitle, summaryRows } from './summary'
import styles from './StudentProfilePage.module.css'

type Category = keyof NotificationPreferences

const EMAIL_ROWS: { key: Category; label: string }[] = [
  { key: 'requests', label: 'Ответы на заявки' },
  { key: 'tasks', label: 'Задачи и проверка' },
  { key: 'messages', label: 'Сообщения в чате' },
  { key: 'recommendations', label: 'Новые подходящие наставники' },
]

function Profile({ profile }: { profile: ProfileResponse }) {
  const queryClient = useQueryClient()
  const me = useMe()
  const [editing, setEditing] = useState<number | null>(null)
  const [passwordOpen, setPasswordOpen] = useState(false)
  const [emailOpen, setEmailOpen] = useState(false)

  const prefs = profile.notification_preferences ?? {}
  const name = [profile.first_name, profile.last_name].filter(Boolean).join(' ')
  const changedAt = me.data?.password_changed_at

  const notify = useMutation({
    mutationFn: (next: NotificationPreferences) =>
      updateMyProfile({ notification_preferences: next }),
    onSuccess: (updated) => queryClient.setQueryData(['profile', 'me'], updated),
  })

  function setEmail(key: Category, email: boolean) {
    notify.mutate({ ...prefs, [key]: { site: prefs[key]?.site ?? true, email } })
  }

  return (
    <div className={styles.page}>
      <div className={styles.column}>
        <section className={styles.headCard}>
          <span className={styles.glow} aria-hidden="true" />
          <AvatarUpload name={name} src={profile.avatar_url} />
          <div className={styles.headInfo}>
            <span className={styles.name}>{name}</span>
            <span className={styles.secondary}>{subtitle(profile)}</span>
          </div>
        </section>

        <section className={styles.card}>
          <div className={styles.cardHead}>
            <h2 className={styles.cardTitle}>Моя анкета</h2>
            <span className={styles.muted}>После изменений подбор обновится</span>
          </div>
          {summaryRows(profile).map((row) => (
            <div key={row.step} className={styles.row}>
              <span className={styles.rowLabel}>{row.label}</span>
              <div className={styles.chips}>
                {row.values.length > 0 ? (
                  row.values.map((value) => (
                    <span key={value} className={styles.chip}>
                      {value}
                    </span>
                  ))
                ) : (
                  <span className={styles.muted}>Не заполнено</span>
                )}
              </div>
              <button type="button" className={styles.link} onClick={() => setEditing(row.step)}>
                Изменить
              </button>
            </div>
          ))}
        </section>

        <section className={styles.note}>
          <Lock size={20} strokeWidth={1.75} aria-hidden="true" />
          <span>
            Наставникам до создания пары видны только имя «{profile.first_name}» и интересы. Фамилия
            скрыта.
          </span>
        </section>
      </div>

      <aside className={styles.column}>
        <section className={styles.card}>
          <h2 className={styles.cardTitle}>Аккаунт</h2>
          <div className={styles.accountRow}>
            <div className={styles.accountInfo}>
              <span className={styles.muted}>Почта</span>
              <span>{me.data?.email ?? '…'}</span>
            </div>
            <button type="button" className={styles.link} onClick={() => setEmailOpen(true)}>
              Изменить
            </button>
          </div>
          <div className={styles.accountRow}>
            <div className={styles.accountInfo}>
              <span className={styles.muted}>Пароль</span>
              <span>{changedAt ? `изменён ${formatDate(changedAt)}` : 'для входа по почте'}</span>
            </div>
            <button type="button" className={styles.link} onClick={() => setPasswordOpen(true)}>
              Сменить
            </button>
          </div>
        </section>

        <section className={styles.card}>
          <h2 className={styles.cardTitle}>Письма на почту</h2>
          <span className={styles.muted}>На сайте уведомления приходят всегда</span>
          {EMAIL_ROWS.map((row) => (
            <div key={row.key} className={styles.switchRow}>
              <span className={styles.secondary}>{row.label}</span>
              <Switch
                label={`Письма: ${row.label}`}
                checked={prefs[row.key]?.email ?? true}
                disabled={notify.isPending}
                onChange={(value) => setEmail(row.key, value)}
              />
            </div>
          ))}
          {notify.isError ? (
            <p className={styles.error} role="alert">
              {errorMessage(notify.error)}
            </p>
          ) : null}
        </section>
      </aside>

      {editing ? (
        <EditStepModal step={editing} profile={profile} onClose={() => setEditing(null)} />
      ) : null}
      {passwordOpen ? <PasswordModal onClose={() => setPasswordOpen(false)} /> : null}
      {emailOpen ? (
        <EmailModal currentEmail={me.data?.email} onClose={() => setEmailOpen(false)} />
      ) : null}
    </div>
  )
}

export function StudentProfilePage() {
  const profile = useMyProfile()

  if (profile.isPending) return <p className={styles.state}>Загружаем профиль…</p>

  if (profile.isError) {
    return (
      <div className={styles.state}>
        <p>Не удалось загрузить профиль.</p>
        <Button variant="secondary" onClick={() => profile.refetch()}>
          Попробовать ещё раз
        </Button>
      </div>
    )
  }

  return <Profile profile={profile.data} />
}
