import { Bell, CalendarClock, ClipboardCheck, Inbox, MessageCircle, Sparkles } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { AppNotification, NotificationType } from '../../api/notifications'
import type { Role } from '../../types'

export const TYPE_META: Record<NotificationType, { icon: LucideIcon; label: string }> = {
  request_update: { icon: Inbox, label: 'заявки' },
  task_review: { icon: ClipboardCheck, label: 'задачи' },
  new_message: { icon: MessageCircle, label: 'сообщения' },
  new_recommendations: { icon: Sparkles, label: 'рекомендации' },
  meeting_update: { icon: CalendarClock, label: 'встречи' },
  system_alert: { icon: Bell, label: 'от куратора' },
}

export function linkOf(item: AppNotification, role: Role) {
  const base = `/${role}`
  switch (item.type) {
    case 'request_update':
      return `${base}/requests`
    case 'task_review':
      return role === 'mentor' ? '/mentor/students' : '/student/workspace'
    case 'new_message':
      return `${base}/chat`
    case 'new_recommendations':
      return role === 'student' ? '/student' : null
    case 'meeting_update':
      return `${base}/calendar`
    default:
      return null
  }
}

export function timeLabel(iso: string) {
  const minutes = Math.round((Date.now() - Date.parse(iso)) / 60000)
  if (minutes < 1) return 'только что'
  if (minutes < 60) return `${minutes} мин назад`
  if (isToday(iso)) {
    return new Date(iso).toLocaleTimeString('ru-RU', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Yekaterinburg',
    })
  }
  return new Date(iso).toLocaleDateString('ru-RU', {
    day: 'numeric',
    month: 'long',
    timeZone: 'Asia/Yekaterinburg',
  })
}

export function isToday(iso: string) {
  const day = (value: Date) => value.toLocaleDateString('ru-RU', { timeZone: 'Asia/Yekaterinburg' })
  return day(new Date(iso)) === day(new Date())
}
