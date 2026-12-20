import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './assets/fonts/long-cang/long-cang.css'
import './index.css'
import './chronicle.css'
import App from './App.tsx'
import { initMotion } from './core/motion'

initMotion()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
