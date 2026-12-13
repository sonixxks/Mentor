import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { clsx } from 'clsx'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import type { CSSProperties } from 'react'
import { getCalendar } from '../../../api/calendar'
import { getMyWorkspaces } from '../../../api/workspaces'
import type { Meeting } from '../../../api/workspaces'
import { MeetingModal } from '../../../components/MeetingModal'
import { RescheduleModal } from '../../../components/RescheduleModal'
import { Button } from '../../../components/ui/Button'
import { Modal } from '../../../components/ui/Modal'
import { Segmented } from '../../../components/ui/Segmented'
import { useSession } from '../../../hooks/useSession'
import { formatMeetingTime, formatTime, isPast, todayEkb } from '../../../lib/dates'
import { plural } from '../../../lib/plural'
import {
  HOUR_FROM,
  HOUR_PX,
  HOUR_TO,
  PAIR_COLORS,
  addDays,
  addMonths,
  dayTitle,
  freeBlocks,
  hourOf,
  mondayOf,
  monthDays,
  monthStart,
  monthTitle,
  placement,
  sameDay,
  weekDays,
  weekTitle,
} from './week'
import { MonthGrid } from './MonthGrid'
import styles from './CalendarPage.module.css'

const HOURS = Array.from({ length: HOUR_TO - HOUR_FROM }, (_, index) => HOUR_FROM + index)

type View = 'week' | 'month'

const VIEWS = [
  { value: 'week', label: 'Неделя' },
  { value: 'month', label: 'Месяц' },
]

export function CalendarPage() {
  const { role } = useSession()
  const isMentor = role === 'mentor'
  const today = todayEkb()
  const [view, setView] = useState<View>('week')
  const [monday, setMonday] = useState(() => mondayOf(today))
  const [month, setMonth] = useState(() => monthStart(today))
  const [opened, setOpened] = useState<Meeting | null>(null)
  const [moving, setMoving] = useState<Meeting | null>(null)
  const [choosing, setChoosing] = useState(false)
  const [assignTo, setAssignTo] = useState<string | null>(null)

  const isWeek = view === 'week'
  const days = weekDays(monday)
  const cells = monthDays(month)
  const from = isWeek ? monday : cells[0].date
  const to = isWeek ? addDays(monday, 6) : cells[cells.length - 1].date
  const listDays = isWeek ? days : cells.filter((cell) => cell.inMonth)
  const period = isWeek ? 'На этой неделе' : 'В этом месяце'

  const calendar = useQuery({
    queryKey: ['calendar', from, to],
    queryFn: () => getCalendar(from, to),
    placeholderData: keepPreviousData,
  })
  const workspaces = useQuery({ queryKey: ['workspaces'], queryFn: getMyWorkspaces })

  const pairs = workspaces.data?.items ?? []
  const pairIndex = (workspaceId: string) =>
    Math.max(
      0,
      pairs.findIndex((pair) => pair.id === workspaceId),
    )
  const colorOf = (workspaceId: string) => PAIR_COLORS[pairIndex(workspaceId) % PAIR_COLORS.length]
  const nameOf = (workspaceId: string) =>
    pairs.find((pair) => pair.id === workspaceId)?.partner.first_name ??
    (isMentor ? 'Ученик' : 'Наставник')

  const data = calendar.data
  const meetings = data?.meetings ?? []
  const deadlines = data?.task_deadlines ?? []
  const freeSlots = isMentor
    ? data?.availability_slots
    : data?.partners_availability[0]?.availability_slots
  const freeLabel = isMentor ? 'Ваши свободные часы из профиля' : 'Свободные часы наставника'

  const upcoming = meetings
    .filter((meeting) => !isPast(meeting.end_time ?? meeting.start_time))
    .sort((a, b) => a.start_time.localeCompare(b.start_time))[0]
  const todayCount = meetings.filter((meeting) => sameDay(meeting.start_time, today)).length

  const nowHour = hourOf(new Date().toISOString())
  const todayIndex = days.findIndex((day) => day.date === today)
  const nowTop =
    todayIndex >= 0 && nowHour >= HOUR_FROM && nowHour <= HOUR_TO
      ? (nowHour - HOUR_FROM) * HOUR_PX
      : null

  function shift(step: number) {
    if (isWeek) setMonday(addDays(monday, step * 7))
    else setMonth(addMonths(month, step))
  }

  function goToday() {
    setMonday(mondayOf(today))
    setMonth(monthStart(today))
  }

  function changeView(next: string) {
    if (next === 'month') {
      setMonth(monthStart(addDays(monday, 3)))
      setView('month')
      return
    }
    setMonday(month === monthStart(today) ? mondayOf(today) : mondayOf(month))
    setView('week')
  }

  function openWeek(date: string) {
    setMonday(mondayOf(date))
    setView('week')
  }

  function assignMeeting() {
    if (pairs.length === 1) setAssignTo(pairs[0].id)
    else setChoosing(true)
  }

  function meetingTime(meeting: Meeting) {
    const end = meeting.end_time ? `–${formatTime(meeting.end_time)}` : ''
    return `${formatTime(meeting.start_time)}${end}`
  }

  return (
    <div className={styles.page}>
      <div className={styles.toolbar}>
        <div className={styles.weekNav}>
          <button
            type="button"
            className={styles.round}
            aria-label={isWeek ? 'Предыдущая неделя' : 'Предыдущий месяц'}
            onClick={() => shift(-1)}
          >
            <ChevronLeft size={16} />
          </button>
          <span className={styles.weekTitle}>{isWeek ? weekTitle(monday) : monthTitle(month)}</span>
          <button
            type="button"
            className={styles.round}
            aria-label={isWeek ? 'Следующая неделя' : 'Следующий месяц'}
            onClick={() => shift(1)}
          >
            <ChevronRight size={16} />
          </button>
        </div>
        <Button variant="secondary" size="sm" onClick={goToday}>
          Сегодня
        </Button>
        <Segmented options={VIEWS} value={view} onChange={changeView} />
        {isMentor && pairs.length > 0 ? (
          <Button className={styles.assign} onClick={assignMeeting}>
            + Назначить встречу
          </Button>
        ) : null}
      </div>

      {calendar.isError ? (
        <div className={styles.state}>
          <p>Не удалось загрузить календарь.</p>
          <Button variant="secondary" onClick={() => calendar.refetch()}>
            Попробовать ещё раз
          </Button>
        </div>
      ) : null}

      <div className={styles.layout}>
        {isWeek ? (
          <section className={styles.week} aria-label="Неделя" aria-busy={calendar.isFetching}>
            <div className={styles.daysHead}>
              {days.map((day) => (
                <div
                  key={day.date}
                  className={clsx(styles.dayHead, day.date === today ? styles.dayHeadToday : '')}
                >
                  <span className={styles.weekday}>{day.label}</span>
                  <span className={styles.dayNumber}>{day.number}</span>
                </div>
              ))}
            </div>

            <div className={styles.allDay}>
              {days.map((day) => (
                <div key={day.date} className={styles.allDayCell}>
                  {deadlines
                    .filter((item) => sameDay(item.deadline_at, day.date))
                    .map((item) => (
                      <span
                        key={item.task_id}
                        className={styles.deadline}
                        title={`${nameOf(item.workspace_id)}: ${item.title}`}
                      >
                        Срок: {item.title}
                      </span>
                    ))}
                </div>
              ))}
            </div>

            <div className={styles.grid} style={{ height: HOURS.length * HOUR_PX }}>
              <div className={styles.hours}>
                {HOURS.map((hour) => (
                  <span
                    key={hour}
                    className={styles.hourLabel}
                    style={{ top: (hour - HOUR_FROM) * HOUR_PX }}
                  >
                    {hour}:00
                  </span>
                ))}
              </div>
              <div className={styles.lines} aria-hidden="true">
                {HOURS.map((hour) => (
                  <span key={hour} style={{ top: (hour - HOUR_FROM) * HOUR_PX }} />
                ))}
              </div>

              {days.map((day) => (
                <div
                  key={day.date}
                  className={clsx(styles.column, day.date === today ? styles.columnToday : '')}
                >
                  {freeBlocks(freeSlots, day.key).map((block) => {
                    const box = placement(block.from, block.to)
                    return box ? (
                      <span key={block.from} className={styles.free} style={box}>
                        свободно
                      </span>
                    ) : null
                  })}

                  {meetings
                    .filter((meeting) => sameDay(meeting.start_time, day.date))
                    .map((meeting) => {
                      const start = hourOf(meeting.start_time)
                      const end = meeting.end_time ? hourOf(meeting.end_time) : start + 1
                      const box = placement(start, end > start ? end : start + 1)
                      if (!box) return null
                      return (
                        <button
                          key={meeting.id}
                          type="button"
                          className={clsx(
                            styles.event,
                            isPast(meeting.end_time ?? meeting.start_time) ? styles.eventPast : '',
                          )}
                          style={
                            { ...box, '--pair': colorOf(meeting.workspace_id) } as CSSProperties
                          }
                          onClick={() => setOpened(meeting)}
                        >
                          <span className={styles.eventTime}>{meetingTime(meeting)}</span>
                          <span className={styles.eventTitle}>{meeting.title}</span>
                          <span className={styles.eventWho}>{nameOf(meeting.workspace_id)}</span>
                        </button>
                      )
                    })}
                </div>
              ))}

              {nowTop !== null ? (
                <span
                  className={styles.now}
                  aria-hidden="true"
                  style={{ top: nowTop, '--day': todayIndex } as CSSProperties}
                />
              ) : null}
            </div>
          </section>
        ) : (
          <MonthGrid
            days={cells}
            today={today}
            meetings={meetings}
            deadlines={deadlines}
            busy={calendar.isFetching}
            colorOf={colorOf}
            nameOf={nameOf}
            onOpen={setOpened}
            onPickDay={openWeek}
          />
        )}

        <section
          className={styles.agenda}
          aria-label={isWeek ? 'Встречи недели' : 'Встречи месяца'}
        >
          {listDays.map((day) => {
            const items = meetings.filter((meeting) => sameDay(meeting.start_time, day.date))
            const dayDeadlines = deadlines.filter((item) => sameDay(item.deadline_at, day.date))
            if (items.length === 0 && dayDeadlines.length === 0) return null
            return (
              <div key={day.date} className={styles.agendaDay}>
                <span
                  className={clsx(styles.agendaTitle, day.date === today ? styles.agendaToday : '')}
                >
                  {dayTitle(day.date)}
                </span>
                {items.map((meeting) => (
                  <button
                    key={meeting.id}
                    type="button"
                    className={styles.agendaItem}
                    style={{ '--pair': colorOf(meeting.workspace_id) } as CSSProperties}
                    onClick={() => setOpened(meeting)}
                  >
                    <span className={styles.eventTime}>{meetingTime(meeting)}</span>
                    <span className={styles.eventTitle}>
                      {meeting.title} · {nameOf(meeting.workspace_id)}
                    </span>
                  </button>
                ))}
                {dayDeadlines.map((item) => (
                  <span key={item.task_id} className={styles.deadline}>
                    Срок: {item.title}
                  </span>
                ))}
              </div>
            )
          })}
          {calendar.isSuccess && meetings.length === 0 && deadlines.length === 0 ? (
            <p className={styles.muted}>{period} встреч и сроков нет.</p>
          ) : null}
        </section>

        <aside className={styles.side}>
          <section className={styles.next}>
            <span className={styles.nextLabel}>
              {todayCount > 0
                ? `Сегодня · ${plural(todayCount, ['встреча', 'встречи', 'встреч'])}`
                : 'Ближайшая встреча'}
            </span>
            {upcoming ? (
              <>
                <span className={styles.nextTitle}>
                  {nameOf(upcoming.workspace_id)} · {upcoming.title}
                </span>
                <span className={styles.nextLabel}>{formatMeetingTime(upcoming.start_time)}</span>
                <a
                  href={upcoming.jitsi_link}
                  target="_blank"
                  rel="noreferrer"
                  className={styles.join}
                >
                  Подключиться · Jitsi
                </a>
              </>
            ) : (
              <span className={styles.nextTitle}>{period} встреч больше нет</span>
            )}
          </section>

          <section className={styles.card}>
            <h2 className={styles.cardTitle}>{isMentor ? 'Ученики' : 'Наставники'}</h2>
            {pairs.length === 0 ? (
              <span className={styles.muted}>
                {isMentor
                  ? 'Учеников пока нет.'
                  : 'Встречи появятся, когда начнёшь работу с наставником.'}
              </span>
            ) : null}
            {pairs.map((pair) => (
              <span key={pair.id} className={styles.legend}>
                <span className={styles.swatch} style={{ background: colorOf(pair.id) }} />
                {[pair.partner.first_name, pair.partner.last_name].filter(Boolean).join(' ')}
              </span>
            ))}
            {freeSlots ? (
              <span className={clsx(styles.legend, styles.muted)}>
                <span className={clsx(styles.swatch, styles.swatchFree)} />
                {freeLabel}
              </span>
            ) : null}
            <span className={styles.muted}>Время по Екатеринбургу (UTC+5)</span>
          </section>
        </aside>
      </div>

      {opened ? (
        <Modal title={opened.title} onClose={() => setOpened(null)}>
          <div className={styles.details}>
            <span className={styles.detailsRow}>
              <span
                className={styles.swatch}
                style={{ background: colorOf(opened.workspace_id) }}
              />
              {nameOf(opened.workspace_id)}
            </span>
            <span className={styles.detailsRow}>
              {formatMeetingTime(opened.start_time)}
              {opened.end_time ? `–${formatTime(opened.end_time)}` : ''}
            </span>
          </div>
          {isPast(opened.end_time ?? opened.start_time) ? (
            <p className={styles.muted}>Встреча уже прошла.</p>
          ) : (
            <div className={styles.detailsActions}>
              <Button
                variant="secondary"
                onClick={() => {
                  setMoving(opened)
                  setOpened(null)
                }}
              >
                Перенести
              </Button>
              <a href={opened.jitsi_link} target="_blank" rel="noreferrer" className={styles.join}>
                Подключиться · Jitsi
              </a>
            </div>
          )}
        </Modal>
      ) : null}

      {moving ? (
        <RescheduleModal
          meeting={moving}
          partnerName={nameOf(moving.workspace_id)}
          onClose={() => setMoving(null)}
        />
      ) : null}

      {choosing ? (
        <Modal title="Кому назначить встречу?" onClose={() => setChoosing(false)}>
          <div className={styles.choose}>
            {pairs.map((pair) => (
              <button
                key={pair.id}
                type="button"
                className={styles.chooseItem}
                onClick={() => {
                  setChoosing(false)
                  setAssignTo(pair.id)
                }}
              >
                <span className={styles.swatch} style={{ background: colorOf(pair.id) }} />
                {[pair.partner.first_name, pair.partner.last_name].filter(Boolean).join(' ')}
              </button>
            ))}
          </div>
        </Modal>
      ) : null}

      {assignTo ? (
        <MeetingModal
          workspaceId={assignTo}
          partnerName={nameOf(assignTo)}
          onClose={() => setAssignTo(null)}
        />
      ) : null}
    </div>
  )
}
