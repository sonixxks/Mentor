import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { updateMyProfile } from '../../../api/profiles'
import type { ProfileResponse } from '../../../api/profiles'
import { Button } from '../../../components/ui/Button'
import { Modal } from '../../../components/ui/Modal'
import { errorMessage } from '../../../lib/errorMessage'
import { AboutStep } from '../../onboarding/student/AboutStep'
import { GoalsStep } from '../../onboarding/student/GoalsStep'
import { SkillsStep } from '../../onboarding/student/SkillsStep'
import { TimeStep } from '../../onboarding/student/TimeStep'
import { fromProfile, toProfile, validateStudent } from '../../onboarding/student/studentProfile'
import type { StudentAnswers } from '../../onboarding/types'
import styles from './StudentProfilePage.module.css'

const TITLES: Record<number, string> = {
  1: 'О себе',
  2: 'Навыки и интересы',
  3: 'Цели',
  4: 'Время и стиль',
}

type EditStepModalProps = {
  step: number
  profile: ProfileResponse
  onClose: () => void
}

export function EditStepModal({ step, profile, onClose }: EditStepModalProps) {
  const queryClient = useQueryClient()
  const [draft, setDraft] = useState<StudentAnswers>(() => fromProfile(profile))
  const [error, setError] = useState('')

  const save = useMutation({
    mutationFn: () => updateMyProfile(toProfile(draft)),
    onSuccess: (updated) => {
      queryClient.setQueryData(['profile', 'me'], updated)
      queryClient.invalidateQueries({ queryKey: ['recommendations'] })
      queryClient.invalidateQueries({ queryKey: ['mentors'] })
      onClose()
    },
  })

  function update(patch: Partial<StudentAnswers>) {
    setDraft((current) => ({ ...current, ...patch }))
    setError('')
  }

  function submit() {
    const problem = validateStudent(step, draft)
    if (problem) {
      setError(problem)
      return
    }
    save.mutate()
  }

  return (
    <Modal title={TITLES[step]} onClose={onClose} wide={step === 4 || step === 3}>
      <div className={styles.stepBody}>
        {step === 1 ? <AboutStep value={draft} update={update} /> : null}
        {step === 2 ? <SkillsStep value={draft} update={update} /> : null}
        {step === 3 ? <GoalsStep value={draft} update={update} /> : null}
        {step === 4 ? <TimeStep value={draft} update={update} /> : null}
      </div>

      {error || save.isError ? (
        <p className={styles.error} role="alert">
          {error || errorMessage(save.error)}
        </p>
      ) : null}

      <div className={styles.modalActions}>
        <Button variant="secondary" onClick={onClose}>
          Отмена
        </Button>
        <Button disabled={save.isPending} onClick={submit}>
          {save.isPending ? 'Сохраняем…' : 'Сохранить'}
        </Button>
      </div>
    </Modal>
  )
}
