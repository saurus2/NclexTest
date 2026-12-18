import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router'
import { StudyApp } from './app/study-app'
import './app/status.css'

const root = document.getElementById('root')
if (!root) throw new Error('App root missing')

createRoot(root).render(
  <StrictMode>
    <HashRouter>
      <StudyApp />
    </HashRouter>
  </StrictMode>,
)
