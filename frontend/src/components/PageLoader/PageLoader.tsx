import styles from './PageLoader.module.css'

export function PageLoader() {
  return (
    <div className={styles.loader} role="status" aria-live="polite">
      <span className={styles.spinner} aria-hidden="true" />
      <span className={styles.text}>Загружаем…</span>
    </div>
  )
}
