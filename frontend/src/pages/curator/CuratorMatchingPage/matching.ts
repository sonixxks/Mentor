import type { CuratorProfile } from '../../../api/curator'
import { STYLE_LABEL } from '../../../lib/labels'
import { plural } from '../../../lib/plural'
import { GOALS } from '../../onboarding/goals'

export const STUDENT_STATUS: Record<string, string> = {
  student: 'Студент',
  graduate: 'Выпускник',
  junior: 'Молодой специалист',
  switcher: 'Меняет профессию',
}

export const STUDENT_EXPERIENCE: Record<string, string> = {
  none: 'Нет опыта',
  under_1: 'Опыт до 1 года',
  '1_to_3': 'Опыт 1–3 года',
  over_3: 'Опыт 3+ года',
}

export function studentName(profile: CuratorProfile) {
  return [profile.first_name, profile.last_name].filter(Boolean).join(' ') || 'Ученик'
}

export function mainSkill(profile: CuratorProfile) {
  return profile.target_skills?.[0] ?? 'Направление не указано'
}

export function goalTitles(profile: CuratorProfile) {
  return (profile.main_goals ?? []).map(
    (goal) => GOALS.find((item) => item.value === goal)?.title ?? goal,
  )
}

export function timeAndTerm(profile: CuratorProfile) {
  const min = profile.min_duration_months
  const max = profile.max_duration_months
  const term = min && max ? (min === max ? `${min} мес.` : `${min}–${max} мес.`) : null
  return [profile.time_limit ? `${profile.time_limit} ч в неделю` : null, term]
    .filter(Boolean)
    .join(' · ')
}

export function styleLabel(profile: CuratorProfile) {
  return profile.communication_style ? STYLE_LABEL[profile.communication_style] : null
}

export function aboutLine(profile: CuratorProfile) {
  return [
    profile.age ? plural(profile.age, ['год', 'года', 'лет']) : null,
    profile.current_status ? STUDENT_STATUS[profile.current_status] : null,
    profile.experience ? STUDENT_EXPERIENCE[profile.experience] : null,
  ]
    .filter(Boolean)
    .join(' · ')
}
