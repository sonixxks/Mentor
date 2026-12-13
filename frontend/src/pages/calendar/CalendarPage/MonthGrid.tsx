import { clsx } from 'clsx'
import type { CSSProperties } from 'react'
import type { TaskDeadline } from '../../../api/calendar'
import type { Meeting } from '../../../api/workspaces'
import { formatTime, isPast } from '../../../lib/dates'
import { WEEKDAYS, dayTitle, sameDay } from './week'
import type { MonthDay } from './week'
import styles from './CalendarPage.module.css'

const MAX_ITEMS = 3

type Item = { kind: 'meeting'; meeting: Meeting } | { kind: 'deadline'; deadline: TaskDeadline }

type MonthGridProps = {
  days: MonthDay[]
  today: string
  meetings: Meeting[]
  deadlines: TaskDeadline[]
  busy: boolean
  colorOf: (workspaceId: string) => string
  nameOf: (workspaceId: string) => string
  onOpen: (meeting: Meeting) => void
  onPickDay: (date: string) => void
}

export function MonthGrid({
  days,
  today,
  meetings,
  deadlines,
  busy,
  colorOf,
  nameOf,
  onOpen,
  onPickDay,
}: MonthGridProps) {
  function itemsOf(date: string): Item[] {
    const dayMeetings = meetings
      .filter((meeting) => sameDay(meeting.start_time, date))
      .sort((a, b) => a.start_time.localeCompare(b.start_time))
      .map((meeting) => ({ kind: 'meeting' as const, meeting }))
    const dayDeadlines = deadlines
      .filter((deadline) => sameDay(deadline.deadline_at, date))
      .map((deadline) => ({ kind: 'deadline' as const, deadline }))
    return [...dayMeetings, ...dayDeadlines]
  }

  return (
    <section className={styles.month} aria-label="Месяц" aria-busy={busy}>
      <div className={styles.monthHead}>
        {WEEKDAYS.map((label) => (
          <span key={label} className={styles.weekday}>
            {label}
          </span>
        ))}
      </div>

      <div className={styles.monthGrid}>
        {days.map((day) => {
          const items = itemsOf(day.date)
          const shown = items.slice(0, MAX_ITEMS)
          const rest = items.length - shown.length

          return (
            <div
              key={day.date}
              className={clsx(
                styles.cell,
                day.inMonth ? '' : styles.cellOut,
                day.date === today ? styles.cellToday : '',
              )}
            >
              <button
                type="button"
                className={styles.cellNumber}
                aria-label={`${dayTitle(day.date)}: открыть неделю`}
                onClick={() => onPickDay(day.date)}
              >
                {day.number}
              </button>

              {shown.map((item) =>
                item.kind === 'meeting' ? (
                  <button
                    key={item.meeting.id}
                    type="button"
                    className={clsx(
                      styles.chip,
                      isPast(item.meeting.end_time ?? item.meeting.start_time)
                        ? styles.eventPast
                        : '',
                    )}
                    style={{ '--pair': colorOf(item.meeting.workspace_id) } as CSSProperties}
                    title={`${item.meeting.title} · ${nameOf(item.meeting.workspace_id)}`}
                    onClick={() => onOpen(item.meeting)}
                  >
                    <span className={styles.chipTime}>{formatTime(item.meeting.start_time)}</span>{' '}
                    {nameOf(item.meeting.workspace_id)}
                  </button>
                ) : (
                  <span
                    key={item.deadline.task_id}
                    className={styles.deadline}
                    title={`${nameOf(item.deadline.workspace_id)}: ${item.deadline.title}`}
                  >
                    Срок: {item.deadline.title}
                  </span>
                ),
              )}

              {rest > 0 ? (
                <button type="button" className={styles.more} onClick={() => onPickDay(day.date)}>
                  ещё {rest}
                </button>
              ) : null}
            </div>
          )
        })}
      </div>
    </section>
  )
}
