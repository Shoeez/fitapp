import { NavLink, useLocation } from 'react-router-dom'
import { motion } from 'motion/react'
import { Apple, Dumbbell, House, ChartColumn } from 'lucide-react'
import st from './TabBar.module.css'

const TABS = [
  { to: '/', label: 'Home', icon: House, match: (p: string) => p === '/' },
  { to: '/food', label: 'Food', icon: Apple, match: (p: string) => p.startsWith('/food') },
  { to: '/train', label: 'Train', icon: Dumbbell, match: (p: string) => p.startsWith('/train') },
  { to: '/progress', label: 'Report', icon: ChartColumn, match: (p: string) => p.startsWith('/progress') },
]

export default function TabBar() {
  const { pathname } = useLocation()
  return (
    <nav className={st.wrap} aria-label="Main">
      <motion.div className={st.bar} initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 28, delay: 0.1 }}>
        {TABS.map(({ to, label, icon: Icon, match }) => {
          const on = match(pathname)
          return (
            <NavLink key={to} to={to} className={on ? `${st.tab} ${st.on}` : st.tab} aria-current={on ? 'page' : undefined}>
              {on && <motion.span layoutId="tab-pill" className={st.pill} transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
              <motion.span className={st.icon} animate={{ scale: on ? 1.08 : 1, y: on ? -1 : 0 }} transition={{ type: 'spring', stiffness: 500, damping: 22 }}>
                <Icon size={20} strokeWidth={on ? 2.1 : 1.8} />
              </motion.span>
              <span className={st.label}>{label}</span>
            </NavLink>
          )
        })}
      </motion.div>
    </nav>
  )
}
