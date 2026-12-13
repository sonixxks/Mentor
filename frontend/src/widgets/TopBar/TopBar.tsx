import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, Bell } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { getUnreadCounts } from '../../api/notifications'
import { Avatar } from '../../components/ui/Avatar'
import styles from './TopBar.module.css'

type TopBarProps = {
  title: string
  fullName: string
  avatarUrl?: string | null
  onBack?: () => void
  notificationsTo?: string
}

const POLL_MS = 30000

export function TopBar({ title, fullName, avatarUrl, onBack, notificationsTo }: TopBarProps) {
  const firstName = fullName.split(' ')[0]
  const counts = useQuery({
    queryKey: ['notifications', 'unread'],
    queryFn: getUnreadCounts,
    enabled: Boolean(notificationsTo),
    refetchInterval: (query) => (query.state.status === 'error' ? false : POLL_MS),
  })
  const unread = counts.data?.total ?? 0

  return (
    <header className={styles.topbar}>
      <div className={styles.titleRow}>
        {onBack ? (
          <button type="button" className={styles.back} onClick={onBack} aria-label="Назад">
            <ArrowLeft size={22} strokeWidth={1.75} />
          </button>
        ) : null}
        <h1 className={styles.title}>{title}</h1>
      </div>
      <div className={styles.user}>
        {notificationsTo ? (
          <NavLink
            to={notificationsTo}
            className={({ isActive }) => `${styles.bell} ${isActive ? styles.bellActive : ''}`}
            aria-label={unread > 0 ? `Уведомления, новых: ${unread}` : 'Уведомления'}
          >
            <Bell size={20} strokeWidth={1.75} />
            {unread > 0 ? (
              <span className={styles.badge}>{unread > 99 ? '99+' : unread}</span>
            ) : null}
          </NavLink>
        ) : null}
        <span className={styles.name}>{firstName}</span>
        <Avatar name={fullName} src={avatarUrl} size="s" />
      </div>
    </header>
  )
}
