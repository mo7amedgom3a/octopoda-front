import '@fontsource-variable/geist'
import '@fontsource-variable/geist-mono'
import './app/styles.css'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { App } from './app/App'
import { initTheme } from './stores/ui-prefs.store'

initTheme()

if (import.meta.env.DEV) {
  // Dev/e2e handle on the graph engine (FE-02) until the canvas renders it.
  void Promise.all([import('./stores/graph'), import('./services/changeset.service')]).then(
    ([graph, cs]) => {
      Object.assign(window, {
        __octopoda: { graph: graph.useGraphStore, display: graph.selectDisplayGraph, ...cs },
      })
    },
  )
}

const root = document.getElementById('root')
if (!root) throw new Error('Root element #root not found')

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
