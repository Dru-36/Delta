import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './app/App'
import { requestPersistentStorage } from './platform'
import '@fontsource/barlow-condensed/latin-300.css'
import '@fontsource/barlow-condensed/latin-700-italic.css'
import '@fontsource/barlow-condensed/latin-800-italic.css'
import '@fontsource-variable/inter/wght.css'
import '@fontsource-variable/jetbrains-mono/wght.css'
import { applyLook } from './themes/look'
import raceFont from '@fontsource/barlow-condensed/files/barlow-condensed-latin-800-italic.woff2?url'
import './index.css'
import './themes/body/body.css'
import './themes/number/number.css'
import './themes/roadwork/roadwork.css'
import './themes/chase/chase.css'

// The look, then light or dark.
applyLook()
// The welcome's DELTA and every title use this face; fetch it before first paint instead of on first use.
const preload = Object.assign(document.createElement('link'), {
  rel: 'preload',
  as: 'font',
  type: 'font/woff2',
  href: raceFont,
  crossOrigin: 'anonymous',
})
document.head.append(preload)
void requestPersistentStorage()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
