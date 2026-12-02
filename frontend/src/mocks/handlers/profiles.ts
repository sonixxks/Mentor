import { http, HttpResponse } from 'msw'
import type { VerificationAsset } from '../../api/profiles'
import { MENTORS } from '../data/mentors'
import { MENTOR_ID_BY_USER } from '../data/requests'
import { SKILLS } from '../data/skills'
import { API, currentUser, error, save, unauthorized } from '../db'
import type { MockUser } from '../db'

type MockProfile = Record<string, unknown> & {
  verification_status: string
  verification_assets: VerificationAsset[]
  is_published?: boolean
}

const CATALOG_ONLY = [
  'id',
  'rating_avg',
  'reviews_count',
  'match',
  'service_packages',
  'free_slots',
]

function catalogDefaults(user: MockUser) {
  const mentor = MENTORS.find((item) => item.id === MENTOR_ID_BY_USER[user.id])
  if (!mentor) return {}
  const fields: Record<string, unknown> = { ...mentor }
  CATALOG_ONLY.forEach((key) => delete fields[key])
  return {
    ...fields,
    is_published: true,
    verification_status: 'verified',
    verification_assets: [
      {
        id: 'asset-1',
        type: 'file',
        name: 'Диплом магистра.pdf',
        url: 'https://example.com/diploma.pdf',
      },
      {
        id: 'asset-2',
        type: 'link',
        name: 'https://github.com/dkorolev',
        url: 'https://github.com/dkorolev',
      },
    ],
  }
}

function profileOf(user: MockUser): MockProfile {
  return {
    id: user.id,
    user_id: user.id,
    role: user.role,
    verification_status: 'none',
    verification_assets: [] as VerificationAsset[],
    ...catalogDefaults(user),
    ...user.profile,
  }
}

function assetsResponse(user: MockUser) {
  const profile = profileOf(user)
  return {
    verification_status: profile.verification_status,
    verification_assets: profile.verification_assets,
  }
}

export const profileHandlers = [
  http.get(`${API}/profiles/me`, ({ request }) => {
    const user = currentUser(request)
    if (!user) return unauthorized()
    return HttpResponse.json(profileOf(user))
  }),

  http.patch(`${API}/profiles/me`, async ({ request }) => {
    const user = currentUser(request)
    if (!user) return unauthorized()
    const patch = (await request.json()) as Record<string, unknown>

    user.profile = { ...user.profile, ...patch }
    const profile = profileOf(user)
    if (
      user.role === 'mentor' &&
      patch.is_published === true &&
      profile.verification_status === 'none' &&
      profile.verification_assets.length > 0
    ) {
      user.profile.verification_status = 'pending'
    }
    save()
    return HttpResponse.json(profileOf(user))
  }),

  http.post(`${API}/profiles/me/verification-assets`, async ({ request }) => {
    const user = currentUser(request)
    if (!user) return unauthorized()
    if (user.role !== 'mentor') return error(403, 'FORBIDDEN', 'Только для наставника')

    const form = await request.formData()
    const added: VerificationAsset[] = [
      ...form.getAll('files').map((file) => ({
        id: crypto.randomUUID(),
        type: 'file' as const,
        name: (file as File).name,
        url: 'https://example.com/file.pdf',
      })),
      ...form.getAll('links').map((link) => ({
        id: crypto.randomUUID(),
        type: 'link' as const,
        name: String(link),
        url: String(link),
      })),
    ]

    const profile = profileOf(user)
    if (profile.verification_assets.length + added.length > 10) {
      return error(400, 'VALIDATION_ERROR', 'Не больше 10 материалов')
    }

    user.profile.verification_assets = [...profile.verification_assets, ...added]
    const status = profile.verification_status
    if (
      status === 'verified' ||
      status === 'rejected' ||
      (status === 'none' && profile.is_published)
    ) {
      user.profile.verification_status = 'pending'
    }
    save()
    return HttpResponse.json(assetsResponse(user))
  }),

  http.delete(`${API}/profiles/me/verification-assets/:assetId`, ({ params, request }) => {
    const user = currentUser(request)
    if (!user) return unauthorized()

    const profile = profileOf(user)
    user.profile.verification_assets = profile.verification_assets.filter(
      (asset) => asset.id !== params.assetId,
    )
    save()
    return HttpResponse.json(assetsResponse(user))
  }),

  http.get(`${API}/skills`, ({ request }) => {
    const url = new URL(request.url)
    const q = url.searchParams.get('q')?.toLowerCase() ?? ''
    const limit = Number(url.searchParams.get('limit') ?? 20)
    const result = SKILLS.filter((name) => name.toLowerCase().includes(q)).slice(0, limit)
    return HttpResponse.json(result)
  }),
]
