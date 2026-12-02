import { http, HttpResponse } from 'msw'
import type {
  AppNotification,
  NotificationCategory,
  NotificationType,
} from '../../api/notifications'
import { notificationsOf, saveNotifications } from '../data/notifications'
import { API, currentUser, error, unauthorized } from '../db'

const CATEGORY_TYPES: Record<NotificationCategory, NotificationType[]> = {
  requests: ['request_update'],
  tasks: ['task_review', 'meeting_update'],
  messages: ['new_message'],
}

function inCategory(item: AppNotification, category: NotificationCategory) {
  return CATEGORY_TYPES[category].includes(item.type)
}

export const notificationHandlers = [
  http.get(`${API}/notifications/unread-count`, ({ request }) => {
    const user = currentUser(request)
    if (!user) return unauthorized()
    const unread = notificationsOf(user.id, user.role).filter((item) => !item.is_read)
    return HttpResponse.json({
      total: unread.length,
      requests: unread.filter((item) => inCategory(item, 'requests')).length,
      tasks: unread.filter((item) => inCategory(item, 'tasks')).length,
      messages: unread.filter((item) => inCategory(item, 'messages')).length,
    })
  }),

  http.get(`${API}/notifications`, ({ request }) => {
    const user = currentUser(request)
    if (!user) return unauthorized()
    const category = new URL(request.url).searchParams.get(
      'category',
    ) as NotificationCategory | null
    const all = notificationsOf(user.id, user.role)
    const items = (category ? all.filter((item) => inCategory(item, category)) : all)
      .slice()
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
    return HttpResponse.json({
      total: items.length,
      page: 1,
      unread_count: all.filter((item) => !item.is_read).length,
      items,
    })
  }),

  http.patch(`${API}/notifications/read-all`, ({ request }) => {
    const user = currentUser(request)
    if (!user) return unauthorized()
    const category = new URL(request.url).searchParams.get(
      'category',
    ) as NotificationCategory | null
    notificationsOf(user.id, user.role).forEach((item) => {
      if (!category || inCategory(item, category)) item.is_read = true
    })
    saveNotifications()
    return new HttpResponse(null, { status: 204 })
  }),

  http.patch(`${API}/notifications/:id/read`, ({ params, request }) => {
    const user = currentUser(request)
    if (!user) return unauthorized()
    const item = notificationsOf(user.id, user.role).find((entry) => entry.id === params.id)
    if (!item) return error(404, 'NOT_FOUND', 'Уведомление не найдено')
    item.is_read = true
    saveNotifications()
    return new HttpResponse(null, { status: 204 })
  }),
]
