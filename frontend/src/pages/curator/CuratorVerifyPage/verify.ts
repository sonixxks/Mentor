import type { CuratorProfile } from '../../../api/curator'
import { plural } from '../../../lib/plural'

export function fullName(profile: CuratorProfile) {
  return [profile.last_name, profile.first_name, profile.middle_name].filter(Boolean).join(' ')
}

export function shortName(profile: CuratorProfile) {
  return [profile.first_name, profile.last_name].filter(Boolean).join(' ')
}

export function assetsLabel(profile: CuratorProfile) {
  const assets = profile.verification_assets ?? []
  const files = assets.filter((asset) => asset.type === 'file').length
  const links = assets.filter((asset) => asset.type === 'link').length
  const parts = [
    files > 0 ? plural(files, ['файл', 'файла', 'файлов']) : null,
    links > 0 ? plural(links, ['ссылка', 'ссылки', 'ссылок']) : null,
  ].filter(Boolean)
  return parts.length > 0 ? parts.join(' · ') : 'Нет документов'
}
