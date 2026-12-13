import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Minus, Plus, X } from 'lucide-react'
import { useState } from 'react'
import { updateMyProfile } from '../../../api/profiles'
import type { ProfileResponse } from '../../../api/profiles'
import { EmailModal } from '../../../components/EmailModal'
import { PasswordModal } from '../../../components/PasswordModal'
import { AvatarUpload } from '../../../components/AvatarUpload'
import { Button } from '../../../components/ui/Button'
import { HourGrid } from '../../../components/ui/HourGrid'
import { Input } from '../../../components/ui/Input'
import { Segmented } from '../../../components/ui/Segmented'
import { Select } from '../../../components/ui/Select'
import { Slider } from '../../../components/ui/Slider'
import { Switch } from '../../../components/ui/Switch'
import { Tag } from '../../../components/ui/Tag'
import { Textarea } from '../../../components/ui/Textarea'
import { useMe } from '../../../hooks/useMe'
import { useMyProfile } from '../../../hooks/useMyProfile'
import { useSkills } from '../../../hooks/useSkills'
import { formatDate } from '../../../lib/dates'
import { errorMessage } from '../../../lib/errorMessage'
import { EXPERIENCE_LABEL } from '../../../lib/labels'
import { plural } from '../../../lib/plural'
import { COMMUNICATION_STYLES } from '../../onboarding/styles'
import { ProfileTabs } from '../ProfileTabs'
import {
  BIO_MAX,
  EXPERIENCE_OPTIONS,
  HELP_TOPICS,
  STUDENT_LEVELS,
  toForm,
  toPayload,
  validate,
} from './form'
import type { EmailNotify, MentorSkill, ProfileForm } from './form'
import { VerificationCard } from './VerificationCard'
import styles from './MyProfilePage.module.css'

const SKILL_LEVELS = [
  { value: '2', label: 'Уверенно' },
  { value: '3', label: 'Эксперт' },
]

const PRICE_MODES = [
  { value: 'free', label: 'Бесплатно' },
  { value: 'paid', label: 'Платно' },
]

const EMAIL_ROWS: { key: keyof EmailNotify; label: string }[] = [
  { key: 'requests', label: 'Новые заявки' },
  { key: 'tasks', label: 'Задачи на проверке' },
  { key: 'messages', label: 'Сообщения в чате' },
]

function toggle(list: string[], value: string) {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value]
}

function visibilityText(profile: ProfileResponse, published: boolean) {
  if (profile.verification_status !== 'verified') {
    return published
      ? 'Анкета появится в каталоге и подборе, как только куратор подтвердит опыт.'
      : 'Анкета скрыта. Включите видимость — после проверки опыта она появится в каталоге.'
  }
  return published
    ? 'Анкета видна в каталоге и участвует в подборе. Выключите — анкета скроется из поиска, а текущие пары продолжат работу.'
    : 'Анкета скрыта из каталога и подбора. Текущие пары продолжают работу.'
}

function ProfileEditor({ profile }: { profile: ProfileResponse }) {
  const queryClient = useQueryClient()
  const me = useMe()
  const skillsQuery = useSkills()
  const [form, setForm] = useState<ProfileForm>(() => toForm(profile))
  const [formError, setFormError] = useState('')
  const [passwordOpen, setPasswordOpen] = useState(false)
  const [emailOpen, setEmailOpen] = useState(false)

  const save = useMutation({
    mutationFn: () => updateMyProfile(toPayload(form, profile)),
    onSuccess: (updated) => {
      queryClient.setQueryData(['profile', 'me'], updated)
      setForm(toForm(updated))
    },
  })

  const dirty = JSON.stringify(form) !== JSON.stringify(toForm(profile))
  const name = [profile.first_name, profile.last_name].filter(Boolean).join(' ')
  const experience = form.experience ? EXPERIENCE_LABEL[form.experience] : ''
  const available = (skillsQuery.data ?? []).filter(
    (skill) => !form.skills.some((item) => item.name === skill),
  )
  const changedAt = me.data?.password_changed_at

  function update(patch: Partial<ProfileForm>) {
    setForm((current) => ({ ...current, ...patch }))
    setFormError('')
    save.reset()
  }

  function setSkillLevel(skillName: string, level: MentorSkill['level']) {
    update({
      skills: form.skills.map((skill) => (skill.name === skillName ? { ...skill, level } : skill)),
    })
  }

  function submit() {
    const problem = validate(form)
    if (problem) {
      setFormError(problem)
      return
    }
    save.mutate()
  }

  return (
    <div className={styles.page}>
      <div className={styles.toolbar}>
        <ProfileTabs />
        <div className={styles.saveBox}>
          <span className={styles.saveState} role="status">
            {save.isSuccess && !dirty
              ? 'Изменения сохранены'
              : dirty
                ? 'Есть несохранённые изменения'
                : ''}
          </span>
          <Button disabled={!dirty || save.isPending} onClick={submit}>
            {save.isPending ? 'Сохраняем…' : 'Сохранить'}
          </Button>
        </div>
      </div>

      {formError || save.isError ? (
        <p className={styles.error} role="alert">
          {formError || errorMessage(save.error)}
        </p>
      ) : null}

      <div className={styles.layout}>
        <div className={styles.column}>
          <section className={styles.headCard}>
            <AvatarUpload name={name} src={profile.avatar_url} />
            <div className={styles.headInfo}>
              <span className={styles.name}>{name}</span>
              <span className={styles.secondary}>
                {[form.jobTitle.trim(), experience].filter(Boolean).join(' · ')}
              </span>
            </div>
          </section>

          <section className={styles.card}>
            <h2 className={styles.cardTitle}>Опыт</h2>
            <div className={styles.grid2}>
              <Input
                label="Должность"
                value={form.jobTitle}
                onChange={(e) => update({ jobTitle: e.target.value })}
              />
              <Input
                label="Компания (необязательно)"
                value={form.company}
                onChange={(e) => update({ company: e.target.value })}
              />
            </div>
            <Select
              label="Опыт работы"
              placeholder="Выберите"
              options={EXPERIENCE_OPTIONS}
              value={form.experience}
              onChange={(e) => update({ experience: e.target.value })}
            />
            <Textarea
              label="О себе"
              rows={4}
              maxLength={BIO_MAX}
              value={form.bio}
              onChange={(e) => update({ bio: e.target.value })}
            />
          </section>

          <section className={styles.card}>
            <div className={styles.cardHead}>
              <h2 className={styles.cardTitle}>Навыки, которыми делюсь</h2>
              <span className={styles.muted}>по ним считается совместимость</span>
            </div>
            <div className={styles.skills}>
              {form.skills.map((skill) => (
                <div key={skill.name} className={styles.skillRow}>
                  <span className={styles.skillName}>{skill.name}</span>
                  <Segmented
                    options={SKILL_LEVELS}
                    value={String(skill.level)}
                    onChange={(level) =>
                      setSkillLevel(skill.name, Number(level) as MentorSkill['level'])
                    }
                  />
                  <button
                    type="button"
                    className={styles.iconButton}
                    aria-label={`Удалить ${skill.name}`}
                    onClick={() =>
                      update({ skills: form.skills.filter((item) => item.name !== skill.name) })
                    }
                  >
                    <X size={18} />
                  </button>
                </div>
              ))}
            </div>
            {available.length > 0 ? (
              <Select
                label="Добавить навык"
                placeholder="Выберите навык"
                options={available.map((skill) => ({ value: skill, label: skill }))}
                value=""
                onChange={(e) =>
                  e.target.value &&
                  update({ skills: [...form.skills, { name: e.target.value, level: 2 }] })
                }
              />
            ) : null}

            <div className={styles.group}>
              <span className={styles.label}>С чем помогаю</span>
              <div className={styles.tags}>
                {HELP_TOPICS.map((topic) => (
                  <Tag
                    key={topic.value}
                    selected={form.helpTopics.includes(topic.value)}
                    onClick={() => update({ helpTopics: toggle(form.helpTopics, topic.value) })}
                  >
                    {topic.title}
                  </Tag>
                ))}
              </div>
            </div>

            <div className={styles.group}>
              <span className={styles.label}>Кого беру</span>
              <div className={styles.tags}>
                {STUDENT_LEVELS.map((level) => (
                  <Tag
                    key={level.value}
                    selected={form.studentLevels.includes(level.value)}
                    onClick={() =>
                      update({ studentLevels: toggle(form.studentLevels, level.value) })
                    }
                  >
                    {level.title}
                  </Tag>
                ))}
              </div>
            </div>
          </section>

          <section className={styles.card}>
            <h2 className={styles.cardTitle}>Удобное время для встреч</h2>
            <HourGrid
              label="Отметьте часы"
              value={form.schedule}
              onChange={(schedule) => update({ schedule })}
            />
            <p className={styles.muted}>Время по Екатеринбургу (UTC+5)</p>
          </section>

          <VerificationCard profile={profile} />

          <section className={styles.card}>
            <h2 className={styles.cardTitle}>Безопасность</h2>
            <div className={styles.between}>
              <span className={styles.secondary}>Почта: {me.data?.email ?? '…'}</span>
              <Button variant="secondary" size="md" onClick={() => setEmailOpen(true)}>
                Сменить почту
              </Button>
            </div>
            <div className={styles.between}>
              <span className={styles.secondary}>
                {changedAt
                  ? `Пароль изменён ${formatDate(changedAt)}`
                  : 'Пароль для входа по почте'}
              </span>
              <Button variant="secondary" size="md" onClick={() => setPasswordOpen(true)}>
                Сменить пароль
              </Button>
            </div>
          </section>
        </div>

        <aside className={styles.column}>
          <section className={styles.visibility}>
            <div className={styles.between}>
              <h2 className={styles.visibilityTitle}>Видимость в каталоге</h2>
              <Switch
                inverse
                label="Показывать анкету в каталоге"
                checked={form.published}
                onChange={(published) => update({ published })}
              />
            </div>
            <p className={styles.visibilityText}>{visibilityText(profile, form.published)}</p>
          </section>

          <section className={styles.card}>
            <h2 className={styles.cardTitle}>Нагрузка и стоимость</h2>

            <div className={styles.between}>
              <span className={styles.secondary}>Максимум учеников</span>
              <div className={styles.stepper}>
                <button
                  type="button"
                  className={styles.stepButton}
                  aria-label="Меньше"
                  disabled={form.maxStudents <= 1}
                  onClick={() => update({ maxStudents: form.maxStudents - 1 })}
                >
                  <Minus size={16} />
                </button>
                <span className={styles.stepValue}>{form.maxStudents}</span>
                <button
                  type="button"
                  className={styles.stepButton}
                  aria-label="Больше"
                  disabled={form.maxStudents >= 10}
                  onClick={() => update({ maxStudents: form.maxStudents + 1 })}
                >
                  <Plus size={16} />
                </button>
              </div>
            </div>
            {profile.free_slots !== undefined ? (
              <span className={styles.muted}>
                Сейчас свободно {plural(profile.free_slots, ['место', 'места', 'мест'])}
              </span>
            ) : null}

            <Slider
              label="Время в неделю"
              min={1}
              max={10}
              value={form.hoursPerWeek}
              onChange={(hoursPerWeek) => update({ hoursPerWeek })}
              format={(n) => (n === 10 ? '10+ часов' : plural(n, ['час', 'часа', 'часов']))}
            />

            <div className={styles.group}>
              <span className={styles.label}>Стоимость занятия</span>
              <Segmented
                options={PRICE_MODES}
                value={form.paid ? 'paid' : 'free'}
                onChange={(mode) => update({ paid: mode === 'paid' })}
              />
              {form.paid ? (
                <Input
                  type="number"
                  min={1}
                  inputMode="numeric"
                  placeholder="Например, 1000"
                  aria-label="Цена за занятие, ₽"
                  value={form.price}
                  onChange={(e) => update({ price: e.target.value })}
                />
              ) : null}
            </div>

            <Select
              label="Стиль наставничества"
              placeholder="Выберите"
              options={COMMUNICATION_STYLES.map((item) => ({
                value: item.value,
                label: item.title,
              }))}
              value={form.style}
              onChange={(e) => update({ style: e.target.value })}
            />
          </section>

          <section className={styles.card}>
            <h2 className={styles.cardTitle}>Письма на почту</h2>
            <span className={styles.muted}>На сайте уведомления приходят всегда</span>
            {EMAIL_ROWS.map((row) => (
              <div key={row.key} className={styles.between}>
                <span className={styles.secondary}>{row.label}</span>
                <Switch
                  label={`Письма: ${row.label}`}
                  checked={form.email[row.key]}
                  onChange={(value) => update({ email: { ...form.email, [row.key]: value } })}
                />
              </div>
            ))}
          </section>
        </aside>
      </div>

      {passwordOpen ? <PasswordModal onClose={() => setPasswordOpen(false)} /> : null}
      {emailOpen ? (
        <EmailModal currentEmail={me.data?.email} onClose={() => setEmailOpen(false)} />
      ) : null}
    </div>
  )
}

export function MyProfilePage() {
  const profile = useMyProfile()

  if (profile.isPending) return <p className={styles.state}>Загружаем профиль…</p>

  if (profile.isError) {
    return (
      <div className={styles.state}>
        <p>Не удалось загрузить профиль.</p>
        <Button variant="secondary" onClick={() => profile.refetch()}>
          Попробовать ещё раз
        </Button>
      </div>
    )
  }

  return <ProfileEditor profile={profile.data} />
}
