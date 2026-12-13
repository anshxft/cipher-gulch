import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { isIos, isTouchDevice } from './input/touch'
import './index.css'
import { LoadScreen } from './ui/LoadScreen'
import './ui/winter.css'

// Paint the map poster while the engine downloads. Start the import immediately.
const engine = import('./App')
const App = lazy(() => engine)

// phones get the compact HUD (see index.css html.touch rules)
if (isTouchDevice()) document.documentElement.classList.add('touch')
// iOS Safari sizes fixed layers to the small viewport and leaves a black band where its bars were (see index.css)
if (isIos()) document.documentElement.classList.add('ios')

// some phones report the new size late after going fullscreen or rotating: nudge the canvas to re-measure
const RESIZE_SETTLE_MS = 300
const remeasure = () => setTimeout(() => window.dispatchEvent(new Event('resize')), RESIZE_SETTLE_MS)
document.addEventListener('fullscreenchange', remeasure)
window.addEventListener('orientationchange', remeasure)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Suspense fallback={<LoadScreen stage="Loading engine" pct={0} still />}>
      <App />
    </Suspense>
  </StrictMode>,
)
