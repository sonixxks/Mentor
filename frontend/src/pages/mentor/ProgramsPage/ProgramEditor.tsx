import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Minus, Plus } from 'lucide-react'
import { useState } from 'react'
import type { ServicePackage } from '../../../api/mentors'
import { createPackage, deletePackage, updatePackage } from '../../../api/packages'
import { Button } from '../../../components/ui/Button'
import { Input } from '../../../components/ui/Input'
import { Modal } from '../../../components/ui/Modal'
import { Tag } from '../../../components/ui/Tag'
import { Textarea } from '../../../components/ui/Textarea'
import { errorMessage } from '../../../lib/errorMessage'
import { SESSIONS_MAX, emptyProgram, toInput, toProgramForm, validateProgram } from './programs'
import type { ProgramForm } from './programs'
import styles from './ProgramsPage.module.css'

type ProgramEditorProps = {
  item?: ServicePackage
  mySkills: string[]
  onCreated: (id: string) => void
  onDeleted: () => void
}

export function ProgramEditor({ item, mySkills, onCreated, onDeleted }: ProgramEditorProps) {
  const queryClient = useQueryClient()
  const [form, setForm] = useState<ProgramForm>(() => (item ? toProgramForm(item) : emptyProgram()))
  const [formError, setFormError] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)

  const published = item?.status === 'published'
  const dirty = JSON.stringify(form) !== JSON.stringify(item ? toProgramForm(item) : emptyProgram())
  const total = (Number(form.price) || 0) * form.sessions
  const skillOptions = Array.from(new Set([...mySkills, ...form.skills]))

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['my-packages'] })

  const save = useMutation({
    mutationFn: () => (item ? updatePackage(item.id, toInput(form)) : createPackage(toInput(form))),
    onSuccess: (saved) => {
      refresh()
      if (!item) onCreated(saved.id)
    },
  })

  const publish = useMutation({
    mutationFn: (status: 'published' | 'draft') =>
      updatePackage(item!.id, { ...toInput(form), status }),
    onSuccess: refresh,
  })

  const remove = useMutation({
    mutationFn: () => deletePackage(item!.id),
    onSuccess: () => {
      refresh()
      onDeleted()
    },
  })

  function update(patch: Partial<ProgramForm>) {
    setForm((current) => ({ ...current, ...patch }))
    setFormError('')
    save.reset()
    publish.reset()
  }

  function check() {
    const problem = validateProgram(form)
    setFormError(problem)
    return !problem
  }

  function toggleSkill(skill: string) {
    update({
      skills: form.skills.includes(skill)
        ? form.skills.filter((item) => item !== skill)
        : [...form.skills, skill],
    })
  }

  const busy = save.isPending || publish.isPending || remove.isPending
  const error =
    formError || (save.isError || publish.isError ? errorMessage(save.error ?? publish.error) : '')

  return (
    <section className={styles.editor}>
      <div className={styles.editorHead}>
        <h2 className={styles.editorTitle}>
          {item ? 'Редактирование программы' : 'Новая программа'}
        </h2>
        <div className={styles.editorActions}>
          {item ? (
            <Button
              variant="secondary"
              size="md"
              disabled={busy}
              onClick={() => check() && publish.mutate(published ? 'draft' : 'published')}
            >
              {published ? 'Снять с публикации' : 'Опубликовать'}
            </Button>
          ) : null}
          <Button
            size="md"
            disabled={busy || (Boolean(item) && !dirty)}
            onClick={() => check() && save.mutate()}
          >
            {save.isPending ? 'Сохраняем…' : item ? 'Сохранить' : 'Создать черновик'}
          </Button>
        </div>
      </div>

      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}

      {save.isSuccess && !dirty ? (
        <p className={styles.saved} role="status">
          Изменения сохранены
        </p>
      ) : null}

      <div className={styles.fields}>
        <Input
          label="Название"
          maxLength={120}
          placeholder="Например, Первый проект в машинном обучении"
          value={form.title}
          onChange={(e) => update({ title: e.target.value })}
        />
        <Textarea
          label="Что пройдёте"
          rows={5}
          maxLength={1000}
          placeholder={'Недели 1–2 — датасет и разметка\nНедели 3–6 — первая модель'}
          value={form.description}
          onChange={(e) => update({ description: e.target.value })}
        />
        <Textarea
          label="Целевой результат"
          rows={2}
          maxLength={300}
          placeholder="Например, проект на GitHub с описанием для резюме"
          value={form.result}
          onChange={(e) => update({ result: e.target.value })}
        />

        <div className={styles.grid2}>
          <div className={styles.group}>
            <span className={styles.label}>Количество занятий</span>
            <div className={styles.stepper}>
              <button
                type="button"
                className={styles.stepButton}
                aria-label="Меньше занятий"
                disabled={form.sessions <= 1}
                onClick={() => update({ sessions: form.sessions - 1 })}
              >
                <Minus size={16} />
              </button>
              <span className={styles.stepValue}>{form.sessions}</span>
              <button
                type="button"
                className={styles.stepButton}
                aria-label="Больше занятий"
                disabled={form.sessions >= SESSIONS_MAX}
                onClick={() => update({ sessions: form.sessions + 1 })}
              >
                <Plus size={16} />
              </button>
            </div>
          </div>

          <div className={styles.group}>
            <Input
              label="Цена за 1 занятие, ₽"
              type="number"
              min={0}
              inputMode="numeric"
              value={form.price}
              onChange={(e) => update({ price: e.target.value })}
            />
            <span className={styles.muted}>
              0 — бесплатно{total > 0 ? ` · за программу ${total.toLocaleString('ru-RU')} ₽` : ''}
            </span>
          </div>
        </div>

        {skillOptions.length > 0 ? (
          <div className={styles.group}>
            <span className={styles.label}>Навыки программы</span>
            <div className={styles.tags}>
              {skillOptions.map((skill) => (
                <Tag
                  key={skill}
                  selected={form.skills.includes(skill)}
                  onClick={() => toggleSkill(skill)}
                >
                  {skill}
                </Tag>
              ))}
            </div>
            <span className={styles.muted}>Выбираются из навыков вашего профиля</span>
          </div>
        ) : null}
      </div>

      {item ? (
        <div className={styles.editorFooter}>
          <span className={styles.muted}>
            {item.pairs_count
              ? 'Удаление не затронет текущие пары по этой программе.'
              : 'Программа исчезнет из профиля и заявок.'}
          </span>
          <Button variant="danger" size="md" disabled={busy} onClick={() => setConfirmDelete(true)}>
            Удалить программу
          </Button>
        </div>
      ) : null}

      {confirmDelete && item ? (
        <Modal title="Удалить программу?" onClose={() => setConfirmDelete(false)}>
          <p className={styles.confirmText}>
            «{item.title}» пропадёт из вашего профиля, ученики больше не смогут её выбрать. Текущие
            пары продолжат работу.
          </p>
          {remove.isError ? (
            <p className={styles.error} role="alert">
              {errorMessage(remove.error)}
            </p>
          ) : null}
          <div className={styles.confirmActions}>
            <Button variant="secondary" onClick={() => setConfirmDelete(false)}>
              Отмена
            </Button>
            <Button variant="danger" disabled={remove.isPending} onClick={() => remove.mutate()}>
              {remove.isPending ? 'Удаляем…' : 'Удалить'}
            </Button>
          </div>
        </Modal>
      ) : null}
    </section>
  )
}
