import type { PublicRole } from '../types'

const CLIENT_ID = import.meta.env.VITE_YANDEX_CLIENT_ID as string | undefined
const KEY = 'yandex-auth'

export type YandexIntent = {
  state: string
  role?: PublicRole
}

export const yandexEnabled = Boolean(CLIENT_ID)

export function yandexRedirectUri() {
  return `${window.location.origin}/auth/yandex`
}

export function startYandexAuth(role?: PublicRole) {
  if (!CLIENT_ID) return

  const intent: YandexIntent = { state: crypto.randomUUID(), role }
  sessionStorage.setItem(KEY, JSON.stringify(intent))

  const params = new URLSearchParams({
    response_type: 'code',
    client_id: CLIENT_ID,
    redirect_uri: yandexRedirectUri(),
    state: intent.state,
  })

  window.location.assign(`https://oauth.yandex.ru/authorize?${params}`)
}

export function readYandexIntent(): YandexIntent | null {
  try {
    const raw = sessionStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as YandexIntent) : null
  } catch {
    return null
  }
}

export function clearYandexIntent() {
  sessionStorage.removeItem(KEY)
}
