import type {
  NotificationPreferences,
  ProfileResponse,
  UpdateProfileRequest,
} from '../../../api/profiles'
import { emptySchedule } from '../../../components/ui/HourGrid'
import type { Schedule } from '../../../components/ui/HourGrid'

export type MentorSkill = { name: string; level: 2 | 3 }

export type EmailNotify = { requests: boolean; tasks: boolean; messages: boolean }

export type ProfileForm = {
  jobTitle: string
  company: string
  experience: string
  bio: string
  skills: MentorSkill[]
  helpTopics: string[]
  studentLevels: string[]
  style: string
  maxStudents: number
  hoursPerWeek: number
  paid: boolean
  price: string
  schedule: Schedule
  published: boolean
  email: EmailNotify
}

export const BIO_MAX = 300

export const EXPERIENCE_OPTIONS = [
  { value: '1_to_3', label: '1–3 года' },
  { value: '3_to_5', label: '3–5 лет' },
  { value: '5_to_10', label: '5–10 лет' },
  { value: 'over_10', label: '10+ лет' },
]

export const HELP_TOPICS = [
  { value: 'interview_prep', title: 'Подготовка к собеседованию' },
  { value: 'code_review', title: 'Разбор кода' },
  { value: 'portfolio', title: 'Портфолио и проекты' },
  { value: 'career_growth', title: 'Развитие карьеры' },
  { value: 'change_direction', title: 'Смена направления' },
  { value: 'soft_skills', title: 'Развитие soft skills' },
  { value: 'first_job_in_it', title: 'Первая работа в IT' },
]

export const STUDENT_LEVELS = [
  { value: 'beginner', title: 'Начинающие' },
  { value: 'has_basics', title: 'Есть база' },
  { value: 'advanced', title: 'Продвинутые' },
]

export function toForm(profile: ProfileResponse): ProfileForm {
  const prefs = profile.notification_preferences ?? {}
  const rate = profile.hourly_rate ?? 0

  return {
    jobTitle: profile.job_title ?? '',
    company: profile.company ?? '',
    experience: profile.experience ?? '',
    bio: profile.bio ?? '',
    skills: (profile.current_skills ?? []).map((item) => ({
      name: item.skill,
      level: item.level === 3 ? 3 : 2,
    })),
    helpTopics: profile.help_topics ?? [],
    studentLevels: profile.target_student_levels ?? [],
    style: profile.communication_style ?? '',
    maxStudents: profile.max_students ?? 3,
    hoursPerWeek: profile.time_limit ?? 4,
    paid: rate > 0,
    price: rate > 0 ? String(rate) : '',
    schedule: { ...emptySchedule(), ...profile.availability_slots },
    published: Boolean(profile.is_published),
    email: {
      requests: prefs.requests?.email ?? true,
      tasks: prefs.tasks?.email ?? true,
      messages: prefs.messages?.email ?? true,
    },
  }
}

export function validate(form: ProfileForm) {
  if (!form.jobTitle.trim()) return 'Укажите должность'
  if (!form.experience) return 'Выберите опыт работы'
  if (!form.bio.trim()) return 'Расскажите коротко о себе'
  if (form.bio.trim().length > BIO_MAX) return `«О себе» — не больше ${BIO_MAX} символов`
  if (form.skills.length === 0) return 'Добавьте хотя бы один навык'
  if (form.helpTopics.length === 0) return 'Выберите, с чем помогаете'
  if (form.studentLevels.length === 0) return 'Выберите уровень учеников'
  if (!form.style) return 'Выберите стиль наставничества'
  if (form.paid && !(Number(form.price) > 0)) return 'Укажите цену за занятие'
  if (!Object.values(form.schedule).some((hours) => hours.length > 0)) {
    return 'Отметьте хотя бы один удобный час'
  }
  return ''
}

function channels(current: NotificationPreferences[keyof NotificationPreferences], email: boolean) {
  return { site: current?.site ?? true, email }
}

export function toPayload(form: ProfileForm, profile: ProfileResponse): UpdateProfileRequest {
  const prefs = profile.notification_preferences ?? {}

  return {
    job_title: form.jobTitle.trim(),
    company: form.company.trim() || null,
    experience: form.experience,
    bio: form.bio.trim(),
    current_skills: form.skills.map((skill) => ({ skill: skill.name, level: skill.level })),
    help_topics: form.helpTopics,
    target_student_levels: form.studentLevels,
    communication_style: form.style as UpdateProfileRequest['communication_style'],
    max_students: form.maxStudents,
    time_limit: form.hoursPerWeek,
    hourly_rate: form.paid ? Number(form.price) : 0,
    availability_slots: form.schedule,
    is_published: form.published,
    notification_preferences: {
      ...prefs,
      requests: channels(prefs.requests, form.email.requests),
      tasks: channels(prefs.tasks, form.email.tasks),
      messages: channels(prefs.messages, form.email.messages),
    },
  }
}
