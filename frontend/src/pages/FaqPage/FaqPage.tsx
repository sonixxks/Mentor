import { ChevronDown } from 'lucide-react'
import { getRole } from '../../lib/auth'
import { MENTOR_FAQ, STUDENT_FAQ } from './faq'
import styles from './FaqPage.module.css'

export function FaqPage() {
  const sections = getRole() === 'mentor' ? MENTOR_FAQ : STUDENT_FAQ

  return (
    <div className={styles.page}>
      {sections.map((section) => (
        <section key={section.title} className={styles.section}>
          <h2 className={styles.sectionTitle}>{section.title}</h2>
          <div className={styles.items}>
            {section.items.map((item) => (
              <details key={item.question} className={styles.item}>
                <summary className={styles.question}>
                  {item.question}
                  <ChevronDown
                    size={20}
                    strokeWidth={1.75}
                    className={styles.chevron}
                    aria-hidden="true"
                  />
                </summary>
                <p className={styles.answer}>{item.answer}</p>
              </details>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
