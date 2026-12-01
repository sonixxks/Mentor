import { Check } from 'lucide-react'
import type { CuratorWorkspace, NotifyTarget } from '../../../api/curator'
import { Button } from '../../../components/ui/Button'
import { formatDate } from '../../../lib/dates'
import { recipients } from './NotifyModal'
import { PAIR_STATUS, SEVERITY_TITLE, reasons } from './pairs'
import styles from './CuratorPairsPage.module.css'

type PairPanelProps = {
  pair: CuratorWorkspace
  sentTo: NotifyTarget | null
  onWrite: (target: NotifyTarget) => void
}

export function PairPanel({ pair, sentTo, onWrite }: PairPanelProps) {
  const list = reasons(pair)

  return (
    <section className={styles.panel}>
      <span className={styles.pill} data-severity={pair.severity}>
        <span className={styles.dot} data-severity={pair.severity} />
        {PAIR_STATUS[pair.status]}
      </span>

      <div className={styles.panelHead}>
        <h2 className={styles.panelName}>{pair.student_name}</h2>
        <span className={styles.secondary}>Наставник — {pair.mentor_name}</span>
        <span className={styles.muted}>Пара с {formatDate(pair.started_at)}</span>
      </div>

      <div className={styles.panelProgress}>
        <div className={styles.progressHead}>
          <span className={styles.secondary}>Прогресс по задачам</span>
          <b>{pair.progress_percent}%</b>
        </div>
        <span className={styles.bar}>
          <span style={{ width: `${pair.progress_percent}%` }} />
        </span>
      </div>

      <div className={styles.reasons}>
        <h3 className={styles.reasonsTitle}>{SEVERITY_TITLE[pair.severity]}</h3>
        {list.length > 0 ? (
          <ul className={styles.reasonList}>
            {list.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        ) : (
          <p className={styles.secondary}>Сигналов нет — пара работает в обычном ритме.</p>
        )}
      </div>

      <p className={styles.muted}>Переписку пары куратор не читает — только сигналы системы.</p>

      {sentTo ? (
        <p className={styles.sent} role="status">
          <Check size={16} strokeWidth={2.25} aria-hidden="true" />
          Сообщение отправлено: {recipients(pair, sentTo)}
        </p>
      ) : null}

      <div className={styles.panelActions}>
        <Button onClick={() => onWrite('both')}>Написать паре</Button>
        <Button variant="secondary" onClick={() => onWrite('student')}>
          Ученику
        </Button>
        <Button variant="secondary" onClick={() => onWrite('mentor')}>
          Наставнику
        </Button>
      </div>
    </section>
  )
}
