import type { Terminal } from '@xterm/xterm'

/** Saved logs use `\n`; a terminal needs `\r\n` or lines stair-step. */
export function toTerminalText(log: string): string {
  return log.replace(/\r?\n/g, '\r\n')
}

/** The whole buffer (scrollback included) as plain text, trailing blank lines dropped. */
export function bufferText(term: Pick<Terminal, 'buffer'>): string {
  const buffer = term.buffer.active
  const lines: string[] = []
  for (let i = 0; i < buffer.length; i++) {
    const line = buffer.getLine(i)
    if (!line) continue
    // A wrapped row continues the previous line.
    const text = line.translateToString(true)
    if (line.isWrapped && lines.length > 0) lines[lines.length - 1] += text
    else lines.push(text)
  }
  while (lines.length > 0 && lines[lines.length - 1] === '') lines.pop()
  return lines.join('\n') + '\n'
}

/** A file name from a tab title: `scan run_12` → `scan-run_12.log`. */
export function logFileName(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9_.-]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return `${slug || 'terminal'}.log`
}
