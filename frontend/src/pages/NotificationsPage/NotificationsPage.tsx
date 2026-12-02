import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { clsx } from 'clsx'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getNotifications, getUnreadCounts, markAllRead, markRead } from '../../api/notifications'
import type { AppNotification, NotificationCategory } from '../../api/notifications'
import { updateMyProfile } from '../../api/profiles'
import type { NotificationPreferences } from '../../api/profiles'
import { Button } from '../../components/ui/Button'
import { Segmented } from '../../components/ui/Segmented'
import { useMyProfile } from '../../hooks/useMyProfile'
import { useSession } from '../../hooks/useSession'
import { errorMessage } from '../../lib/errorMessage'
import { TYPE_META, isToday, linkOf, timeLabel } from './meta'
import styles from './NotificationsPage.module.css'

type Filter = 'all' | NotificationCategory
type PrefKey = keyof NotificationPreferences

export function NotificationsPage() {
  const { role } = useSession()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const profile = useMyProfile()
  const [filter, setFilter] = useState<Filter>('all')
  const category = filter === 'all' ? undefined : filter

  const list = useQuery({
    queryKey: ['notifications', 'list', filter],
    queryFn: () => getNotifications(category),
  })
  const counts = useQuery({ queryKey: ['notifications', 'unread'], queryFn: getUnreadCounts })

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['notifications'] })

  const readOne = useMutation({ mutationFn: markRead, onSuccess: refresh })
  const readAll = useMutation({ mutationFn: () => markAllRead(category), onSuccess: refresh })

  const prefs = profile.data?.notification_preferences ?? {}
  const savePrefs = useMutation({
    mutationFn: (next: NotificationPreferences) =>
      updateMyProfile({ notification_preferences: next }),
    onSuccess: (updated) => queryClient.setQueryData(['profile', 'me'], updated),
  })

  const total = counts.data?.total ?? 0
  const filters = [
    { value: 'all', label: total > 0 ? `Все · ${total} новых` : 'Все' },
    { value: 'requests', label: 'Заявки' },
    { value: 'tasks', label: 'Задачи и встречи' },
    { value: 'messages', label: 'Сообщения' },
  ]

  const prefRows: { key: PrefKey; label: string }[] = [
    { key: 'requests', label: 'Статусы заявок' },
    { key: 'tasks', label: 'Задачи и встречи' },
    { key: 'messages', label: 'Сообщения' },
    ...(role === 'student'
      ? [{ key: 'recommendations' as PrefKey, label: 'Новые рекомендации' }]
      : []),
  ]

  const items = list.data?.items ?? []
  const today = items.filter((item) => isToday(item.created_at))
  const earlier = items.filter((item) => !isToday(item.created_at))
  const unreadHere = items.some((item) => !item.is_read)

  function open(item: AppNotification) {
    if (!item.is_read) readOne.mutate(item.id)
    const link = role ? linkOf(item, role) : null
    if (link) navigate(link)
  }

  function setChannel(key: PrefKey, channel: 'site' | 'email', value: boolean) {
    const current = prefs[key] ?? { site: true, email: true }
    savePrefs.mutate({ ...prefs, [key]: { ...current, [channel]: value } })
  }

  function renderItem(item: AppNotification) {
    const meta = TYPE_META[item.type]
    const link = role ? linkOf(item, role) : null
    return (
      <li key={item.id}>
        <button
          type="button"
          className={clsx(styles.item, item.is_read ? styles.itemRead : '')}
          onClick={() => open(item)}
        >
          <span className={styles.dot} aria-hidden="true" />
          <span className={styles.icon} aria-hidden="true">
            <meta.icon size={20} strokeWidth={1.75} />
          </span>
          <span className={styles.text}>
            <span className={styles.title}>
              {item.is_read ? null : <span className={styles.srOnly}>Новое: </span>}
              {item.title}
            </span>
            {item.message ? <span className={styles.message}>{item.message}</span> : null}
            <span className={styles.when}>
              {timeLabel(item.created_at)} · {meta.label}
            </span>
          </span>
          {link ? <span className={styles.cta}>Открыть</span> : null}
        </button>
      </li>
    )
  }

  return (
    <div className={styles.page}>
      <div className={styles.main}>
        <div className={styles.toolbar}>
          <Segmented
            options={filters}
            value={filter}
            onChange={(value) => setFilter(value as Filter)}
          />
          <button
            type="button"
            className={styles.readAll}
            disabled={!unreadHere || readAll.isPending}
            onClick={() => readAll.mutate()}
          >
            Прочитать все
          </button>
        </div>

        {list.isPending ? <p className={styles.state}>Загружаем уведомления…</p> : null}

        {list.isError ? (
          <div className={styles.state}>
            <p>Не удалось загрузить уведомления.</p>
            <Button variant="secondary" onClick={() => list.refetch()}>
              Попробовать ещё раз
            </Button>
          </div>
        ) : null}

        {list.isSuccess && items.length === 0 ? (
          <p className={styles.state}>Здесь пока пусто. Новые события появятся в этом списке.</p>
        ) : null}

        {today.length > 0 ? (
          <section className={styles.group}>
            <h2 className={styles.groupTitle}>Сегодня</h2>
            <ul className={styles.list}>{today.map(renderItem)}</ul>
          </section>
        ) : null}

        {earlier.length > 0 ? (
          <section className={styles.group}>
            <h2 className={styles.groupTitle}>Ранее</h2>
            <ul className={styles.list}>{earlier.map(renderItem)}</ul>
          </section>
        ) : null}
      </div>

      <aside className={styles.side}>
        <section className={styles.card}>
          <h2 className={styles.cardTitle}>Куда присылать</h2>
          <div className={styles.matrix}>
            <span />
            <span className={styles.channel}>Сайт</span>
            <span className={styles.channel}>Почта</span>
            {prefRows.map((row) => (
              <div key={row.key} className={styles.matrixRow}>
                <span>{row.label}</span>
                {(['site', 'email'] as const).map((channel) => (
                  <input
                    key={channel}
                    type="checkbox"
                    className={styles.box}
                    aria-label={`${row.label}: ${channel === 'site' ? 'на сайте' : 'на почту'}`}
                    checked={prefs[row.key]?.[channel] ?? true}
                    disabled={savePrefs.isPending || profile.isPending}
                    onChange={(e) => setChannel(row.key, channel, e.target.checked)}
                  />
                ))}
              </div>
            ))}
          </div>
          <span className={styles.muted}>Сообщения от куратора приходят всегда.</span>
          {savePrefs.isError ? (
            <p className={styles.error} role="alert">
              {errorMessage(savePrefs.error)}
            </p>
          ) : null}
        </section>
      </aside>
    </div>
  )
}
