import { emptySchedule } from '../../components/ui/HourGrid'
import type { Schedule } from '../../components/ui/HourGrid'

export type SkillLevel = 1 | 2 | 3

export type StudentSkill = { name: string; level: SkillLevel }

export const MAX_MONTHS = 12

export type StudentAnswers = {
  age: string
  status: string
  university: string
  direction: string
  course: string
  position: string
  company: string
  experience: string
  targetSkills: string[]
  currentSkills: StudentSkill[]
  goals: string[]
  durationFrom: number
  durationTo: number
  success: string
  hoursPerWeek: number
  schedule: Schedule
  style: string
}

export const initialStudent: StudentAnswers = {
  age: '',
  status: '',
  university: '',
  direction: '',
  course: '',
  position: '',
  company: '',
  experience: '',
  targetSkills: [],
  currentSkills: [],
  goals: [],
  durationFrom: 3,
  durationTo: 6,
  success: '',
  hoursPerWeek: 2,
  schedule: emptySchedule(),
  style: '',
}

export type MentorSkill = { name: string; level: 'confident' | 'expert' }

export type MentorAnswers = {
  position: string
  company: string
  selfEmployed: boolean
  experience: string
  about: string
  links: string[]
  skills: MentorSkill[]
  studentLevels: string[]
  goals: string[]
  durationFrom: number
  durationTo: number
  maxStudents: number
  paid: boolean
  price: string
  hoursPerWeek: number
  schedule: Schedule
  style: string
  visible: boolean
}

export const initialMentor: MentorAnswers = {
  position: '',
  company: '',
  selfEmployed: false,
  experience: '',
  about: '',
  links: [''],
  skills: [],
  studentLevels: [],
  goals: [],
  durationFrom: 1,
  durationTo: 6,
  maxStudents: 3,
  paid: false,
  price: '',
  hoursPerWeek: 4,
  schedule: emptySchedule(),
  style: '',
  visible: true,
}
