import React from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/dm-sans/latin-400.css'
import '@fontsource/dm-sans/latin-500.css'
import '@fontsource/dm-sans/latin-600.css'
import '@fontsource/dm-sans/latin-700.css'
import '@fontsource/ibm-plex-mono/latin-500.css'

function Foundation() {
  return <main><h1>CourseAtlas</h1><p>UC San Diego academic discovery and planning.</p></main>
}
createRoot(document.getElementById('root')!).render(<React.StrictMode><Foundation /></React.StrictMode>)

