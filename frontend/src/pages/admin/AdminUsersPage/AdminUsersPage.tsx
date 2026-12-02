import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { clsx } from 'clsx'
import { Check, Plus, Search } from 'lucide-react'
import { useState } from 'react'
import { getAdminUsers, ADMIN_PAGE_SIZE } from '../../../api/admin'
import type { AdminStatus, AdminUser, AdminUserFilters } from '../../../api/admin'
import { Avatar } from '../../../components/ui/Avatar'
import { Button } from '../../../components/ui/Button'
import { Input } from '../../../components/ui/Input'
import { Segmented } from '../../../components/ui/Segmented'
import { useDebounce } from '../../../hooks/useDebounce'
import { roleLabel } from '../../../lib/auth'
import { CuratorModal } from './CuratorModal'
import styles from './AdminUsersPage.module.css'

type RoleFilter = 'all' | NonNullable<AdminUserFilters['role']>

const ROLES = [
  { value: 'all', label: 'Все' },
  { value: 'student', label: 'Ученики' },
  { value: 'mentor', label: 'Наставники' },
  { value: 'curator', label: 'Кураторы' },
]

const STATUS: Record<AdminStatus, string> = {
  active: 'Активен',
  hidden: 'Скрыт из поиска',
  awaiting_match: 'Ждёт подбора',
  invited: 'Приглашён',
}

function formatDay(iso: string) {
  return new Date(iso).toLocaleDateString('ru-RU', { timeZone: 'Asia/Yekaterinburg' })
}

export function AdminUsersPage() {
  const [role, setRole] = useState<RoleFilter>('all')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [creating, setCreating] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const q = useDebounce(query.trim(), 300)

  const users = useQuery({
    queryKey: ['admin-users', role, q, page],
    queryFn: () => getAdminUsers({ role: role === 'all' ? undefined : role, q, page }),
    placeholderData: keepPreviousData,
  })

  const data = users.data
  const items = data?.items ?? []
  const total = data?.total ?? 0
  const pages = Math.max(1, Math.ceil(total / ADMIN_PAGE_SIZE))
  const from = total === 0 ? 0 : (page - 1) * ADMIN_PAGE_SIZE + 1
  const to = Math.min(page * ADMIN_PAGE_SIZE, total)

  const tiles = [
    { label: 'Ученики', value: data?.counts.students },
    { label: 'Наставники', value: data?.counts.mentors },
    { label: 'Кураторы', value: data?.counts.curators },
    { label: 'Активные пары', value: data?.counts.active_pairs },
  ]

  function sent(user: AdminUser) {
    setCreating(false)
    setNotice(`Приглашение отправлено: ${user.first_name} ${user.last_name}, ${user.email}`)
  }

  return (
    <div className={styles.page}>
      <div className={styles.head}>
        {notice ? (
          <p className={styles.notice} role="status">
            <Check size={18} strokeWidth={2.25} aria-hidden="true" />
            {notice}
          </p>
        ) : (
          <span />
        )}
        <Button
          onClick={() => {
            setNotice(null)
            setCreating(true)
          }}
        >
          <Plus size={18} aria-hidden="true" />
          Создать куратора
        </Button>
      </div>

      <div className={styles.tiles}>
        {tiles.map((tile) => (
          <div key={tile.label} className={styles.tile}>
            <span className={styles.tileLabel}>{tile.label}</span>
            <strong className={styles.tileValue}>{tile.value ?? '—'}</strong>
          </div>
        ))}
      </div>

      <div className={styles.toolbar}>
        <Segmented
          options={ROLES}
          value={role}
          onChange={(value) => {
            setRole(value as RoleFilter)
            setPage(1)
          }}
        />
        <div className={styles.search}>
          <Search size={18} strokeWidth={1.75} className={styles.searchIcon} aria-hidden="true" />
          <Input
            type="search"
            placeholder="Поиск по имени или почте"
            aria-label="Поиск по имени или почте"
            className={styles.searchInput}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setPage(1)
            }}
          />
        </div>
      </div>

      {users.isPending ? <p className={styles.state}>Загружаем пользователей…</p> : null}

      {users.isError ? (
        <div className={styles.state}>
          <p>Не удалось загрузить пользователей.</p>
          <Button variant="secondary" onClick={() => users.refetch()}>
            Попробовать ещё раз
          </Button>
        </div>
      ) : null}

      {users.isSuccess && items.length === 0 ? (
        <p className={styles.state}>
          {q ? `По запросу «${q}» никого не нашли.` : 'Пользователей в этой группе пока нет.'}
        </p>
      ) : null}

      {items.length > 0 ? (
        <div className={styles.table} aria-busy={users.isFetching}>
          <div className={clsx(styles.row, styles.tableHead)} aria-hidden="true">
            <span>Имя</span>
            <span>Роль</span>
            <span>Статус</span>
            <span>Регистрация</span>
          </div>
          {items.map((user) => {
            const name = [user.first_name, user.last_name].filter(Boolean).join(' ') || 'Без имени'
            return (
              <div key={user.id} className={styles.row}>
                <span className={styles.person}>
                  <Avatar name={name} size="m" />
                  <span className={styles.personInfo}>
                    <span className={styles.name}>{name}</span>
                    <span className={styles.email}>{user.email}</span>
                  </span>
                </span>
                <span className={styles.cellRole}>{roleLabel[user.role]}</span>
                <span className={styles.status} data-status={user.status}>
                  <span className={styles.dot} aria-hidden="true" />
                  {STATUS[user.status]}
                </span>
                <span className={styles.date}>{formatDay(user.created_at)}</span>
              </div>
            )
          })}
        </div>
      ) : null}

      {total > ADMIN_PAGE_SIZE ? (
        <div className={styles.pager}>
          <span className={styles.muted}>
            {from}–{to} из {total}
          </span>
          <div className={styles.pagerButtons}>
            <Button
              variant="secondary"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
            >
              Назад
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={page >= pages}
              onClick={() => setPage(page + 1)}
            >
              Вперёд
            </Button>
          </div>
        </div>
      ) : null}

      {creating ? <CuratorModal onClose={() => setCreating(false)} onSent={sent} /> : null}
    </div>
  )
}
