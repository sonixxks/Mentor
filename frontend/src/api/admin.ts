import { apiFetch } from './client'
import type { Page } from './mentors'

export type AdminRole = 'student' | 'mentor' | 'curator' | 'admin'

export type AdminStatus = 'active' | 'hidden' | 'awaiting_match' | 'invited'

export type AdminUser = {
  id: string
  first_name: string
  last_name: string
  email: string
  role: AdminRole
  status: AdminStatus
  created_at: string
}

export type AdminCounts = {
  students: number
  mentors: number
  curators: number
  active_pairs: number
}

export type AdminUserPage = Page<AdminUser> & { counts: AdminCounts }

export type AdminUserFilters = {
  role?: Exclude<AdminRole, 'admin'>
  q?: string
  page?: number
}

export const ADMIN_PAGE_SIZE = 20

export function getAdminUsers(filters: AdminUserFilters) {
  const params = new URLSearchParams({
    limit: String(ADMIN_PAGE_SIZE),
    page: String(filters.page ?? 1),
  })
  if (filters.role) params.set('role', filters.role)
  if (filters.q) params.set('q', filters.q)
  return apiFetch<AdminUserPage>(`/admin/users?${params}`)
}

export type CuratorInput = {
  first_name: string
  last_name: string
  email: string
}

export function createCurator(input: CuratorInput) {
  return apiFetch<AdminUser>('/admin/curators', {
    method: 'POST',
    body: JSON.stringify(input),
  })
}
