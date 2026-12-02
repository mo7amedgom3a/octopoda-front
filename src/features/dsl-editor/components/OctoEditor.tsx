import Editor from '@monaco-editor/react'
import type { editor } from 'monaco-editor'
import { useEffect, useRef } from 'react'

import type { DiagnosticOut } from '@/shared/api/sdk'

import type { OctoLanguage } from '../api/language'
import { OCTO, registerOcto } from '../monaco/octo'
import { monaco } from '../monaco/setup'
import { applyOctoTheme } from '../monaco/theme'

const SEVERITY: Record<string, number> = {
  error: monaco.MarkerSeverity.Error,
  warning: monaco.MarkerSeverity.Warning,
  info: monaco.MarkerSeverity.Info,
}

/** Monaco on `.octo`: diagnostics as markers, ⌘S saves, theme follows the app. */
export function OctoEditor({
  value,
  onChange,
  language,
  diagnostics = [],
  readOnly,
  onSave,
  revealLine,
}: {
  value: string
  onChange: (text: string) => void
  language: OctoLanguage
  diagnostics?: DiagnosticOut[]
  readOnly?: boolean
  onSave?: () => void
  /** Scroll to and highlight a line (e.g. a merge conflict). */
  revealLine?: number | null
}) {
  const ref = useRef<editor.IStandaloneCodeEditor | null>(null)
  const save = useRef(onSave)
  useEffect(() => {
    save.current = onSave
  }, [onSave])

  // Diagnostics → squiggles on the exact span (1-based, end exclusive: Monaco's convention too).
  useEffect(() => {
    const model = ref.current?.getModel()
    if (!model) return
    monaco.editor.setModelMarkers(
      model,
      OCTO,
      diagnostics.map((d) => ({
        severity: SEVERITY[d.severity] ?? monaco.MarkerSeverity.Error,
        message: d.message,
        code: d.code,
        startLineNumber: d.line ?? 1,
        startColumn: d.column ?? 1,
        endLineNumber: d.endLine ?? d.line ?? 1,
        endColumn: d.endColumn ?? (d.column ?? 1) + 1,
      })),
    )
  }, [diagnostics, value])

  // The app's theme is a class on <html>; follow it.
  useEffect(() => {
    const observer = new MutationObserver(() => applyOctoTheme(monaco))
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!revealLine || !ref.current) return
    ref.current.revealLineInCenter(revealLine)
    ref.current.setPosition({ lineNumber: revealLine, column: 1 })
  }, [revealLine])

  return (
    <Editor
      language={OCTO}
      value={value}
      onChange={(v) => onChange(v ?? '')}
      beforeMount={(m) => {
        registerOcto(m, language)
        applyOctoTheme(m)
      }}
      onMount={(ed) => {
        ref.current = ed
        ed.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => save.current?.())
        applyOctoTheme(monaco)
      }}
      loading={<div className="text-ink-3 p-4 text-sm">Loading editor…</div>}
      options={{
        readOnly,
        fontFamily: "'Geist Mono Variable', ui-monospace, monospace",
        fontSize: 13,
        lineHeight: 20,
        fontLigatures: false,
        minimap: { enabled: false },
        scrollBeyondLastLine: false,
        renderLineHighlight: 'line',
        tabSize: 2,
        insertSpaces: true,
        detectIndentation: false,
        wordWrap: 'off',
        padding: { top: 12, bottom: 12 },
        automaticLayout: true,
        fixedOverflowWidgets: true,
        guides: { indentation: true },
        overviewRulerLanes: 0,
        quickSuggestions: { other: true, comments: false, strings: false },
        suggestOnTriggerCharacters: true,
        'semanticHighlighting.enabled': false,
      }}
      className="octo-editor"
    />
  )
}
