import type { ServicePackage } from '../../../api/mentors'
import type { PackageInput } from '../../../api/packages'
import { plural } from '../../../lib/plural'

export type ProgramForm = {
  title: string
  description: string
  result: string
  sessions: number
  price: string
  skills: string[]
}

export const SESSIONS_MAX = 50

export const emptyProgram = (): ProgramForm => ({
  title: '',
  description: '',
  result: '',
  sessions: 6,
  price: '0',
  skills: [],
})

export function toProgramForm(item: ServicePackage): ProgramForm {
  return {
    title: item.title,
    description: item.description ?? '',
    result: item.result ?? '',
    sessions: item.session_count ?? 1,
    price: String(item.price ?? 0),
    skills: item.skills ?? [],
  }
}

export function toInput(form: ProgramForm): PackageInput {
  return {
    title: form.title.trim(),
    description: form.description.trim(),
    result: form.result.trim(),
    session_count: form.sessions,
    price: Number(form.price) || 0,
    skills: form.skills,
  }
}

export function validateProgram(form: ProgramForm) {
  if (!form.title.trim()) return 'Введите название программы'
  if (form.price.trim() === '' || Number(form.price) < 0 || Number.isNaN(Number(form.price))) {
    return 'Укажите цену за занятие, 0 — бесплатно'
  }
  return ''
}

export function priceLabel(price?: number) {
  return price ? `${price.toLocaleString('ru-RU')} ₽ за занятие` : 'бесплатно'
}

export function programMeta(item: ServicePackage) {
  const sessions = item.session_count
    ? plural(item.session_count, ['занятие', 'занятия', 'занятий'])
    : null
  return [sessions, priceLabel(item.price)].filter(Boolean).join(' · ')
}
