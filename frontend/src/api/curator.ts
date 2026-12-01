import { apiFetch } from './client'
import type { MentorSummary, Page } from './mentors'
import type { ProfileResponse } from './profiles'
import type { MentorRequest } from './requests'
import type { WorkspaceStatus } from './workspaces'

export type Severity = 'green' | 'yellow' | 'red'

export type SignalType = 'no_activity' | 'overdue_tasks' | 'bad_reviews'

export type Signal = {
  type: SignalType
  value: number
}

export type CuratorWorkspace = {
  id: string
  status: WorkspaceStatus
  severity: Severity
  student_name: string
  mentor_name: string
  progress_percent: number
  started_at: string
  last_activity_at: string | null
  signals: Signal[]
}

export type StatusCounts = {
  total: number
  active: number
  paused: number
  stagnation: number
}

export type CuratorWorkspacePage = Page<CuratorWorkspace> & { counts: StatusCounts }

export type WorkspaceSort = 'severity' | 'activity'

export type CuratorWorkspaceFilters = {
  q?: string
  sort?: WorkspaceSort
  has_signals?: boolean
  page?: number
  limit?: number
}

export type NotifyTarget = 'student' | 'mentor' | 'both'

export type VerificationAsset = {
  id: string
  type: 'file' | 'link'
  name: string
  url: string
}

export type CuratorProfile = ProfileResponse & {
  email: string
  avatar_url?: string | null
  verification_assets?: VerificationAsset[]
  free_slots?: number
}

export type CuratorProfileFilters = {
  needs_help?: boolean
  verification_status?: 'none' | 'pending' | 'verified' | 'rejected'
  page?: number
  limit?: number
}

export type VerificationDecision = 'verified' | 'rejected'

export type Candidate = MentorSummary & { match: NonNullable<MentorSummary['match']> }

function toQuery(filters: object) {
  const params = new URLSearchParams()
  Object.entries(filters).forEach(([key, value]) => {
    if (value === undefined || value === '' || value === false) return
    params.set(key, String(value))
  })
  return params.toString()
}

export function getCuratorWorkspaces(filters: CuratorWorkspaceFilters) {
  return apiFetch<CuratorWorkspacePage>(`/curator/workspaces?${toQuery({ limit: 50, ...filters })}`)
}

export function setWorkspaceStatus(id: string, status: WorkspaceStatus) {
  return apiFetch<unknown>(`/curator/workspaces/${id}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  })
}

export function notifyWorkspace(id: string, target: NotifyTarget, message: string) {
  return apiFetch<void>(`/curator/workspaces/${id}/notify`, {
    method: 'POST',
    body: JSON.stringify({ target, message }),
  })
}

export function getCuratorProfiles(filters: CuratorProfileFilters) {
  return apiFetch<Page<CuratorProfile>>(`/curator/profiles?${toQuery({ limit: 50, ...filters })}`)
}

export function resolveHelp(id: string, comment: string) {
  return apiFetch<CuratorProfile>(`/curator/profiles/${id}/help-resolved`, {
    method: 'PATCH',
    body: JSON.stringify({ comment }),
  })
}

export function setVerification(id: string, status: VerificationDecision, comment = '') {
  return apiFetch<CuratorProfile>(`/curator/profiles/${id}/verification`, {
    method: 'PATCH',
    body: JSON.stringify({ status, comment }),
  })
}

export function requestDocuments(id: string, comment: string) {
  return apiFetch<void>(`/curator/profiles/${id}/verification/request-documents`, {
    method: 'POST',
    body: JSON.stringify({ comment }),
  })
}

export function getCandidates(profileId: string) {
  return apiFetch<Candidate[]>(`/curator/profiles/${profileId}/candidates`)
}

export function proposeMentor(studentId: string, mentorId: string) {
  return apiFetch<MentorRequest>('/curator/requests', {
    method: 'POST',
    body: JSON.stringify({ student_id: studentId, mentor_id: mentorId }),
  })
}
