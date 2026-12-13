import type { AvailabilitySlots } from '../../../api/profiles'
import { DAYS } from '../../../components/ui/HourGrid'
import { ekbDate, ekbTime } from '../../../lib/dates'

export const HOUR_FROM = 8
export const HOUR_TO = 22
export const HOUR_PX = 48

export const PAIR_COLORS = [
  'var(--color-accent-light)',
  'var(--color-success)',
  'var(--color-warning)',
  'var(--color-text-on-accent-soft)',
]

export const WEEKDAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']

function parse(date: string) {
  return new Date(`${date}T12:00:00Z`)
}

export function addDays(date: string, days: number) {
  const value = parse(date)
  value.setUTCDate(value.getUTCDate() + days)
  return value.toISOString().slice(0, 10)
}

export function mondayOf(date: string) {
  const weekday = (parse(date).getUTCDay() + 6) % 7
  return addDays(date, -weekday)
}

export function weekDays(monday: string) {
  return WEEKDAYS.map((label, index) => {
    const date = addDays(monday, index)
    return { key: DAYS[index], label, date, number: parse(date).getUTCDate() }
  })
}

function dayMonth(date: string) {
  return parse(date).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', timeZone: 'UTC' })
}

export function weekTitle(monday: string) {
  const sunday = addDays(monday, 6)
  return `${dayMonth(monday)} — ${dayMonth(sunday)} ${parse(sunday).getUTCFullYear()}`
}

export function dayTitle(date: string) {
  const text = parse(date).toLocaleDateString('ru-RU', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  })
  return text[0].toUpperCase() + text.slice(1)
}

export function hourOf(iso: string) {
  const [hours, minutes] = ekbTime(iso).split(':').map(Number)
  return hours + minutes / 60
}

export function placement(startHour: number, endHour: number) {
  const from = Math.max(startHour, HOUR_FROM)
  const to = Math.min(endHour, HOUR_TO)
  if (to <= from) return null
  return { top: (from - HOUR_FROM) * HOUR_PX + 1, height: (to - from) * HOUR_PX - 3 }
}

export function freeBlocks(
  slots: AvailabilitySlots | null | undefined,
  day: (typeof DAYS)[number],
) {
  const hours = [...(slots?.[day] ?? [])].sort((a, b) => a - b)
  const blocks: { from: number; to: number }[] = []
  hours.forEach((hour) => {
    const last = blocks[blocks.length - 1]
    if (last && last.to === hour) last.to = hour + 1
    else blocks.push({ from: hour, to: hour + 1 })
  })
  return blocks
}

export function monthStart(date: string) {
  return `${date.slice(0, 7)}-01`
}

export function addMonths(first: string, months: number) {
  const value = parse(first)
  value.setUTCDate(1)
  value.setUTCMonth(value.getUTCMonth() + months)
  return value.toISOString().slice(0, 10)
}

export type MonthDay = {
  date: string
  number: number
  inMonth: boolean
}

export function monthDays(first: string) {
  const last = addDays(addMonths(first, 1), -1)
  const end = addDays(mondayOf(last), 6)
  const days: MonthDay[] = []

  for (let date = mondayOf(first); date <= end; date = addDays(date, 1)) {
    days.push({
      date,
      number: parse(date).getUTCDate(),
      inMonth: date.slice(0, 7) === first.slice(0, 7),
    })
  }

  return days
}

export function monthTitle(first: string) {
  const month = parse(first).toLocaleDateString('ru-RU', { month: 'long', timeZone: 'UTC' })
  return `${month[0].toUpperCase()}${month.slice(1)} ${parse(first).getUTCFullYear()}`
}

export function sameDay(iso: string, date: string) {
  return ekbDate(iso) === date
}
