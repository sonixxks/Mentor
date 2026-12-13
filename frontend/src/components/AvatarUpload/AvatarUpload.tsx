import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Camera, LoaderCircle } from 'lucide-react'
import { useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import { uploadAvatar } from '../../api/profiles'
import type { ProfileResponse } from '../../api/profiles'
import { errorMessage } from '../../lib/errorMessage'
import { Avatar } from '../ui/Avatar'
import styles from './AvatarUpload.module.css'

const MAX_SIZE = 5 * 1024 * 1024
const TYPES = ['image/jpeg', 'image/png']

type AvatarUploadProps = {
  name: string
  src?: string | null
}

export function AvatarUpload({ name, src }: AvatarUploadProps) {
  const queryClient = useQueryClient()
  const input = useRef<HTMLInputElement>(null)
  const [error, setError] = useState('')

  const upload = useMutation({
    mutationFn: uploadAvatar,
    onSuccess: ({ avatar_url }) => {
      queryClient.setQueryData<ProfileResponse>(['profile', 'me'], (old) =>
        old ? { ...old, avatar_url } : old,
      )
    },
    onError: (failure) => setError(errorMessage(failure)),
  })

  function pick(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    if (!TYPES.includes(file.type)) {
      setError('Подойдёт фото в JPG или PNG')
      return
    }

    if (file.size > MAX_SIZE) {
      setError('Фото должно быть не больше 5 МБ')
      return
    }

    setError('')
    upload.mutate(file)
  }

  return (
    <div className={styles.wrap}>
      <div className={styles.photo}>
        <Avatar name={name} src={src} size="l" />
        <button
          type="button"
          className={styles.change}
          onClick={() => input.current?.click()}
          disabled={upload.isPending}
          aria-label="Сменить фото"
          title="Сменить фото"
        >
          {upload.isPending ? (
            <LoaderCircle size={16} className={styles.spin} />
          ) : (
            <Camera size={16} />
          )}
        </button>
        <input ref={input} type="file" accept="image/jpeg,image/png" hidden onChange={pick} />
      </div>
      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  )
}
