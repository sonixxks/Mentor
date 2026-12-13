import { ExternalLink, FileText, Link2 } from 'lucide-react'
import { useState } from 'react'
import type { CuratorProfile } from '../../../api/curator'
import { Avatar } from '../../../components/ui/Avatar'
import { Badge } from '../../../components/ui/Badge'
import { Button } from '../../../components/ui/Button'
import { Tag } from '../../../components/ui/Tag'
import { Textarea } from '../../../components/ui/Textarea'
import { errorMessage } from '../../../lib/errorMessage'
import { EXPERIENCE_LABEL, HELP_TOPIC_LABEL, formatPrice } from '../../../lib/labels'
import { fullName, shortName } from './verify'
import styles from './CuratorVerifyPage.module.css'

export type VerifyAction = 'verify' | 'request' | 'reject'

type VerifyDetailProps = {
  profile: CuratorProfile
  pending: VerifyAction | null
  error: unknown
  onAction: (action: VerifyAction, comment: string) => void
}

export function VerifyDetail({ profile, pending, error, onAction }: VerifyDetailProps) {
  const [comment, setComment] = useState('')
  const [commentError, setCommentError] = useState('')
  const [checked, setChecked] = useState<Set<string>>(new Set())
  const [showAll, setShowAll] = useState(false)

  const assets = profile.verification_assets ?? []
  const skills = profile.current_skills ?? []
  const topics = profile.help_topics ?? []
  const experience = profile.experience ? EXPERIENCE_LABEL[profile.experience] : null
  const busy = pending !== null

  const facts = [
    { label: 'Должность', value: [profile.job_title, profile.company].filter(Boolean).join(', ') },
    { label: 'Опыт', value: experience },
    { label: 'Цена за занятие', value: formatPrice(profile.hourly_rate, '') },
  ]

  function toggle(id: string) {
    const next = new Set(checked)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setChecked(next)
  }

  function withComment(action: VerifyAction) {
    if (!comment.trim()) {
      setCommentError('Напишите комментарий — наставник увидит его в уведомлении')
      return
    }
    onAction(action, comment.trim())
  }

  return (
    <section className={styles.detail}>
      <div className={styles.detailHead}>
        <Avatar name={shortName(profile)} size="l" src={profile.avatar_url} />
        <div className={styles.detailInfo}>
          <h2 className={styles.detailName}>{fullName(profile)}</h2>
          <span className={styles.secondary}>
            {[profile.job_title, experience ? `опыт ${experience}` : null]
              .filter(Boolean)
              .join(' · ')}
          </span>
        </div>
        <Badge variant="pending">На проверке</Badge>
      </div>

      <div className={styles.block}>
        <div className={styles.blockHead}>
          <h3 className={styles.blockTitle}>Заявлено в анкете</h3>
          <button type="button" className={styles.link} onClick={() => setShowAll(!showAll)}>
            {showAll ? 'Свернуть анкету' : 'Вся анкета'}
          </button>
        </div>

        <div className={styles.facts}>
          {facts.map((fact) => (
            <div key={fact.label} className={styles.fact}>
              <span className={styles.factLabel}>{fact.label}</span>
              <strong>{fact.value || '—'}</strong>
            </div>
          ))}
        </div>

        {skills.length > 0 ? (
          <div className={styles.group}>
            <span className={styles.factLabel}>Навыки</span>
            <div className={styles.tags}>
              {skills.map((item) => (
                <Tag key={item.skill}>{item.skill}</Tag>
              ))}
            </div>
          </div>
        ) : null}

        {showAll ? (
          <div className={styles.more}>
            {topics.length > 0 ? (
              <div className={styles.group}>
                <span className={styles.factLabel}>С чем помогает</span>
                <div className={styles.tags}>
                  {topics.map((topic) => (
                    <Tag key={topic}>{HELP_TOPIC_LABEL[topic] ?? topic}</Tag>
                  ))}
                </div>
              </div>
            ) : null}
            <div className={styles.group}>
              <span className={styles.factLabel}>О себе</span>
              <p className={styles.bio}>{profile.bio || 'Не заполнено'}</p>
            </div>
            <div className={styles.group}>
              <span className={styles.factLabel}>Максимум учеников</span>
              <span>{profile.max_students ?? '—'}</span>
            </div>
            <div className={styles.group}>
              <span className={styles.factLabel}>Почта</span>
              <span>{profile.email}</span>
            </div>
          </div>
        ) : null}
      </div>

      <div className={styles.block}>
        <h3 className={styles.blockTitle}>Документы · {assets.length}</h3>
        {assets.length === 0 ? (
          <p className={styles.secondary}>Наставник не приложил документы и ссылки.</p>
        ) : (
          <ul className={styles.assets}>
            {assets.map((asset) => {
              const Icon = asset.type === 'file' ? FileText : Link2
              return (
                <li key={asset.id} className={styles.asset}>
                  <Icon
                    size={20}
                    strokeWidth={1.75}
                    className={styles.assetIcon}
                    aria-hidden="true"
                  />
                  <span className={styles.assetInfo}>
                    <span className={styles.assetName}>{asset.name}</span>
                    <span className={styles.muted}>
                      {asset.type === 'file' ? 'Файл' : 'Ссылка'}
                    </span>
                  </span>
                  <a className={styles.open} href={asset.url} target="_blank" rel="noreferrer">
                    Открыть
                    <ExternalLink size={14} strokeWidth={2} aria-hidden="true" />
                  </a>
                  <label className={styles.check}>
                    <input
                      type="checkbox"
                      checked={checked.has(asset.id)}
                      onChange={() => toggle(asset.id)}
                    />
                    Проверен
                  </label>
                </li>
              )
            })}
          </ul>
        )}
        <p className={styles.muted}>
          Отметка «Проверен» — памятка для вас, она нигде не сохраняется.
        </p>
      </div>

      {error ? (
        <p className={styles.error} role="alert">
          {errorMessage(error)}
        </p>
      ) : null}

      <div className={styles.decisions}>
        <div className={styles.decision}>
          <h3 className={styles.blockTitle}>Подтвердить опыт</h3>
          <p className={styles.secondary}>
            Анкета появится в каталоге и подборе, у наставника — значок «Опыт подтверждён».
          </p>
          <Button disabled={busy} onClick={() => onAction('verify', '')}>
            {pending === 'verify' ? 'Подтверждаем…' : 'Подтвердить'}
          </Button>
        </div>

        <div className={styles.decision}>
          <h3 className={styles.blockTitle}>Отклонить или запросить ещё</h3>
          <Textarea
            label="Комментарий для наставника"
            rows={3}
            maxLength={500}
            placeholder="Например: приложите, пожалуйста, справку с текущего места работы"
            value={comment}
            error={commentError}
            onChange={(e) => {
              setComment(e.target.value)
              setCommentError('')
            }}
          />
          <div className={styles.decisionActions}>
            <Button variant="secondary" disabled={busy} onClick={() => withComment('request')}>
              {pending === 'request' ? 'Отправляем…' : 'Запросить документ'}
            </Button>
            <Button variant="danger" disabled={busy} onClick={() => withComment('reject')}>
              {pending === 'reject' ? 'Отклоняем…' : 'Отклонить'}
            </Button>
          </div>
        </div>
      </div>
    </section>
  )
}
