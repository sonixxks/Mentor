import type { ProfileResponse } from '../../../api/profiles'
import { DAYS } from '../../../components/ui/HourGrid'
import { STYLE_LABEL } from '../../../lib/labels'
import { plural } from '../../../lib/plural'
import { GOALS } from '../../onboarding/goals'

const STATUS: Record<string, string> = {
  student: 'Студент',
  graduate: 'Выпускник',
  junior: 'Молодой специалист',
  switcher: 'Меняю профессию',
}

const EXPERIENCE: Record<string, string> = {
  none: 'Без опыта',
  under_1: 'Опыт до 1 года',
  '1_to_3': 'Опыт 1–3 года',
  over_3: 'Опыт 3+ года',
}

const DAY_SHORT: Record<string, string> = {
  mon: 'Пн',
  tue: 'Вт',
  wed: 'Ср',
  thu: 'Чт',
  fri: 'Пт',
  sat: 'Сб',
  sun: 'Вс',
}

export function subtitle(profile: ProfileResponse) {
  const place = [profile.university, profile.major].filter(Boolean).join(', ')
  if (profile.current_status === 'student') {
    return [profile.course ? `Студент ${profile.course} курса` : 'Студент', place]
      .filter(Boolean)
      .join(' · ')
  }
  if (profile.current_status === 'graduate') return ['Выпускник', place].filter(Boolean).join(' · ')
  const job = [profile.job_title, profile.company].filter(Boolean).join(', ')
  const status = profile.current_status ? STATUS[profile.current_status] : ''
  return [status, job].filter(Boolean).join(' · ')
}

function term(profile: ProfileResponse) {
  const min = profile.min_duration_months
  const max = profile.max_duration_months
  if (!min || !max) return null
  return min === max ? `${min} мес.` : `${min}–${max} мес.`
}

function days(profile: ProfileResponse) {
  const slots = profile.availability_slots
  if (!slots) return null
  const list = DAYS.filter((day) => (slots[day] ?? []).length > 0).map((day) => DAY_SHORT[day])
  return list.length > 0 ? list.join(', ') : null
}

export function summaryRows(profile: ProfileResponse) {
  const clean = (list: (string | null | undefined)[]) => list.filter(Boolean) as string[]

  return [
    {
      step: 1,
      label: 'О себе',
      values: clean([
        profile.age ? plural(profile.age, ['год', 'года', 'лет']) : null,
        profile.current_status ? STATUS[profile.current_status] : null,
        profile.experience ? EXPERIENCE[profile.experience] : null,
      ]),
    },
    {
      step: 2,
      label: 'Хочу развить',
      values: profile.target_skills ?? [],
    },
    {
      step: 3,
      label: 'Цели',
      values: clean([
        ...(profile.main_goals ?? []).map(
          (goal) => GOALS.find((item) => item.value === goal)?.title ?? goal,
        ),
        term(profile),
      ]),
    },
    {
      step: 4,
      label: 'Время и стиль',
      values: clean([
        profile.time_limit ? `${profile.time_limit} ч в неделю` : null,
        days(profile),
        profile.communication_style ? STYLE_LABEL[profile.communication_style] : null,
      ]),
    },
  ]
}
