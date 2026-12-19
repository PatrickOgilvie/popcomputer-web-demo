import './styles.css'
import { createInertiaApp } from '@inertiajs/react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { showKeptTheme } from './components/useTheme'
import { inertia } from './inertia-options'

showKeptTheme()

void createInertiaApp({
  title: inertia.title,
  resolve: inertia.resolve,
  setup({ el, App, props }) {
    if (el === null) return
    const app = inertia.wrap(<App {...props} />)

    // Pages guests reach arrive drawn by the Worker (setupWeb's ssr): the
    // browser takes them over. Signed-in pages arrive empty, to draw here.
    if (el.hasAttribute('data-server-rendered')) hydrateRoot(el, app)
    else createRoot(el).render(app)
  },
})
