import { clsx } from 'clsx'
import styles from './Switch.module.css'

type SwitchProps = {
  checked: boolean
  onChange: (checked: boolean) => void
  label: string
  inverse?: boolean
  disabled?: boolean
}

export function Switch({
  checked,
  onChange,
  label,
  inverse = false,
  disabled = false,
}: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      className={clsx(styles.switch, checked ? styles.on : '', inverse ? styles.inverse : '')}
      onClick={() => onChange(!checked)}
    >
      <span className={styles.thumb} />
    </button>
  )
}
