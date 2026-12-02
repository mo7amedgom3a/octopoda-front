import { useEffect, useMemo } from 'react'

import { readLastSession, rememberLastSession } from '../lib/session-storage'
import { useAgentStore } from '../store'

/**
 * Which chat this architecture is showing: `?session=` wins (a shared link), then the last chat
 * opened on this browser. The stored value is returned synchronously so a reload does not flash the
 * empty state.
 *
 * `forgotten` is the one veto: after "New chat" or a 404, the old id still sits in the URL for a
 * render, and it must not be re-adopted. A different `?session=` (a fresh link) is adopted normally.
 */
export function useAgentSession(arcId: string, sessionParam?: string) {
  const active = useAgentStore((s) => s.activeByArch[arcId])
  const forgotten = useAgentStore((s) => s.forgotten[arcId])
  const setActive = useAgentStore((s) => s.setActive)
  const stored = useMemo(() => readLastSession(arcId), [arcId])

  const wanted = sessionParam && sessionParam !== forgotten ? sessionParam : undefined
  const adoptable = wanted ?? (forgotten ? undefined : (stored ?? undefined))

  useEffect(() => {
    if (wanted) {
      if (active !== wanted) setActive(arcId, wanted)
      rememberLastSession(arcId, wanted)
      return
    }
    if (!active && adoptable) setActive(arcId, adoptable)
  }, [arcId, wanted, adoptable, active, setActive])

  return active ?? adoptable
}
