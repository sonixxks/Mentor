import type { ProfileResponse, UpdateProfileRequest } from '../../../api/profiles'
import { emptySchedule } from '../../../components/ui/HourGrid'
import { MAX_MONTHS } from '../types'
import type { SkillLevel, StudentAnswers } from '../types'

export function validateStudent(step: number, a: StudentAnswers) {
  if (step === 1) {
    const age = Number(a.age)
    if (!age || age < 14 || age > 99) return 'Укажи возраст от 14 до 99'

    if (!a.status) return 'Выбери, кто ты сейчас'

    if (
      (a.status === 'student' || a.status === 'graduate') &&
      (!a.university.trim() || !a.direction.trim())
    )
      return 'Укажи вуз и направление'

    if (a.status === 'student' && !a.course) return 'Выбери курс'

    if ((a.status === 'junior' || a.status === 'switcher') && !a.position.trim())
      return 'Укажи должность'

    if (!a.experience) return 'Выбери опыт работы'
  }

  if (step === 2) {
    if (a.targetSkills.length === 0) return 'Выбери хотя бы один навык, который хочешь развить'
  }

  if (step === 3) {
    if (a.goals.length === 0) return 'Выбери хотя бы одну цель'
    if (a.durationFrom < 1 || a.durationTo > MAX_MONTHS || a.durationFrom > a.durationTo)
      return `Проверь срок: от 1 до ${MAX_MONTHS} месяцев, «от» не больше «до»`
  }

  if (step === 4) {
    const hasTime = Object.values(a.schedule).some((hours) => hours.length > 0)
    if (!hasTime) return 'Отметь хотя бы один удобный час'
    if (!a.style) return 'Выбери стиль общения'
  }

  return ''
}

export function toProfile(a: StudentAnswers): UpdateProfileRequest {
  const studies = a.status === 'student' || a.status === 'graduate'
  const works = a.status === 'junior' || a.status === 'switcher'

  return {
    age: Number(a.age),
    current_status: a.status as UpdateProfileRequest['current_status'],
    university: studies ? a.university.trim() : undefined,
    major: studies ? a.direction.trim() : undefined,
    course: a.status === 'student' ? Number(a.course) : undefined,
    job_title: works ? a.position.trim() : undefined,
    company: works ? a.company.trim() || null : undefined,
    experience: a.experience,
    target_skills: a.targetSkills,
    current_skills: a.currentSkills.map((skill) => ({ skill: skill.name, level: skill.level })),
    main_goals: a.goals,
    min_duration_months: a.durationFrom,
    max_duration_months: a.durationTo,
    success_metric: a.success.trim() || undefined,
    time_limit: a.hoursPerWeek,
    availability_slots: a.schedule,
    communication_style: a.style as UpdateProfileRequest['communication_style'],
    onboarding_completed: true,
  }
}

export function fromProfile(profile: ProfileResponse): StudentAnswers {
  return {
    age: profile.age ? String(profile.age) : '',
    status: profile.current_status ?? '',
    university: profile.university ?? '',
    direction: profile.major ?? '',
    course: profile.course ? String(profile.course) : '',
    position: profile.job_title ?? '',
    company: profile.company ?? '',
    experience: profile.experience ?? '',
    targetSkills: profile.target_skills ?? [],
    currentSkills: (profile.current_skills ?? []).map((item) => ({
      name: item.skill,
      level: item.level as SkillLevel,
    })),
    goals: profile.main_goals ?? [],
    durationFrom: profile.min_duration_months ?? 3,
    durationTo: profile.max_duration_months ?? 6,
    success: profile.success_metric ?? '',
    hoursPerWeek: profile.time_limit ?? 2,
    schedule: { ...emptySchedule(), ...profile.availability_slots },
    style: profile.communication_style ?? '',
  }
}
