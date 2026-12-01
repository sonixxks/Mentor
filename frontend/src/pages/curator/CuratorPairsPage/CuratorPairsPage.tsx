import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { clsx } from 'clsx'
import { Search } from 'lucide-react'
import { useState } from 'react'
import { getCuratorWorkspaces } from '../../../api/curator'
import type { NotifyTarget, WorkspaceSort } from '../../../api/curator'
import { Button } from '../../../components/ui/Button'
import { Input } from '../../../components/ui/Input'
import { Segmented } from '../../../components/ui/Segmented'
import { useDebounce } from '../../../hooks/useDebounce'
import { sentLabel } from '../../../lib/dates'
import { NotifyModal } from './NotifyModal'
import { PairPanel } from './PairPanel'
import { rowSignal } from './pairs'
import styles from './CuratorPairsPage.module.css'

const MODES = [
  { value: 'activity', label: 'Все' },
  { value: 'severity', label: 'Сначала проблемные' },
]

export function CuratorPairsPage() {
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<WorkspaceSort>('severity')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [writeTo, setWriteTo] = useState<NotifyTarget | null>(null)
  const [sent, setSent] = useState<{ id: string; target: NotifyTarget } | null>(null)
  const q = useDebounce(query.trim(), 300)

  const pairs = useQuery({
    queryKey: ['curator-workspaces', q, sort],
    queryFn: () => getCuratorWorkspaces({ q, sort }),
    placeholderData: keepPreviousData,
  })

  const items = pairs.data?.items ?? []
  const counts = pairs.data?.counts
  const selected = items.find((item) => item.id === selectedId) ?? items[0]

  const tiles = [
    { label: 'Всего пар', value: counts?.total, accent: true },
    { label: 'Норма', value: counts?.active },
    { label: 'Пауза', value: counts?.paused },
    { label: 'Стагнация — нужен разговор', value: counts?.stagnation },
  ]

  return (
    <div className={styles.page}>
      <div className={styles.tiles}>
        {tiles.map((tile) => (
          <div key={tile.label} className={clsx(styles.tile, tile.accent ? styles.tileAccent : '')}>
            <span className={styles.tileLabel}>{tile.label}</span>
            <strong className={styles.tileValue}>{tile.value ?? '—'}</strong>
          </div>
        ))}
      </div>

      <div className={styles.toolbar}>
        <div className={styles.search}>
          <Search size={18} strokeWidth={1.75} className={styles.searchIcon} aria-hidden="true" />
          <Input
            type="search"
            placeholder="Поиск по ученику или наставнику"
            aria-label="Поиск по ученику или наставнику"
            className={styles.searchInput}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <Segmented
          options={MODES}
          value={sort}
          onChange={(value) => setSort(value as WorkspaceSort)}
        />
      </div>

      {pairs.isPending ? <p className={styles.state}>Загружаем пары…</p> : null}

      {pairs.isError ? (
        <div className={styles.state}>
          <p>Не удалось загрузить пары.</p>
          <Button variant="secondary" onClick={() => pairs.refetch()}>
            Попробовать ещё раз
          </Button>
        </div>
      ) : null}

      {pairs.isSuccess && items.length === 0 ? (
        <p className={styles.state}>
          {q
            ? `По запросу «${q}» никого не нашли. Проверьте имя или очистите поиск.`
            : 'Активных пар пока нет. Они появятся, когда ученик и наставник подтвердят заявку.'}
        </p>
      ) : null}

      {selected ? (
        <div className={styles.layout}>
          <div className={styles.table}>
            <div className={styles.tableHead} aria-hidden="true">
              <span />
              <span>Пара</span>
              <span>Прогресс</span>
              <span>Сигнал</span>
              <span>Активность</span>
            </div>
            {items.map((pair) => (
              <button
                key={pair.id}
                type="button"
                className={clsx(styles.row, pair.id === selected.id ? styles.rowActive : '')}
                aria-pressed={pair.id === selected.id}
                onClick={() => setSelectedId(pair.id)}
              >
                <span className={styles.dot} data-severity={pair.severity} />
                <span className={styles.pair}>
                  <span className={styles.pairName}>{pair.student_name}</span>
                  <span className={styles.muted}>{pair.mentor_name}</span>
                </span>
                <span className={styles.progress}>
                  <span className={styles.bar}>
                    <span style={{ width: `${pair.progress_percent}%` }} />
                  </span>
                  <span className={styles.percent}>{pair.progress_percent}%</span>
                </span>
                <span className={styles.signal}>{rowSignal(pair)}</span>
                <span className={styles.activity}>
                  {pair.last_activity_at ? sentLabel(pair.last_activity_at) : 'не было'}
                </span>
              </button>
            ))}
          </div>

          <PairPanel
            pair={selected}
            sentTo={sent?.id === selected.id ? sent.target : null}
            onWrite={setWriteTo}
          />
        </div>
      ) : null}

      {selected && writeTo ? (
        <NotifyModal
          pair={selected}
          target={writeTo}
          onClose={() => setWriteTo(null)}
          onSent={() => {
            setSent({ id: selected.id, target: writeTo })
            setWriteTo(null)
          }}
        />
      ) : null}
    </div>
  )
}
