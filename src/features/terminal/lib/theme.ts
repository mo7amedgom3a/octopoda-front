import type { ITheme } from '@xterm/xterm'

/** xterm theme slot → `--term-*` token (styles.css). */
const SLOTS: Partial<Record<keyof ITheme, string>> = {
  background: 'bg',
  foreground: 'fg',
  cursor: 'cursor',
  selectionBackground: 'selection',
  black: 'black',
  red: 'red',
  green: 'green',
  yellow: 'yellow',
  blue: 'blue',
  magenta: 'magenta',
  cyan: 'cyan',
  white: 'white',
  brightBlack: 'bright-black',
  brightRed: 'bright-red',
  brightGreen: 'bright-green',
  brightYellow: 'bright-yellow',
  brightBlue: 'bright-blue',
  brightMagenta: 'bright-magenta',
  brightCyan: 'bright-cyan',
  brightWhite: 'bright-white',
}

/** Fallbacks match the tokens, for tests and for a page without the stylesheet. */
const FALLBACK: ITheme = {
  background: '#121110',
  foreground: '#e8e4de',
  cursor: '#f0b35b',
  selectionBackground: '#3a3630',
}

/** The terminal theme from the design tokens (xterm needs concrete colors, not CSS vars). */
export function terminalTheme(root: Element = document.documentElement): ITheme {
  const style = getComputedStyle(root)
  const theme: ITheme = { ...FALLBACK }
  for (const [slot, token] of Object.entries(SLOTS)) {
    const value = style.getPropertyValue(`--term-${token}`).trim()
    if (value) (theme as Record<string, string>)[slot] = value
  }
  return theme
}
