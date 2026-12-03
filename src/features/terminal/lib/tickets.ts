import { isApiError } from '@/shared/api/errors'
import {
  createRunTerminalTicketV1RunsRunTerminalTicketPost,
  createToolCallTerminalTicketV1AgentRunsRunToolCallsCallTerminalTicketPost,
  getRunV1AgentRunsRunGet,
  getArtifactV1RunsRunArtifactsNameGet,
  createTerminalTicketV1WorkspacesWorkspaceTerminalTicketPost,
  unwrap,
} from '@/shared/api/sdk'

import type { TerminalSource } from './dock'
import type { TerminalTicket } from './terminal-socket'

/** A fresh single-use ticket for a tab's source (every connection attempt mints one). */
export async function ticketFor(source: TerminalSource): Promise<TerminalTicket> {
  const ticket = await mint(source)
  return {
    ticket: ticket.ticket,
    path: ticket.path,
    url: ticket.url ?? null,
    protocol: ticket.protocol,
  }
}

function mint(source: TerminalSource) {
  switch (source.kind) {
    case 'scan':
      return unwrap(
        createRunTerminalTicketV1RunsRunTerminalTicketPost({
          path: { run: source.runId },
          throwOnError: true,
        }),
      )
    case 'check':
      // Read-only: the node never forwards this connection's input.
      return unwrap(
        createToolCallTerminalTicketV1AgentRunsRunToolCallsCallTerminalTicketPost({
          path: { run: source.runId, call: source.toolCallId },
          throwOnError: true,
        }),
      )
    case 'shell':
      return unwrap(
        createTerminalTicketV1WorkspacesWorkspaceTerminalTicketPost({
          path: { workspace: source.workspaceId },
          throwOnError: true,
        }),
      )
  }
}

/** The artifact a finished scan keeps of its shell session (redacted, capped). */
export const SCAN_LOG = 'terminal.log'

/** A scan's saved shell output, or null when the run kept none (older runs, or still running). */
export async function scanLog(runId: string): Promise<string | null> {
  try {
    const result = (await getArtifactV1RunsRunArtifactsNameGet({
      path: { run: runId, name: SCAN_LOG },
      parseAs: 'text',
      responseStyle: 'fields',
      throwOnError: true,
    })) as unknown as { data: string }
    return result.data
  } catch (error) {
    if (isApiError(error) && error.isNotFound) return null
    throw error
  }
}

/** The session an agent's sandbox check kept (`logTail` on its stored result), or null. */
export async function checkLog(runId: string, toolCallId: string): Promise<string | null> {
  const run = await unwrap(getRunV1AgentRunsRunGet({ path: { run: runId }, throwOnError: true }))
  const call = run.toolCalls?.find((item) => item.id === toolCallId)
  return logTailOf(call?.result)
}

/** `logTail` out of a sandbox tool's result (stored row or stream frame); null when absent. */
export function logTailOf(result: unknown): string | null {
  if (!result || typeof result !== 'object') return null
  const tail = (result as { logTail?: unknown }).logTail
  return typeof tail === 'string' && tail.length > 0 ? tail : null
}

/** Saved output to fall back to when a tab's live shell is gone (shells keep none). */
export function replayFor(source: TerminalSource): (() => Promise<string | null>) | undefined {
  if (source.kind === 'scan') return () => scanLog(source.runId)
  if (source.kind === 'check') return () => checkLog(source.runId, source.toolCallId)
  return undefined
}
