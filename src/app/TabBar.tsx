import { NavLink } from 'react-router-dom'
import { Apple, Dumbbell, LayoutGrid, LineChart } from 'lucide-react'
import st from './TabBar.module.css'

const TABS = [
  { to: '/', label: 'Today', icon: LayoutGrid, end: true },
  { to: '/food', label: 'Food', icon: Apple, end: false },
  { to: '/train', label: 'Train', icon: Dumbbell, end: false },
  { to: '/progress', label: 'Progress', icon: LineChart, end: false },
]

export default function TabBar() {
  return (
    <nav className={st.wrap} aria-label="Main">
      <div className={st.bar}>
        {TABS.map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end} className={({ isActive }) => (isActive ? `${st.tab} ${st.on}` : st.tab)}>
            <Icon size={21} strokeWidth={1.8} />
            <span>{label}</span>
          </NavLink>
        ))}
      </div>
    </nav>
  )
}
