import type { ServicePackage } from '../../api/mentors'

const KEY = 'mock-packages'

const SEED: Record<string, ServicePackage[]> = {
  'u-mentor': [
    {
      id: 'pkg-1',
      title: 'Первый проект в машинном обучении',
      description:
        'Недели 1–2 — датасет и разметка\nНедели 3–6 — первая модель\nНедели 7–10 — оценка и доработка\nНедели 11–12 — проект в портфолио',
      result: 'Проект на GitHub с обученной моделью, метриками и описанием для резюме',
      price: 1000,
      session_count: 12,
      skills: ['Python', 'Machine Learning'],
      status: 'published',
      pairs_count: 1,
    },
    {
      id: 'pkg-2',
      title: 'Подготовка к стажировке',
      description: 'Разбор резюме, тестовое задание и пробное собеседование',
      result: 'Готовое резюме и уверенность на собеседовании',
      price: 0,
      session_count: 6,
      skills: ['Python', 'SQL'],
      status: 'draft',
      pairs_count: 0,
    },
  ],
}

function load(): Record<string, ServicePackage[]> {
  try {
    const saved = localStorage.getItem(KEY)
    return saved ? JSON.parse(saved) : SEED
  } catch {
    return SEED
  }
}

export const packages: Record<string, ServicePackage[]> = load()

export function savePackages() {
  localStorage.setItem(KEY, JSON.stringify(packages))
}
