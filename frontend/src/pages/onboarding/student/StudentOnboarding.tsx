import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { updateMyProfile } from '../../../api/profiles'
import { homeByRole } from '../../../lib/auth'
import { getSubmitErrorMessage } from '../errorMessage'
import { OnboardingShell } from '../OnboardingShell'
import { STEPS } from '../steps'
import { initialStudent } from '../types'
import { useDraft } from '../useDraft'
import { AboutStep } from './AboutStep'
import { GoalsStep } from './GoalsStep'
import { SkillsStep } from './SkillsStep'
import { TimeStep } from './TimeStep'
import { toProfile, validateStudent } from './studentProfile'
import styles from '../Onboarding.module.css'
import { useSession } from '../../../hooks/useSession'

export function StudentOnboarding({ step }: { step: number }) {
  const navigate = useNavigate()
  const { logout } = useSession()
  const draft = useDraft('onboarding-student', initialStudent)
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const steps = STEPS.student
  const isLast = step === steps.length

  function back() {
    setError('')
    navigate(`/onboarding/student/${step - 1}`)
  }

  async function next() {
    if (isSubmitting) return

    const message = validateStudent(step, draft.value)
    setError(message)
    if (message) return

    if (!isLast) {
      navigate(`/onboarding/student/${step + 1}`)
      return
    }

    setIsSubmitting(true)
    try {
      await updateMyProfile(toProfile(draft.value))
      draft.clear()
      navigate(homeByRole.student)
    } catch (submitError) {
      setError(getSubmitErrorMessage(submitError))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <OnboardingShell
      role="student"
      steps={steps}
      current={step}
      onBack={step > 1 ? back : undefined}
      onNext={next}
      nextLabel={isSubmitting ? 'Отправляем...' : isLast ? 'Подобрать наставников' : 'Далее'}
      onExit={logout}
    >
      {step === 1 ? <AboutStep value={draft.value} update={draft.update} /> : null}
      {step === 2 ? <SkillsStep value={draft.value} update={draft.update} /> : null}
      {step === 3 ? <GoalsStep value={draft.value} update={draft.update} /> : null}
      {step === 4 ? <TimeStep value={draft.value} update={draft.update} /> : null}

      {error ? <p className={styles.error}>{error}</p> : null}
    </OnboardingShell>
  )
}
