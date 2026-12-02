import type { Monaco } from './setup'

/** A CSS color (oklch from tokens.css) as #rrggbb: Monaco themes only take hex. */
function hex(cssColor: string): string {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#000'
  ctx.fillStyle = cssColor
  ctx.fillRect(0, 0, 1, 1)
  const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data
  return `#${[r, g, b].map((v) => v!.toString(16).padStart(2, '0')).join('')}`
}

function token(name: string) {
  const value = getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim()
  return hex(value || '#000')
}

/** Editor theme from the design tokens (README §11 step 2). Re-run after the app theme changes. */
export function applyOctoTheme(monaco: Monaco) {
  const dark = document.documentElement.classList.contains('dark')
  const c = (name: string) => token(name).slice(1)
  const name = dark ? 'octo-dark' : 'octo-light'
  monaco.editor.defineTheme(name, {
    base: dark ? 'vs-dark' : 'vs',
    inherit: true,
    rules: [
      { token: '', foreground: c('ink') },
      { token: 'comment', foreground: c('ink-4'), fontStyle: 'italic' },
      { token: 'keyword', foreground: c('ink'), fontStyle: 'bold' },
      { token: 'type', foreground: c('blue-fg') },
      { token: 'identifier', foreground: c('ink') },
      { token: 'attribute.name', foreground: c('ink-3') },
      { token: 'string', foreground: c('green-fg') },
      { token: 'number', foreground: c('amber-fg') },
      { token: 'operator', foreground: c('violet-fg') },
      { token: 'keyword.operator', foreground: c('violet-fg') },
      { token: 'delimiter', foreground: c('ink-3') },
    ],
    colors: {
      'editor.background': token('surface'),
      'editor.foreground': token('ink'),
      'editorLineNumber.foreground': token('ink-4'),
      'editorLineNumber.activeForeground': token('ink-2'),
      'editor.lineHighlightBackground': token('sunken'),
      'editor.lineHighlightBorder': token('sunken'),
      'editor.selectionBackground': token('highlight'),
      'editorCursor.foreground': token('ink'),
      'editorIndentGuide.background1': token('border'),
      'editorWidget.background': token('surface'),
      'editorWidget.border': token('border'),
      'editorSuggestWidget.selectedBackground': token('muted'),
      'editorHoverWidget.background': token('surface'),
      'editorError.foreground': token('red-solid'),
      'editorWarning.foreground': token('amber-solid'),
      'editorInfo.foreground': token('blue-solid'),
      'scrollbarSlider.background': token('border') + '99',
    },
  })
  monaco.editor.setTheme(name)
}
