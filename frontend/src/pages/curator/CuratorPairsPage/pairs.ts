import type { CuratorWorkspace, Severity, Signal } from '../../../api/curator'
import type { WorkspaceStatus } from '../../../api/workspaces'
import { plural } from '../../../lib/plural'

export const PAIR_STATUS: Record<WorkspaceStatus, string> = {
  active: 'Активна',
  paused: 'На паузе',
  stagnation: 'Стагнация',
  completed: 'Завершена',
}

export const SEVERITY_TITLE: Record<Severity, string> = {
  red: 'Почему красный',
  yellow: 'Почему жёлтый',
  green: 'Почему зелёный',
}

export function signalText(signal: Signal) {
  if (signal.type === 'no_activity') {
    return `Нет активности ${plural(signal.value, ['день', 'дня', 'дней'])}`
  }
  if (signal.type === 'overdue_tasks') {
    return `Просрочено ${plural(signal.value, ['задача', 'задачи', 'задач'])}`
  }
  return `Последняя встреча оценена на ${signal.value}/5`
}

export function reasons(pair: CuratorWorkspace) {
  const list = pair.signals.map(signalText)
  if (pair.status === 'stagnation') list.unshift('Пара в статусе «Стагнация» — нужен разговор')
  if (pair.status === 'paused') list.unshift('Пара на паузе')
  return list
}

export function rowSignal(pair: CuratorWorkspace) {
  if (pair.signals.length > 0) return signalText(pair.signals[0])
  if (pair.status === 'stagnation') return 'Стагнация'
  if (pair.status === 'paused') return 'На паузе'
  return 'Всё в порядке'
}
