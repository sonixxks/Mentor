import type { MentorDetail } from '../../../api/mentors'
import type { ProfileResponse } from '../../../api/profiles'
import {
  EXPERIENCE_LABEL,
  STYLE_LABEL,
  formatPrice,
  formatRating,
  reviewsLabel,
} from '../../../lib/labels'

const EXPERIENCE_ORDER = ['1_to_3', '3_to_5', '5_to_10', 'over_10']

type Row = {
  label: string
  value: (mentor: MentorDetail) => string
  score: (mentor: MentorDetail) => number | null
  lowerIsBetter?: boolean
}

function skillMatches(mentor: MentorDetail, wanted: string[]) {
  const own = new Set(mentor.current_skills.map((item) => item.skill))
  return wanted.filter((skill) => own.has(skill)).length
}

export function buildRows(profile?: ProfileResponse): Row[] {
  const wanted = profile?.target_skills ?? []
  const style = profile?.communication_style

  return [
    {
      label: 'Совместимость',
      value: (m) => (m.match ? `${m.match.percent}%` : '—'),
      score: (m) => m.match?.percent ?? null,
    },
    {
      label: 'Рейтинг',
      value: (m) =>
        m.rating_avg === null
          ? 'нет оценок'
          : `${formatRating(m.rating_avg)} · ${reviewsLabel(m.reviews_count)}`,
      score: (m) => m.rating_avg,
    },
    {
      label: 'Опыт',
      value: (m) => (m.experience ? EXPERIENCE_LABEL[m.experience] : '—'),
      score: (m) => (m.experience ? EXPERIENCE_ORDER.indexOf(m.experience) : null),
    },
    {
      label: 'Навыки из анкеты',
      value: (m) => (wanted.length ? `${skillMatches(m, wanted)} из ${wanted.length}` : '—'),
      score: (m) => (wanted.length ? skillMatches(m, wanted) : null),
    },
    {
      label: 'Время в неделю',
      value: (m) => (m.time_limit ? `${m.time_limit} ч` : '—'),
      score: (m) => m.time_limit ?? null,
    },
    {
      label: 'Стиль общения',
      value: (m) => (m.communication_style ? STYLE_LABEL[m.communication_style] : '—'),
      score: (m) => (style && m.communication_style === style ? 1 : 0),
    },
    {
      label: 'Свободные места',
      value: (m) => String(m.free_slots),
      score: (m) => m.free_slots,
    },
    {
      label: 'Цена за занятие',
      value: (m) => formatPrice(m.hourly_rate, ''),
      score: (m) => m.hourly_rate ?? 0,
      lowerIsBetter: true,
    },
  ]
}

export function bestIndexes(row: Row, mentors: MentorDetail[]) {
  const scores = mentors.map(row.score)
  const known = scores.filter((score): score is number => score !== null)
  if (known.length < 2) return new Set<number>()
  const best = row.lowerIsBetter ? Math.min(...known) : Math.max(...known)
  if (known.every((score) => score === best)) return new Set<number>()
  return new Set(scores.flatMap((score, index) => (score === best ? [index] : [])))
}
