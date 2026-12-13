import { useMutation, useQuery } from '@tanstack/react-query'
import { clsx } from 'clsx'
import { useState } from 'react'
import { getCandidates, proposeMentor, resolveHelp } from '../../../api/curator'
import type { CuratorProfile } from '../../../api/curator'
import { Avatar } from '../../../components/ui/Avatar'
import { Button } from '../../../components/ui/Button'
import { Tag } from '../../../components/ui/Tag'
import { Textarea } from '../../../components/ui/Textarea'
import { errorMessage } from '../../../lib/errorMessage'
import { EXPERIENCE_LABEL, freeSlotsLabel } from '../../../lib/labels'
import { aboutLine, goalTitles, studentName, styleLabel, timeAndTerm } from './matching'
import styles from './CuratorMatchingPage.module.css'

type MatchingDetailProps = {
  profile: CuratorProfile
  onDone: (text: string) => void
}

export function MatchingDetail({ profile, onDone }: MatchingDetailProps) {
  const [mentorId, setMentorId] = useState<string | null>(null)
  const [reason, setReason] = useState('')
  const [reasonError, setReasonError] = useState('')
  const name = studentName(profile)

  const candidates = useQuery({
    queryKey: ['curator-candidates', profile.id],
    queryFn: () => getCandidates(profile.id),
  })

  const list = candidates.data ?? []
  const chosen = list.find((item) => item.id === mentorId) ?? list[0]

  const propose = useMutation({
    mutationFn: () => proposeMentor(profile.user_id, chosen!.id),
    onSuccess: () =>
      onDone(
        `${name} и ${chosen!.first_name} ${chosen!.last_name} получат уведомление и подтвердят пару`,
      ),
  })

  const reject = useMutation({
    mutationFn: () => resolveHelp(profile.id, reason.trim()),
    onSuccess: () => onDone(`Запрос ${name} отклонён, причина отправлена уведомлением`),
  })

  const busy = propose.isPending || reject.isPending
  const skills = profile.target_skills ?? []
  const goals = goalTitles(profile)
  const time = timeAndTerm(profile)
  const style = styleLabel(profile)

  function submitReject() {
    if (!reason.trim()) {
      setReasonError('Без причины запрос нельзя отклонить')
      return
    }
    propose.reset()
    reject.mutate()
  }

  return (
    <section className={styles.detail}>
      <div className={styles.student}>
        <div className={styles.studentHead}>
          <Avatar name={name} size="l" src={profile.avatar_url} />
          <div className={styles.studentInfo}>
            <h2 className={styles.studentName}>{name}</h2>
            <span className={styles.secondary}>{aboutLine(profile) || 'Ученик'}</span>
          </div>
        </div>

        {skills.length > 0 ? (
          <div className={styles.group}>
            <span className={styles.label}>Интересы</span>
            <div className={styles.tags}>
              {skills.map((skill) => (
                <Tag key={skill}>{skill}</Tag>
              ))}
            </div>
          </div>
        ) : null}

        {goals.length > 0 ? (
          <div className={styles.group}>
            <span className={styles.label}>Цели</span>
            <div className={styles.tags}>
              {goals.map((goal) => (
                <Tag key={goal}>{goal}</Tag>
              ))}
            </div>
          </div>
        ) : null}

        {time || style ? (
          <div className={styles.group}>
            <span className={styles.label}>Время и стиль</span>
            <div className={styles.tags}>
              {time ? <Tag>{time}</Tag> : null}
              {style ? <Tag>{style} стиль</Tag> : null}
            </div>
          </div>
        ) : null}
      </div>

      <div className={styles.block}>
        <div className={styles.blockHead}>
          <h3 className={styles.blockTitle}>Кандидаты</h3>
          <span className={styles.muted}>Финальное решение — за вами</span>
        </div>

        {candidates.isPending ? <p className={styles.secondary}>Подбираем наставников…</p> : null}

        {candidates.isError ? (
          <div className={styles.inlineState}>
            <p className={styles.secondary}>Не удалось загрузить кандидатов.</p>
            <Button variant="secondary" size="sm" onClick={() => candidates.refetch()}>
              Попробовать ещё раз
            </Button>
          </div>
        ) : null}

        {candidates.isSuccess && list.length === 0 ? (
          <p className={styles.emptyCandidates}>
            Подходящих наставников со свободными местами нет — отклоните запрос с причиной.
          </p>
        ) : null}

        {chosen ? (
          <div className={styles.candidates} role="radiogroup" aria-label="Кандидаты">
            {list.map((mentor) => {
              const mentorName = `${mentor.first_name} ${mentor.last_name}`
              const active = mentor.id === chosen.id
              return (
                <button
                  key={mentor.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  className={clsx(styles.candidate, active ? styles.candidateActive : '')}
                  onClick={() => setMentorId(mentor.id)}
                >
                  <Avatar name={mentorName} size="m" src={mentor.avatar_url} />
                  <span className={styles.candidateInfo}>
                    <span className={styles.candidateName}>{mentorName}</span>
                    <span className={styles.secondary}>
                      {[
                        mentor.job_title,
                        mentor.experience ? EXPERIENCE_LABEL[mentor.experience] : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                    <span className={styles.muted}>{freeSlotsLabel(mentor.free_slots)}</span>
                  </span>
                  <span className={styles.match}>{mentor.match.percent}%</span>
                </button>
              )
            })}
          </div>
        ) : null}

        {chosen ? (
          <div className={styles.proposeRow}>
            <Button disabled={busy} onClick={() => propose.mutate()}>
              {propose.isPending ? 'Отправляем…' : `Предложить ${chosen.first_name}`}
            </Button>
            <span className={styles.muted}>
              Ученик и наставник получат уведомление и подтвердят пару.
            </span>
          </div>
        ) : null}

        {propose.isError ? (
          <p className={styles.error} role="alert">
            {errorMessage(propose.error)}
          </p>
        ) : null}
      </div>

      <div className={styles.rejectBlock}>
        <h3 className={styles.blockTitle}>Отклонить запрос</h3>
        <Textarea
          label="Причина — ученик получит её уведомлением"
          rows={3}
          maxLength={500}
          placeholder="Например: сейчас нет свободных наставников по этому направлению. Попробуйте каталог через пару недель."
          value={reason}
          error={reasonError}
          onChange={(e) => {
            setReason(e.target.value)
            setReasonError('')
          }}
        />
        {reject.isError ? (
          <p className={styles.error} role="alert">
            {errorMessage(reject.error)}
          </p>
        ) : null}
        <Button variant="danger" disabled={busy} onClick={submitReject}>
          {reject.isPending ? 'Отклоняем…' : 'Отклонить с причиной'}
        </Button>
      </div>
    </section>
  )
}
