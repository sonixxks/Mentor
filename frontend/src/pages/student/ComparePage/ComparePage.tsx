import { useQueries } from '@tanstack/react-query'
import { clsx } from 'clsx'
import { X } from 'lucide-react'
import { useState } from 'react'
import type { CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { getMentor } from '../../../api/mentors'
import type { MentorDetail } from '../../../api/mentors'
import { RequestModal } from '../../../components/RequestModal'
import type { RequestTarget } from '../../../components/RequestModal'
import { Avatar } from '../../../components/ui/Avatar'
import { Button } from '../../../components/ui/Button'
import { useCompare } from '../../../hooks/useCompare'
import { useMyProfile } from '../../../hooks/useMyProfile'
import { useRequestedMentorIds } from '../../../hooks/useRequestedMentorIds'
import { EXPERIENCE_LABEL } from '../../../lib/labels'
import { bestIndexes, buildRows } from './rows'
import styles from './ComparePage.module.css'

export function ComparePage() {
  const compare = useCompare()
  const profile = useMyProfile()
  const requested = useRequestedMentorIds()
  const [requestTo, setRequestTo] = useState<RequestTarget | null>(null)

  const results = useQueries({
    queries: compare.ids.map((id) => ({
      queryKey: ['mentor', id],
      queryFn: () => getMentor(id),
    })),
  })

  const mentors = results.flatMap((result) => (result.data ? [result.data] : []))
  const loading = results.some((result) => result.isPending)
  const failed = results.some((result) => result.isError)
  const rows = buildRows(profile.data)
  const topMatch = Math.max(0, ...mentors.map((mentor) => mentor.match?.percent ?? 0))

  if (compare.ids.length === 0) {
    return (
      <div className={styles.state}>
        <p className={styles.stateTitle}>Пока некого сравнивать</p>
        <p>В каталоге нажми «Сравнить» на карточках — можно выбрать до трёх наставников.</p>
        <Button to="/student/catalog">Перейти в каталог</Button>
      </div>
    )
  }

  if (loading) return <p className={styles.state}>Загружаем наставников…</p>

  function name(mentor: MentorDetail) {
    return `${mentor.first_name} ${mentor.last_name}`
  }

  return (
    <div className={styles.page}>
      <div className={styles.intro}>
        <span className={styles.secondary}>
          До трёх наставников бок о бок. <b className={styles.accent}>Синим</b> отмечено лучшее
          значение в строке.
        </span>
        {!compare.full ? (
          <Button variant="secondary" size="sm" to="/student/catalog">
            + Добавить из каталога
          </Button>
        ) : null}
      </div>

      {failed ? (
        <p className={styles.error} role="alert">
          Не удалось загрузить одного из наставников. Возможно, он скрыл анкету — уберите его из
          сравнения.
        </p>
      ) : null}

      <div className={styles.scroller}>
        <div className={styles.table} style={{ '--cols': mentors.length } as CSSProperties}>
          <div className={clsx(styles.cell, styles.corner)}>{compare.ids.length} из 3 выбрано</div>
          {mentors.map((mentor) => (
            <div key={mentor.id} className={clsx(styles.cell, styles.head)}>
              <Avatar name={name(mentor)} size="m" src={mentor.avatar_url}/>
              <div className={styles.headInfo}>
                <Link to={`/student/mentors/${mentor.id}`} className={styles.name}>
                  {name(mentor)}
                </Link>
                <span className={styles.secondary}>
                  {[
                    mentor.job_title,
                    mentor.experience ? EXPERIENCE_LABEL[mentor.experience] : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </div>
              <button
                type="button"
                className={styles.remove}
                aria-label={`Убрать из сравнения: ${name(mentor)}`}
                onClick={() => compare.remove(mentor.id)}
              >
                <X size={14} />
              </button>
            </div>
          ))}

          {rows.map((row) => {
            const best = bestIndexes(row, mentors)
            return (
              <div key={row.label} className={styles.row}>
                <div className={clsx(styles.cell, styles.label)}>{row.label}</div>
                {mentors.map((mentor, index) => (
                  <div
                    key={mentor.id}
                    className={clsx(styles.cell, styles.value, best.has(index) ? styles.best : '')}
                  >
                    {row.value(mentor)}
                  </div>
                ))}
              </div>
            )
          })}

          <div className={clsx(styles.cell, styles.footCorner)} />
          {mentors.map((mentor) => {
            const sent = requested.has(mentor.id)
            const noSlots = mentor.free_slots === 0
            const top = (mentor.match?.percent ?? -1) === topMatch && topMatch > 0
            return (
              <div key={mentor.id} className={clsx(styles.cell, styles.foot)}>
                <Button
                  fullWidth
                  variant={top ? 'primary' : 'secondary'}
                  disabled={sent || noSlots}
                  onClick={() => setRequestTo(mentor)}
                >
                  {sent ? 'Заявка отправлена' : noSlots ? 'Мест нет' : 'Отправить заявку'}
                </Button>
              </div>
            )
          })}
        </div>
      </div>

      <span className={styles.muted}>
        Заявку можно отправить нескольким наставникам — до трёх активных одновременно. Пространство
        создаётся с тем, кто примет заявку и кого подтвердишь ты.
      </span>

      {requestTo ? <RequestModal mentor={requestTo} onClose={() => setRequestTo(null)} /> : null}
    </div>
  )
}
