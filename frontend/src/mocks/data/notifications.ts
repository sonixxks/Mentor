import type { AppNotification, NotificationType } from '../../api/notifications'

const KEY = 'mock-notifications'
const MINUTE = 60 * 1000

type Store = Record<string, AppNotification[]>

function ago(minutes: number) {
  return new Date(Date.now() - minutes * MINUTE).toISOString()
}

function item(
  type: NotificationType,
  title: string,
  minutes: number,
  read = false,
  message?: string,
) {
  return { id: crypto.randomUUID(), type, title, message, is_read: read, created_at: ago(minutes) }
}

function seedFor(role: string): AppNotification[] {
  if (role === 'mentor') {
    return [
      item('request_update', 'Новая заявка от ученика Ивана', 15),
      item('task_review', 'Екатерина отправила задачу «Собрать датасет» на проверку', 70),
      item('new_message', 'Новое сообщение от Екатерины', 180),
      item('meeting_update', 'Екатерина перенесла встречу на четверг, 18:00', 60 * 26, true),
      item(
        'system_alert',
        'Куратор подтвердил ваш опыт',
        60 * 24 * 5,
        true,
        'Анкета видна в каталоге и участвует в подборе.',
      ),
    ]
  }
  return [
    item(
      'request_update',
      'Данил Королёв принял вашу заявку. Подтвердите, чтобы начать работу',
      10,
    ),
    item('task_review', 'Данил вернул задачу «Вёрстка каталога» на доработку', 60),
    item('new_message', 'Новое сообщение от Данила', 130),
    item(
      'new_recommendations',
      'В подборке появились 2 новых наставника с совпадением выше 85%',
      300,
    ),
    item('meeting_update', 'Встреча с Данилом перенесена на четверг, 18:00', 60 * 26, true),
    item(
      'system_alert',
      'Сообщение от куратора',
      60 * 24 * 6,
      true,
      'Если понадобится помощь с выбором наставника — нажми «Запросить помощь куратора».',
    ),
  ]
}

function load(): Store {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}')
  } catch {
    return {}
  }
}

const store: Store = load()

export function notificationsOf(userId: string, role: string) {
  if (!store[userId]) {
    store[userId] = seedFor(role)
    saveNotifications()
  }
  return store[userId]
}

export function saveNotifications() {
  localStorage.setItem(KEY, JSON.stringify(store))
}
