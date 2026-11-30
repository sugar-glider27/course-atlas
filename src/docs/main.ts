/** Documentation page entry: the app's fonts and theme tokens, plus the page's own layout. */
import '@fontsource/dm-sans/latin-400.css'
import '@fontsource/dm-sans/latin-500.css'
import '@fontsource/dm-sans/latin-600.css'
import '@fontsource/dm-sans/latin-700.css'
import '@fontsource/ibm-plex-mono/latin-500.css'
import '../styles/tokens.css'
import './docs.css'

// Follow the system theme live (the head script set it before first paint).
const media = window.matchMedia('(prefers-color-scheme: dark)')
media.addEventListener('change', (e) => { document.documentElement.dataset.theme = e.matches ? 'dark' : 'light' })
