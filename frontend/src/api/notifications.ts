import { apiFetch } from './client'

export type NotificationType =
  | 'request_update'
  | 'task_review'
  | 'new_message'
  | 'new_recommendations'
  | 'meeting_update'
  | 'system_alert'

export type NotificationCategory = 'requests' | 'tasks' | 'messages'

export type AppNotification = {
  id: string
  type: NotificationType
  title: string
  message?: string
  entity_id?: string
  is_read: boolean
  created_at: string
}

export type NotificationPage = {
  total: number
  page: number
  unread_count: number
  items: AppNotification[]
}

export type UnreadCounts = {
  total: number
  requests: number
  tasks: number
  messages: number
}

export function getNotifications(category?: NotificationCategory) {
  const params = new URLSearchParams({ limit: '100' })
  if (category) params.set('category', category)
  return apiFetch<NotificationPage>(`/notifications?${params}`)
}

export function getUnreadCounts() {
  return apiFetch<UnreadCounts>('/notifications/unread-count')
}

export function markAllRead(category?: NotificationCategory) {
  const query = category ? `?category=${category}` : ''
  return apiFetch<void>(`/notifications/read-all${query}`, { method: 'PATCH' })
}

export function markRead(id: string) {
  return apiFetch<void>(`/notifications/${id}/read`, { method: 'PATCH' })
}
