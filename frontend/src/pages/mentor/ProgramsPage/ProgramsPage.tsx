import { useQuery } from '@tanstack/react-query'
import { clsx } from 'clsx'
import { useState } from 'react'
import { getMyPackages } from '../../../api/packages'
import { Button } from '../../../components/ui/Button'
import { useMyProfile } from '../../../hooks/useMyProfile'
import { plural } from '../../../lib/plural'
import { ProfileTabs } from '../ProfileTabs'
import { ProgramEditor } from './ProgramEditor'
import { programMeta } from './programs'
import styles from './ProgramsPage.module.css'

const NEW = 'new'

export function ProgramsPage() {
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const profile = useMyProfile()
  const packages = useQuery({ queryKey: ['my-packages'], queryFn: getMyPackages })

  const items = packages.data ?? []
  const creating = selectedId === NEW
  const selected = creating ? undefined : (items.find((item) => item.id === selectedId) ?? items[0])
  const mySkills = (profile.data?.current_skills ?? []).map((item) => item.skill)
  const showEditor = creating || Boolean(selected)

  return (
    <div className={styles.page}>
      <div className={styles.toolbar}>
        <ProfileTabs />
        <Button variant="accent" disabled={creating} onClick={() => setSelectedId(NEW)}>
          + Новая программа
        </Button>
      </div>

      {packages.isPending ? <p className={styles.state}>Загружаем программы…</p> : null}

      {packages.isError ? (
        <div className={styles.state}>
          <p>Не удалось загрузить программы.</p>
          <Button variant="secondary" onClick={() => packages.refetch()}>
            Попробовать ещё раз
          </Button>
        </div>
      ) : null}

      {packages.isSuccess && items.length === 0 && !creating ? (
        <div className={styles.state}>
          <p className={styles.stateTitle}>Программ пока нет</p>
          <p>
            Программа — готовый формат работы: план занятий, результат и цена. Ученик выбирает её,
            когда отправляет заявку.
          </p>
          <Button onClick={() => setSelectedId(NEW)}>Создать программу</Button>
        </div>
      ) : null}

      {packages.isSuccess && showEditor ? (
        <div className={styles.layout}>
          <aside className={styles.list}>
            <p className={styles.muted}>Ученики выбирают программу при отправке заявки.</p>
            {items.map((item) => {
              const active = !creating && item.id === selected?.id
              const published = item.status === 'published'
              return (
                <button
                  key={item.id}
                  type="button"
                  className={clsx(styles.item, active ? styles.itemActive : '')}
                  aria-pressed={active}
                  onClick={() => setSelectedId(item.id)}
                >
                  <span className={styles.itemHead}>
                    <span className={styles.pill} data-published={published}>
                      {published ? 'Опубликована' : 'Черновик'}
                    </span>
                    <span className={styles.muted}>
                      {published
                        ? plural(item.pairs_count, ['пара', 'пары', 'пар'])
                        : 'не видна ученикам'}
                    </span>
                  </span>
                  <span className={styles.itemTitle}>{item.title}</span>
                  <span className={styles.secondary}>{programMeta(item)}</span>
                </button>
              )
            })}
          </aside>

          <ProgramEditor
            key={creating ? NEW : selected!.id}
            item={selected}
            mySkills={mySkills}
            onCreated={(id) => setSelectedId(id)}
            onDeleted={() => setSelectedId(null)}
          />
        </div>
      ) : null}
    </div>
  )
}
