import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/index.css'
import App from './App.jsx'
import { followSystemAppearance } from './services/systemAccent'
import { requestWebFonts } from './services/webFonts'
import ErrorBoundary from './components/ErrorBoundary.jsx'

// Analytics is not needed to paint the editor; load it after first render.
const Analytics = lazy(() => import('@vercel/analytics/react').then((m) => ({ default: m.Analytics })))

followSystemAppearance()
requestWebFonts()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
    <Suspense fallback={null}>
      <Analytics />
    </Suspense>
  </StrictMode>,
)
