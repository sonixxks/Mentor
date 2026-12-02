import { useSyncExternalStore } from 'react'

const KEY = 'compare-mentors'
export const COMPARE_MAX = 3

const listeners = new Set<() => void>()

function read(): string[] {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(saved) ? saved.slice(0, COMPARE_MAX) : []
  } catch {
    return []
  }
}

let current = read()

function persist(next: string[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
    return true
  } catch {
    return false
  }
}

function write(next: string[]) {
  current = next
  persist(next)
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useCompare() {
  const ids = useSyncExternalStore(subscribe, () => current)

  return {
    ids,
    full: ids.length >= COMPARE_MAX,
    has: (id: string) => ids.includes(id),
    toggle: (id: string) => {
      if (ids.includes(id)) write(ids.filter((item) => item !== id))
      else if (ids.length < COMPARE_MAX) write([...ids, id])
    },
    remove: (id: string) => write(ids.filter((item) => item !== id)),
    clear: () => write([]),
  }
}
