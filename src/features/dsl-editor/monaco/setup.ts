/**
 * Monaco from the local package (never the CDN), loaded only with the `.octo` view.
 * `.octo` needs no language service, so only the base editor worker is wired.
 */
import { loader } from '@monaco-editor/react'
import * as monaco from 'monaco-editor'
import EditorWorker from 'monaco-editor/editor/editor.worker?worker'

self.MonacoEnvironment = { getWorker: () => new EditorWorker() }
loader.config({ monaco })

// Dev/e2e handle: tests edit the model directly (typing into Monaco fights its suggestions).
if (import.meta.env.DEV) Object.assign(window, { __monaco: monaco })

export { monaco }
export type Monaco = typeof monaco
