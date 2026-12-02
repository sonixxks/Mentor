import { Check, Info, ShieldCheck } from 'lucide-react'
import { Logo } from '../../components/Logo'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { TASK_STATUS } from '../../lib/labels'
import {
  CURATOR,
  FACTS,
  FAQ,
  FOR_MENTORS,
  FOR_STUDENTS,
  NAV,
  STEPS,
  WEIGHTS,
  WORKSPACE_TAGS,
  WORKSPACE_TASKS,
} from './content'
import styles from './LandingPage.module.css'

const STUDENT_SIGNUP = '/register'
const MENTOR_SIGNUP = '/register?role=mentor'

function SectionLabel({ children, tone }: { children: string; tone?: 'light' | 'success' }) {
  return (
    <span className={styles.eyebrow} data-tone={tone}>
      {children}
    </span>
  )
}

export function LandingPage() {
  return (
    <div className={styles.page}>
      <div className={styles.glow} aria-hidden="true" />

      <header className={styles.header}>
        <Logo />
        <nav aria-label="Разделы" className={styles.nav}>
          {NAV.map((item) => (
            <a key={item.href} href={item.href} className={styles.navLink}>
              {item.label}
            </a>
          ))}
        </nav>
        <div className={styles.headerActions}>
          <Button variant="secondary" to="/login">
            Войти
          </Button>
          <Button to={STUDENT_SIGNUP} className={styles.hideMobile}>
            Регистрация
          </Button>
        </div>
      </header>

      <main>
        <section className={styles.hero}>
          <div className={styles.heroText}>
            <span className={styles.pill}>Подбор наставника по совместимости</span>
            <h1 className={styles.heroTitle}>Найди наставника за дни, а не месяцы</h1>
            <p className={styles.heroLead}>
              Заполни анкету — алгоритм сравнит твои навыки, цели и свободное время с наставниками и
              покажет десять самых подходящих. Выбираешь ты.
            </p>
            <div className={styles.ctaRow}>
              <Button size="lg" to={STUDENT_SIGNUP}>
                Найти наставника
              </Button>
              <Button size="lg" variant="secondary" to={MENTOR_SIGNUP}>
                Стать наставником
              </Button>
            </div>
            <span className={styles.trust}>
              <ShieldCheck size={18} strokeWidth={2} aria-hidden="true" />
              Опыт каждого наставника проверяет куратор по документам
            </span>
          </div>

          <div className={styles.example} aria-label="Пример карточки наставника">
            <div className={styles.exampleHead}>
              <span className={styles.exampleAvatar}>АМ</span>
              <div className={styles.exampleInfo}>
                <span className={styles.exampleName}>Алексей М.</span>
                <span className={styles.muted}>Data Scientist · пример карточки</span>
              </div>
              <span className={styles.exampleMatch}>96%</span>
            </div>
            <div className={styles.weights}>
              <span className={styles.weightsTitle}>Как считается совместимость</span>
              {WEIGHTS.map((item) => (
                <div key={item.name} className={styles.weight}>
                  <span className={styles.weightRow}>
                    <span>
                      {item.name} <span className={styles.muted}>· вес {item.weight}</span>
                    </span>
                    <b>{item.value}%</b>
                  </span>
                  <span className={styles.bar}>
                    <span style={{ width: `${item.value}%` }} />
                  </span>
                </div>
              ))}
            </div>
            <div className={styles.exampleTags}>
              <span className={styles.verified}>Опыт подтверждён</span>
              <span className={styles.outlineTag}>Вт, Чт 19–21</span>
              <span className={styles.outlineTag}>1 500 ₽ за занятие</span>
            </div>
            <span className={styles.fakeButton}>Отправить заявку</span>
          </div>
        </section>

        <section aria-label="Коротко о платформе" className={styles.facts}>
          {FACTS.map((fact) => (
            <div key={fact.big} className={styles.fact}>
              <span className={styles.factBig}>{fact.big}</span>
              <span className={styles.factText}>{fact.text}</span>
            </div>
          ))}
        </section>

        <section id="how" className={styles.section}>
          <div className={styles.sectionHead}>
            <SectionLabel>Как это работает</SectionLabel>
            <h2 className={styles.h2}>Пять шагов до первой встречи</h2>
          </div>
          <ol className={styles.steps}>
            {STEPS.map((step, index) => (
              <li key={step.title} className={styles.step}>
                <span className={styles.stepNumber}>{index + 1}</span>
                <span className={styles.stepTitle}>{step.title}</span>
                <span className={styles.stepText}>{step.text}</span>
              </li>
            ))}
          </ol>
        </section>

        <section className={`${styles.section} ${styles.audiences}`}>
          <div id="students" className={`${styles.audience} ${styles.audienceAccent}`}>
            <SectionLabel tone="light">Ученикам</SectionLabel>
            <h2 className={styles.h3}>Наставник под твою цель и расписание</h2>
            <ul className={styles.checks}>
              {FOR_STUDENTS.map((item) => (
                <li key={item}>
                  <Check size={20} strokeWidth={2} aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <Button size="lg" to={STUDENT_SIGNUP} className={styles.audienceButton}>
              Заполнить анкету ученика
            </Button>
          </div>

          <div id="mentors" className={styles.audience}>
            <SectionLabel>Наставникам</SectionLabel>
            <h2 className={styles.h3}>Делитесь опытом в удобном ритме</h2>
            <ul className={`${styles.checks} ${styles.checksMuted}`}>
              {FOR_MENTORS.map((item) => (
                <li key={item}>
                  <Check size={20} strokeWidth={2} aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <Button
              size="lg"
              variant="secondary"
              to={MENTOR_SIGNUP}
              className={styles.audienceButton}
            >
              Стать наставником
            </Button>
          </div>
        </section>

        <section className={`${styles.section} ${styles.workspace}`}>
          <div className={styles.workspaceText}>
            <SectionLabel>Рабочее пространство</SectionLabel>
            <h2 className={styles.h2}>Всё для работы пары — в одном месте</h2>
            <p className={styles.lead}>
              Пространство создаётся само, как только наставник и ученик договорились работать
              вместе. Переписка и материалы не теряются в мессенджерах.
            </p>
            <div className={styles.tags}>
              {WORKSPACE_TAGS.map((tag) => (
                <span key={tag} className={styles.outlineTag}>
                  {tag}
                </span>
              ))}
            </div>
          </div>

          <div className={styles.preview} aria-hidden="true">
            <div className={styles.previewMain}>
              <div className={styles.goal}>
                <span className={styles.goalValue}>75%</span>
                <div className={styles.goalInfo}>
                  <span>Цель: стажировка в Data Science</span>
                  <span className={styles.goalBar}>
                    <span />
                  </span>
                </div>
              </div>
              {WORKSPACE_TASKS.map((task) => (
                <div key={task.title} className={styles.previewTask}>
                  <span>{task.title}</span>
                  <Badge variant={TASK_STATUS[task.status].variant}>
                    {TASK_STATUS[task.status].label}
                  </Badge>
                </div>
              ))}
            </div>
            <div className={styles.previewSide}>
              <div className={styles.previewCard}>
                <span className={styles.muted}>Следующая встреча</span>
                <span className={styles.previewTime}>Чт · 18:00</span>
                <span className={styles.previewJoin}>Подключиться</span>
              </div>
              <div className={styles.previewCard}>
                <span className={styles.muted}>Чат</span>
                <span className={styles.previewMessage}>Посмотрел модель — отличный прогресс!</span>
              </div>
            </div>
          </div>
        </section>

        <section className={styles.section}>
          <div className={styles.curator}>
            <div className={styles.curatorHead}>
              <SectionLabel tone="success">Куратор</SectionLabel>
              <h2 className={styles.h3}>Поможет, когда это действительно нужно</h2>
            </div>
            <div className={styles.curatorGrid}>
              {CURATOR.map((item) => (
                <div key={item.title} className={styles.curatorItem}>
                  <span className={styles.curatorTitle}>{item.title}</span>
                  <span className={styles.muted}>{item.text}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="price" className={`${styles.section} ${styles.split}`}>
          <div className={styles.splitHead}>
            <SectionLabel>Стоимость</SectionLabel>
            <h2 className={styles.h2}>Цена видна до заявки</h2>
          </div>
          <div className={styles.priceGrid}>
            <div className={styles.priceCard}>
              <span className={styles.priceTitle}>Бесплатно</span>
              <span className={styles.muted}>
                Наставник может заниматься без оплаты — таких легко найти в каталоге фильтром по
                цене.
              </span>
            </div>
            <div className={styles.priceCard}>
              <span className={styles.priceTitle}>Цена за занятие</span>
              <span className={styles.muted}>
                Платные наставники указывают цену одного занятия — в карточке и в каждой программе.
              </span>
            </div>
            <div className={styles.priceNote}>
              <Info size={20} strokeWidth={1.75} aria-hidden="true" />
              Платформа не принимает платежи: о расчётах ученик и наставник договариваются напрямую.
            </div>
          </div>
        </section>

        <section id="faq" className={`${styles.section} ${styles.split}`}>
          <div className={styles.splitHead}>
            <SectionLabel>Вопросы</SectionLabel>
            <h2 className={styles.h2}>Частые вопросы</h2>
            <span className={styles.lead}>
              Остальное — в разделе «Вопросы и ответы» в личном кабинете.
            </span>
          </div>
          <div className={styles.faq}>
            {FAQ.map((item) => (
              <details key={item.question} className={styles.faqItem}>
                <summary className={styles.faqQuestion}>{item.question}</summary>
                <p className={styles.faqAnswer}>{item.answer}</p>
              </details>
            ))}
          </div>
        </section>

        <section className={styles.section}>
          <div className={styles.final}>
            <div className={styles.finalText}>
              <h2 className={styles.h2}>Начни с анкеты</h2>
              <span className={styles.finalLead}>
                Около пяти минут — и подборка наставников готова.
              </span>
            </div>
            <div className={styles.ctaRow}>
              <Button size="lg" to={STUDENT_SIGNUP}>
                Найти наставника
              </Button>
              <Button size="lg" variant="secondary" to={MENTOR_SIGNUP}>
                Стать наставником
              </Button>
            </div>
          </div>
        </section>
      </main>

      <footer className={styles.footer}>
        <Logo />
        <a href="#faq" className={styles.footerLink}>
          Вопросы
        </a>
        <span className={styles.copy}>© 2026 Cosmomentor · Екатеринбург</span>
      </footer>
    </div>
  )
}
