import { clsx } from 'clsx'
import { useState } from 'react'
import styles from './Avatar.module.css'

type AvatarProps = {
  name: string
  src?: string | null
  size?: 's' | 'm' | 'l'
}

function initials(name: string) {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('')
}

export function Avatar({ name, src, size = 'm' }: AvatarProps) {
  const [broken, setBroken] = useState<string | null>(null)
  const showPhoto = Boolean(src) && src !== broken

  return (
    <span className={clsx(styles.avatar, styles[size])}>
      {showPhoto ? (
        <img
          className={styles.photo}
          src={src ?? undefined}
          alt=""
          onError={() => setBroken(src ?? null)}
        />
      ) : (
        initials(name)
      )}
    </span>
  )
}
