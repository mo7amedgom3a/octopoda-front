import { useSearch } from '@tanstack/react-router'

/** `?proposal=` from the canvas route, read from anywhere in the studio. */
export function useOpenProposalId(): string | undefined {
  return useSearch({ strict: false, select: (s) => (s as { proposal?: string }).proposal })
}
