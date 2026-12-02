import { useQuery } from '@tanstack/react-query'
import { clsx } from 'clsx'
import { NavLink } from 'react-router-dom'
import { getMyPackages } from '../../../api/packages'
import styles from './ProfileTabs.module.css'

export function ProfileTabs() {
  const packages = useQuery({ queryKey: ['my-packages'], queryFn: getMyPackages })
  const count = packages.data?.length

  return (
    <nav aria-label="Разделы профиля" className={styles.tabs}>
      <NavLink
        to="/mentor/profile"
        end
        className={({ isActive }) => clsx(styles.tab, isActive ? styles.active : '')}
      >
        Профиль и настройки
      </NavLink>
      <NavLink
        to="/mentor/profile/programs"
        className={({ isActive }) => clsx(styles.tab, isActive ? styles.active : '')}
      >
        {count ? `Мои программы · ${count}` : 'Мои программы'}
      </NavLink>
    </nav>
  )
}
