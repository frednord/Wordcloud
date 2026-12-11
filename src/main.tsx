import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/fredoka/latin-500.css'
import '@fontsource/fredoka/latin-600.css'
import '@fontsource/fredoka/latin-700.css'
import '@fontsource/fredoka/latin-ext-500.css'
import '@fontsource/fredoka/latin-ext-700.css'
// The fonts a cloud can use. Each file is only downloaded when it is used.
import '@fontsource/quicksand/latin-500.css'
import '@fontsource/quicksand/latin-ext-500.css'
import '@fontsource/pacifico/latin-400.css'
import '@fontsource/pacifico/latin-ext-400.css'
import '@fontsource/nunito/latin-600.css'
import '@fontsource/nunito/latin-ext-600.css'
import '@fontsource/open-sans/latin-500.css'
import '@fontsource/open-sans/latin-ext-500.css'
import '@fontsource/montserrat/latin-600.css'
import '@fontsource/montserrat/latin-ext-600.css'
import '@fontsource/oswald/latin-500.css'
import '@fontsource/oswald/latin-ext-500.css'
import '@fontsource/playfair-display/latin-700.css'
import '@fontsource/playfair-display/latin-ext-700.css'
import '@fontsource/courgette/latin-400.css'
import '@fontsource/courgette/latin-ext-400.css'
import '@fontsource/caveat/latin-700.css'
import '@fontsource/caveat/latin-ext-700.css'
import './index.css'
import App from './App.tsx'

const root = document.getElementById('root')
if (!root) throw new Error('Hittar inte #root')

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
