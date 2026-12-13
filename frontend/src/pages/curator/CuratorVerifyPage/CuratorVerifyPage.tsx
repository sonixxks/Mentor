import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { clsx } from 'clsx'
import { Check } from 'lucide-react'
import { useState } from 'react'
import { getCuratorProfiles, requestDocuments, setVerification } from '../../../api/curator'
import type { CuratorProfile } from '../../../api/curator'
import { Avatar } from '../../../components/ui/Avatar'
import { Button } from '../../../components/ui/Button'
import { VerifyDetail } from './VerifyDetail'
import type { VerifyAction } from './VerifyDetail'
import { assetsLabel, fullName, shortName } from './verify'
import styles from './CuratorVerifyPage.module.css'

type Variables = { profile: CuratorProfile; action: VerifyAction; comment: string }

const DONE_TEXT: Record<VerifyAction, string> = {
  verify: 'опыт подтверждён, анкета появится в каталоге',
  request: 'запрос документа отправлен, наставник получит уведомление',
  reject: 'проверка отклонена, наставник получит комментарий',
}

function runAction({ profile, action, comment }: Variables): Promise<unknown> {
  if (action === 'verify') return setVerification(profile.id, 'verified')
  if (action === 'reject') return setVerification(profile.id, 'rejected', comment)
  return requestDocuments(profile.id, comment)
}

export function CuratorVerifyPage() {
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [handled, setHandled] = useState<Set<string>>(new Set())
  const [notice, setNotice] = useState<string | null>(null)
  const queryClient = useQueryClient()

  const profiles = useQuery({
    queryKey: ['curator-profiles', 'pending'],
    queryFn: () => getCuratorProfiles({ verification_status: 'pending' }),
  })

  const decide = useMutation({
    mutationFn: runAction,
    onSuccess: (_data, { profile, action }) => {
      setHandled((prev) => new Set(prev).add(profile.id))
      setNotice(`${shortName(profile)}: ${DONE_TEXT[action]}`)
      setSelectedId(null)
      queryClient.invalidateQueries({ queryKey: ['curator-profiles'] })
    },
  })

  const queue = (profiles.data?.items ?? []).filter((item) => !handled.has(item.id))
  const selected = queue.find((item) => item.id === selectedId) ?? queue[0]

  return (
    <div className={styles.page}>
      {notice ? (
        <p className={styles.notice} role="status">
          <Check size={18} strokeWidth={2.25} aria-hidden="true" />
          {notice}
        </p>
      ) : null}

      {profiles.isPending ? <p className={styles.state}>Загружаем очередь…</p> : null}

      {profiles.isError ? (
        <div className={styles.state}>
          <p>Не удалось загрузить очередь.</p>
          <Button variant="secondary" onClick={() => profiles.refetch()}>
            Попробовать ещё раз
          </Button>
        </div>
      ) : null}

      {profiles.isSuccess && queue.length === 0 ? (
        <div className={styles.state}>
          <p className={styles.stateTitle}>Очередь пуста</p>
          <p>Новые наставники появятся здесь, когда заполнят анкету и приложат документы.</p>
        </div>
      ) : null}

      {selected ? (
        <div className={styles.layout}>
          <div className={styles.list}>
            <h2 className={styles.listTitle}>Ждут проверки · {queue.length}</h2>
            {queue.map((profile) => (
              <button
                key={profile.id}
                type="button"
                className={clsx(styles.item, profile.id === selected.id ? styles.itemActive : '')}
                aria-pressed={profile.id === selected.id}
                onClick={() => {
                  decide.reset()
                  setSelectedId(profile.id)
                }}
              >
                <Avatar name={shortName(profile)} size="m" src={profile.avatar_url} />
                <span className={styles.itemInfo}>
                  <span className={styles.itemName}>{fullName(profile)}</span>
                  <span className={styles.secondary}>
                    {profile.job_title || 'Должность не указана'}
                  </span>
                  <span className={styles.muted}>{assetsLabel(profile)}</span>
                </span>
              </button>
            ))}
          </div>

          <VerifyDetail
            key={selected.id}
            profile={selected}
            pending={decide.isPending ? decide.variables.action : null}
            error={decide.isError ? decide.error : null}
            onAction={(action, comment) => {
              setNotice(null)
              decide.mutate({ profile: selected, action, comment })
            }}
          />
        </div>
      ) : null}
    </div>
  )
}
