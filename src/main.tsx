import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './design/tokens.css'
import './design/base.css'
import App from './app/App'
import { seedIfEmpty } from './db/seed'
import { catchRedirect } from './lib/google'

catchRedirect()

seedIfEmpty().catch((e) => console.error('seed failed', e))

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
