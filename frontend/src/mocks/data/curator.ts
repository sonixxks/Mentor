import type { CuratorProfile, Signal } from '../../api/curator'
import type { WorkspaceStatus } from '../../api/workspaces'

export type MockPair = {
  id: string
  status: WorkspaceStatus
  student_name: string
  mentor_name: string
  progress_percent: number
  started_days_ago: number
  inactive_days: number | null
  signals: Signal[]
}

type CuratorStore = {
  pairs: MockPair[]
  profiles: CuratorProfile[]
}

const KEY = 'mock-curator'

const PAIRS: MockPair[] = [
  {
    id: 'cw-1',
    status: 'stagnation',
    student_name: 'Илья Соколов',
    mentor_name: 'Алексей Миронов',
    progress_percent: 18,
    started_days_ago: 46,
    inactive_days: 12,
    signals: [
      { type: 'no_activity', value: 12 },
      { type: 'overdue_tasks', value: 3 },
    ],
  },
  {
    id: 'cw-2',
    status: 'active',
    student_name: 'Мария Кузнецова',
    mentor_name: 'Данил Королёв',
    progress_percent: 41,
    started_days_ago: 30,
    inactive_days: 2,
    signals: [
      { type: 'overdue_tasks', value: 2 },
      { type: 'bad_reviews', value: 2 },
    ],
  },
  {
    id: 'cw-3',
    status: 'active',
    student_name: 'Артём Волков',
    mentor_name: 'Ольга Лебедева',
    progress_percent: 55,
    started_days_ago: 38,
    inactive_days: 8,
    signals: [{ type: 'no_activity', value: 8 }],
  },
  {
    id: 'cw-4',
    status: 'paused',
    student_name: 'Дарья Морозова',
    mentor_name: 'Алексей Миронов',
    progress_percent: 33,
    started_days_ago: 60,
    inactive_days: 15,
    signals: [],
  },
  {
    id: 'cw-5',
    status: 'active',
    student_name: 'Никита Павлов',
    mentor_name: 'Данил Королёв',
    progress_percent: 72,
    started_days_ago: 52,
    inactive_days: 1,
    signals: [],
  },
  {
    id: 'cw-6',
    status: 'active',
    student_name: 'Екатерина Смирнова',
    mentor_name: 'Ольга Лебедева',
    progress_percent: 64,
    started_days_ago: 24,
    inactive_days: 0,
    signals: [],
  },
  {
    id: 'cw-7',
    status: 'active',
    student_name: 'Полина Орлова',
    mentor_name: 'Алексей Миронов',
    progress_percent: 27,
    started_days_ago: 12,
    inactive_days: 3,
    signals: [{ type: 'bad_reviews', value: 2 }],
  },
]

const emptySlots = () => ({ mon: [], tue: [], wed: [], thu: [], fri: [], sat: [], sun: [] })

const HELP_STUDENTS: CuratorProfile[] = [
  {
    id: 'cp-s1',
    user_id: 'cu-s1',
    role: 'student',
    email: 'sofia@test.ru',
    first_name: 'София',
    last_name: 'Андреева',
    age: 20,
    current_status: 'student',
    experience: 'none',
    university: 'УрФУ',
    course: 3,
    current_skills: [{ skill: 'Python', level: 2 }],
    target_skills: ['Machine Learning', 'Python', 'SQL'],
    main_goals: ['find_job_or_internship', 'build_project'],
    time_limit: 4,
    min_duration_months: 3,
    max_duration_months: 6,
    communication_style: 'structured',
    availability_slots: { ...emptySlots(), tue: [19, 20], thu: [19, 20] },
    needs_curator_help: true,
    onboarding_completed: true,
    verification_status: 'none',
  },
  {
    id: 'cp-s2',
    user_id: 'cu-s2',
    role: 'student',
    email: 'gleb@test.ru',
    first_name: 'Глеб',
    last_name: 'Захаров',
    age: 24,
    current_status: 'switcher',
    experience: 'over_3',
    current_skills: [{ skill: 'Figma', level: 1 }],
    target_skills: ['UX-исследования', 'Figma'],
    main_goals: ['change_direction', 'learn_new_skill'],
    time_limit: 6,
    min_duration_months: 2,
    max_duration_months: 4,
    communication_style: 'friendly',
    needs_curator_help: true,
    onboarding_completed: true,
    verification_status: 'none',
  },
  {
    id: 'cp-s3',
    user_id: 'cu-s3',
    role: 'student',
    email: 'vera@test.ru',
    first_name: 'Вера',
    last_name: 'Ковалёва',
    age: 22,
    current_status: 'graduate',
    experience: 'under_1',
    current_skills: [{ skill: 'JavaScript', level: 2 }],
    target_skills: ['React', 'TypeScript'],
    main_goals: ['find_job_or_internship', 'interview_prep'],
    time_limit: 3,
    min_duration_months: 1,
    max_duration_months: 3,
    communication_style: 'free',
    needs_curator_help: true,
    onboarding_completed: true,
    verification_status: 'none',
  },
]

const PENDING_MENTORS: CuratorProfile[] = [
  {
    id: 'cp-m1',
    user_id: 'cu-m1',
    role: 'mentor',
    email: 'roman@test.ru',
    first_name: 'Роман',
    last_name: 'Тихонов',
    middle_name: 'Сергеевич',
    job_title: 'Lead Frontend Developer',
    company: 'Финтех-стартап',
    experience: '5_to_10',
    hourly_rate: 2000,
    max_students: 3,
    current_skills: [
      { skill: 'React', level: 3 },
      { skill: 'TypeScript', level: 3 },
      { skill: 'Next.js', level: 2 },
    ],
    help_topics: ['portfolio', 'interview_prep'],
    is_published: false,
    onboarding_completed: true,
    needs_curator_help: false,
    verification_status: 'pending',
    verification_assets: [
      { id: 'va-1', type: 'file', name: 'Трудовая книжка.pdf', url: '#' },
      { id: 'va-2', type: 'file', name: 'Сертификат Яндекс Практикума.pdf', url: '#' },
      {
        id: 'va-3',
        type: 'link',
        name: 'https://linkedin.com/in/roman-tikhonov',
        url: 'https://linkedin.com/in/roman-tikhonov',
      },
    ],
  },
  {
    id: 'cp-m2',
    user_id: 'cu-m2',
    role: 'mentor',
    email: 'irina@test.ru',
    first_name: 'Ирина',
    last_name: 'Петрова',
    job_title: 'Product Designer',
    company: null,
    experience: '3_to_5',
    hourly_rate: 1200,
    max_students: 2,
    current_skills: [
      { skill: 'Figma', level: 3 },
      { skill: 'UX-исследования', level: 2 },
    ],
    help_topics: ['portfolio', 'change_direction'],
    is_published: false,
    onboarding_completed: true,
    needs_curator_help: false,
    verification_status: 'pending',
    verification_assets: [
      {
        id: 'va-4',
        type: 'link',
        name: 'https://behance.net/irina-petrova',
        url: 'https://behance.net/irina-petrova',
      },
    ],
  },
  {
    id: 'cp-m3',
    user_id: 'cu-m3',
    role: 'mentor',
    email: 'oleg@test.ru',
    first_name: 'Олег',
    last_name: 'Сидоров',
    job_title: 'Data Engineer',
    company: 'Банк',
    experience: 'over_10',
    hourly_rate: 2500,
    max_students: 4,
    current_skills: [
      { skill: 'SQL', level: 3 },
      { skill: 'Python', level: 3 },
    ],
    help_topics: ['first_job_in_it', 'code_review'],
    is_published: false,
    onboarding_completed: true,
    needs_curator_help: false,
    verification_status: 'pending',
    verification_assets: [
      { id: 'va-5', type: 'file', name: 'Диплом.pdf', url: '#' },
      { id: 'va-6', type: 'file', name: 'Справка с работы.pdf', url: '#' },
    ],
  },
]

const seed = (): CuratorStore => ({
  pairs: PAIRS,
  profiles: [...HELP_STUDENTS, ...PENDING_MENTORS],
})

function load(): CuratorStore {
  try {
    const saved = localStorage.getItem(KEY)
    return saved ? JSON.parse(saved) : seed()
  } catch {
    return seed()
  }
}

export const curatorStore: CuratorStore = load()

export function saveCurator() {
  localStorage.setItem(KEY, JSON.stringify(curatorStore))
}
