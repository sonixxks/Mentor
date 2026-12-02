import { useMutation, useQueryClient } from '@tanstack/react-query'
import { FileText, Link2, ShieldCheck, X } from 'lucide-react'
import { useState } from 'react'
import { addVerificationAssets, deleteVerificationAsset } from '../../../api/profiles'
import type { ProfileResponse, VerificationResponse } from '../../../api/profiles'
import { Button } from '../../../components/ui/Button'
import { FileUpload } from '../../../components/ui/FileUpload'
import { Input } from '../../../components/ui/Input'
import { errorMessage } from '../../../lib/errorMessage'
import { isUrl } from '../../../lib/validation'
import styles from './MyProfilePage.module.css'

const STATUS: Record<string, { label: string; tone: string }> = {
  none: { label: 'Не отправлено на проверку', tone: 'neutral' },
  pending: { label: 'На проверке у куратора', tone: 'review' },
  verified: { label: 'Опыт подтверждён', tone: 'success' },
  rejected: { label: 'Проверка отклонена', tone: 'danger' },
}

const MAX_ASSETS = 10

type VerificationCardProps = {
  profile: ProfileResponse
}

export function VerificationCard({ profile }: VerificationCardProps) {
  const queryClient = useQueryClient()
  const [adding, setAdding] = useState(false)
  const [files, setFiles] = useState<File[]>([])
  const [link, setLink] = useState('')
  const [linkError, setLinkError] = useState('')

  const assets = profile.verification_assets ?? []
  const status = STATUS[profile.verification_status] ?? STATUS.none
  const left = MAX_ASSETS - assets.length

  function applyResult(result: VerificationResponse) {
    queryClient.setQueryData<ProfileResponse>(['profile', 'me'], (old) =>
      old
        ? {
            ...old,
            verification_status: result.verification_status,
            verification_assets: result.verification_assets ?? old.verification_assets,
          }
        : old,
    )
  }

  const add = useMutation({
    mutationFn: () => {
      const url = link.trim()
      const full = url && !/^https?:\/\//.test(url) ? `https://${url}` : url
      return addVerificationAssets(files, full ? [full] : [])
    },
    onSuccess: (result) => {
      applyResult(result)
      setFiles([])
      setLink('')
      setAdding(false)
    },
  })

  const remove = useMutation({
    mutationFn: deleteVerificationAsset,
    onSuccess: applyResult,
  })

  function submit() {
    const url = link.trim()
    if (url && !isUrl(url)) {
      setLinkError('Проверьте ссылку, например https://github.com/name')
      return
    }
    if (files.length === 0 && !url) {
      setLinkError('Прикрепите файл или добавьте ссылку')
      return
    }
    if (files.length + (url ? 1 : 0) > left) {
      setLinkError(`Можно добавить ещё не больше ${left}`)
      return
    }
    setLinkError('')
    add.mutate()
  }

  return (
    <section className={styles.card}>
      <div className={styles.cardHead}>
        <h2 className={styles.cardTitle}>Подтверждение опыта</h2>
        <span className={styles.status} data-tone={status.tone}>
          <ShieldCheck size={14} strokeWidth={2} aria-hidden="true" />
          {status.label}
        </span>
      </div>

      {profile.verification_status === 'rejected' ? (
        <p className={styles.muted}>
          Комментарий куратора пришёл в уведомлении. Добавьте нужные документы — анкета снова уйдёт
          на проверку.
        </p>
      ) : null}

      {assets.length > 0 ? (
        <ul className={styles.assets}>
          {assets.map((asset) => {
            const Icon = asset.type === 'file' ? FileText : Link2
            return (
              <li key={asset.id} className={styles.asset}>
                <Icon size={16} strokeWidth={1.75} aria-hidden="true" />
                <a href={asset.url} target="_blank" rel="noreferrer" className={styles.assetName}>
                  {asset.name}
                </a>
                <button
                  type="button"
                  className={styles.assetRemove}
                  aria-label={`Удалить ${asset.name}`}
                  disabled={remove.isPending}
                  onClick={() => remove.mutate(asset.id)}
                >
                  <X size={14} />
                </button>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className={styles.muted}>
          Документов пока нет. Без них куратор не сможет подтвердить опыт.
        </p>
      )}

      {adding ? (
        <div className={styles.addAssets}>
          <FileUpload
            label="Документы"
            hint="Диплом, сертификаты или справка с работы. PDF, JPG или PNG до 10 МБ. Видит только куратор."
            accept=".pdf,.jpg,.jpeg,.png"
            files={files}
            onChange={setFiles}
          />
          <Input
            label="Ссылка"
            placeholder="https://github.com/name"
            value={link}
            error={linkError}
            onChange={(e) => {
              setLink(e.target.value)
              setLinkError('')
            }}
          />
          {profile.verification_status === 'verified' ? (
            <p className={styles.warning}>
              После добавления анкета снова уйдёт на проверку и скроется из каталога, пока куратор
              её не подтвердит.
            </p>
          ) : null}
          <div className={styles.row}>
            <Button variant="secondary" size="md" onClick={() => setAdding(false)}>
              Отмена
            </Button>
            <Button size="md" disabled={add.isPending} onClick={submit}>
              {add.isPending ? 'Отправляем…' : 'Отправить на проверку'}
            </Button>
          </div>
        </div>
      ) : left > 0 ? (
        <button type="button" className={styles.addButton} onClick={() => setAdding(true)}>
          + Добавить документ или ссылку
        </button>
      ) : (
        <p className={styles.muted}>Добавлено максимум материалов — {MAX_ASSETS}.</p>
      )}

      {add.isError || remove.isError ? (
        <p className={styles.error} role="alert">
          {errorMessage(add.error ?? remove.error)}
        </p>
      ) : null}
    </section>
  )
}
