import { apiFetch } from './client'
import type { ServicePackage } from './mentors'

export type PackageStatus = 'draft' | 'published' | 'archived'

export type PackageInput = {
  title?: string
  description?: string
  result?: string
  price?: number
  session_count?: number
  skills?: string[]
  status?: Exclude<PackageStatus, 'archived'>
}

export function getMyPackages() {
  return apiFetch<ServicePackage[]>('/profiles/me/packages')
}

export function createPackage(input: PackageInput) {
  return apiFetch<ServicePackage>('/profiles/me/packages', {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export function updatePackage(id: string, input: PackageInput) {
  return apiFetch<ServicePackage>(`/packages/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  })
}

export function deletePackage(id: string) {
  return apiFetch<void>(`/packages/${id}`, { method: 'DELETE' })
}
