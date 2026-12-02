/** Remembers the last chat per architecture on this browser (there is no list-sessions endpoint). */
const PREFIX = 'octopoda-agent:'

function key(arcId: string) {
  return `${PREFIX}${arcId}`
}

export function readLastSession(arcId: string): string | null {
  try {
    const value = localStorage.getItem(key(arcId))
    return value && value.startsWith('ses_') ? value : null
  } catch {
    return null
  }
}

export function rememberLastSession(arcId: string, sessionId: string): void {
  try {
    localStorage.setItem(key(arcId), sessionId)
  } catch {
    // Private mode: the chat still works for this tab.
  }
}

export function forgetLastSession(arcId: string): void {
  try {
    localStorage.removeItem(key(arcId))
  } catch {
    // ignore
  }
}
