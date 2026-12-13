import { useQuery, useQueryClient } from '@tanstack/react-query'
import { clsx } from 'clsx'
import { Check } from 'lucide-react'
import { useState } from 'react'
import { getCuratorProfiles } from '../../../api/curator'
import { Avatar } from '../../../components/ui/Avatar'
import { Button } from '../../../components/ui/Button'
import { MatchingDetail } from './MatchingDetail'
import { mainSkill, studentName } from './matching'
import styles from './CuratorMatchingPage.module.css'

export function CuratorMatchingPage() {
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [handled, setHandled] = useState<Set<string>>(new Set())
  const [notice, setNotice] = useState<string | null>(null)
  const queryClient = useQueryClient()

  const profiles = useQuery({
    queryKey: ['curator-profiles', 'help'],
    queryFn: () => getCuratorProfiles({ needs_help: true }),
  })

  const queue = (profiles.data?.items ?? []).filter((item) => !handled.has(item.id))
  const selected = queue.find((item) => item.id === selectedId) ?? queue[0]

  function done(id: string, text: string) {
    setHandled((prev) => new Set(prev).add(id))
    setNotice(text)
    setSelectedId(null)
    queryClient.invalidateQueries({ queryKey: ['curator-profiles'] })
  }

  return (
    <div className={styles.page}>
      {notice ? (
        <p className={styles.notice} role="status">
          <Check size={18} strokeWidth={2.25} aria-hidden="true" />
          {notice}
        </p>
      ) : null}

      {profiles.isPending ? <p className={styles.state}>Загружаем запросы…</p> : null}

      {profiles.isError ? (
        <div className={styles.state}>
          <p>Не удалось загрузить запросы.</p>
          <Button variant="secondary" onClick={() => profiles.refetch()}>
            Попробовать ещё раз
          </Button>
        </div>
      ) : null}

      {profiles.isSuccess && queue.length === 0 ? (
        <div className={styles.state}>
          <p className={styles.stateTitle}>Запросов нет</p>
          <p>Здесь появятся ученики, которые нажали «Запросить помощь куратора».</p>
        </div>
      ) : null}

      {selected ? (
        <div className={styles.layout}>
          <div className={styles.list}>
            <h2 className={styles.listTitle}>Запросы · {queue.length}</h2>
            {queue.map((profile) => {
              const name = studentName(profile)
              return (
                <button
                  key={profile.id}
                  type="button"
                  className={clsx(styles.item, profile.id === selected.id ? styles.itemActive : '')}
                  aria-pressed={profile.id === selected.id}
                  onClick={() => {
                    setNotice(null)
                    setSelectedId(profile.id)
                  }}
                >
                  <Avatar name={name} size="m" src={profile.avatar_url} />
                  <span className={styles.itemInfo}>
                    <span className={styles.itemName}>{name}</span>
                    <span className={styles.secondary}>{mainSkill(profile)}</span>
                  </span>
                </button>
              )
            })}
          </div>

          <MatchingDetail
            key={selected.id}
            profile={selected}
            onDone={(text) => done(selected.id, text)}
          />
        </div>
      ) : null}
    </div>
  )
}
