import { Check, Clock, Plus, Star } from 'lucide-react'
import { clsx } from 'clsx'
import { Link } from 'react-router-dom'
import type { MentorSummary } from '../../api/mentors'
import { EXPERIENCE_LABEL, formatPrice, formatRating, reviewsLabel } from '../../lib/labels'
import { Avatar } from '../ui/Avatar'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { Tag } from '../ui/Tag'
import styles from './MentorCard.module.css'

type MentorCardProps = {
  mentor: MentorSummary
  requested?: boolean
  onRequest: () => void
  compared?: boolean
  compareDisabled?: boolean
  onCompare?: () => void
}

export function MentorCard({
  mentor,
  requested = false,
  onRequest,
  compared = false,
  compareDisabled = false,
  onCompare,
}: MentorCardProps) {
  const name = `${mentor.first_name} ${mentor.last_name}`
  const profileUrl = `/student/mentors/${mentor.id}`
  const experience = mentor.experience ? EXPERIENCE_LABEL[mentor.experience] : null
  const subtitle = [mentor.job_title, experience].filter(Boolean).join(' · ')
  const noSlots = mentor.free_slots === 0

  return (
    <Card className={styles.card}>
      <div className={styles.head}>
        <Link to={profileUrl} className={styles.avatarLink} aria-label={`Профиль: ${name}`}>
          <Avatar name={name} size="m" src={mentor.avatar_url}/>
        </Link>
        <div className={styles.info}>
          <Link to={profileUrl} className={styles.name}>
            {name}
          </Link>
          {subtitle ? <span className={styles.subtitle}>{subtitle}</span> : null}
          <span className={styles.rating}>
            <Star size={14} fill="currentColor" className={styles.star} />
            {formatRating(mentor.rating_avg)}
            {mentor.reviews_count > 0 ? ` · ${reviewsLabel(mentor.reviews_count)}` : ''}
          </span>
        </div>
        {onCompare ? (
          <button
            type="button"
            className={clsx(styles.compare, compared ? styles.compareOn : '')}
            aria-pressed={compared}
            disabled={compareDisabled && !compared}
            title={compareDisabled && !compared ? 'Сравнить можно до трёх наставников' : undefined}
            onClick={onCompare}
          >
            {compared ? (
              <Check size={14} strokeWidth={2.5} />
            ) : (
              <Plus size={14} strokeWidth={2.5} />
            )}
            Сравнить
          </button>
        ) : null}
      </div>

      <div className={styles.tags}>
        {mentor.match ? <Badge variant="match">{mentor.match.percent}% совпадение</Badge> : null}
        {mentor.current_skills.slice(0, 3).map((item) => (
          <Tag key={item.skill}>{item.skill}</Tag>
        ))}
      </div>

      <div className={styles.meta}>
        <span className={styles.hours}>
          <Clock size={15} />
          {mentor.time_limit ? `${mentor.time_limit} ч/нед` : 'Время не указано'}
        </span>
        <strong>{formatPrice(mentor.hourly_rate)}</strong>
      </div>

      <Button size="sm" fullWidth onClick={onRequest} disabled={noSlots || requested}>
        {requested ? 'Заявка отправлена' : noSlots ? 'Мест нет' : 'Отправить заявку'}
      </Button>
    </Card>
  )
}
