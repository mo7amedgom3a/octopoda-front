import { Bot } from 'lucide-react'

import { EmptyState } from '@/components/feedback'
import { Button } from '@/shared/ui/button'

const SUGGESTIONS = [
  'Make this production-ready',
  'What does this cost?',
  'Add a dead-letter queue',
] as const

/** Before the first message: what the agent does, and three things to ask (README §9). */
export function ChatEmpty({
  canUse,
  onSuggestion,
}: {
  canUse: boolean
  onSuggestion: (text: string) => void
}) {
  return (
    <EmptyState
      icon={Bot}
      title={canUse ? 'Ask the agent about this architecture' : 'No chat yet'}
      description={
        canUse
          ? 'It answers questions and prepares changes as a proposal. Nothing is applied until you accept it.'
          : 'A chat appears here once an engineer starts one.'
      }
      className="py-12"
      action={
        canUse ? (
          <div className="flex flex-wrap justify-center gap-2">
            {SUGGESTIONS.map((suggestion) => (
              <Button
                key={suggestion}
                variant="outline"
                size="sm"
                onClick={() => onSuggestion(suggestion)}
              >
                {suggestion}
              </Button>
            ))}
          </div>
        ) : undefined
      }
    />
  )
}
