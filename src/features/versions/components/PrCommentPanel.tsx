import { Check, Copy } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { ErrorState, ListSkeleton } from '@/components/feedback'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'
import { MarkdownText } from '@/shared/ui/markdown'

import type { Version } from '../types'

type View = 'rendered' | 'markdown'

/** The PR comment between two versions, as reviewers would see it, with its markdown to copy. */
export function PrCommentPanel({
  markdown,
  loading,
  error,
  onRetry,
  from,
  to,
}: {
  markdown: string | undefined
  loading: boolean
  error: unknown
  onRetry: () => void
  from: Version | null
  to: Version | null
}) {
  const [view, setView] = useState<View>('rendered')
  const [copied, setCopied] = useState(false)

  const copy = () => {
    if (!markdown) return
    void navigator.clipboard.writeText(markdown).then(
      () => {
        setCopied(true)
        toast.success('PR comment copied as markdown.')
        window.setTimeout(() => setCopied(false), 1500)
      },
      () => toast.error('Could not copy: the browser refused clipboard access.'),
    )
  }

  return (
    <section className="bg-surface rounded-lg border p-3" data-testid="pr-comment">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-sm font-medium">PR comment</h2>
        {from && to && (
          <span className="text-2xs text-ink-3">
            {from.label} → {to.label}
          </span>
        )}
        {markdown && (
          <div className="ml-auto flex items-center gap-1">
            <div className="flex rounded-md border p-0.5" role="group" aria-label="Comment view">
              {(['rendered', 'markdown'] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={view === option}
                  onClick={() => setView(option)}
                  className={cn(
                    'text-2xs rounded px-2 py-0.5 capitalize',
                    view === option ? 'bg-muted text-ink font-medium' : 'text-ink-3',
                  )}
                >
                  {option}
                </button>
              ))}
            </div>
            <Button variant="outline" size="xs" onClick={copy}>
              {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
              Copy markdown
            </Button>
          </div>
        )}
      </div>

      {!from || !to || from.seq >= to.seq ? (
        <p className="text-ink-3 mt-2 text-xs">
          Pick an older base version to preview the comment a pull request would carry.
        </p>
      ) : error ? (
        <div className="mt-2">
          <ErrorState error={error} onRetry={onRetry} />
        </div>
      ) : loading || markdown === undefined ? (
        <div className="mt-2">
          <ListSkeleton rows={4} />
        </div>
      ) : view === 'rendered' ? (
        <div className="mt-3 max-h-[28rem] overflow-auto text-sm">
          <MarkdownText text={markdown} />
        </div>
      ) : (
        <pre
          className="bg-muted text-2xs mt-3 max-h-[28rem] overflow-auto rounded-md p-2 font-mono whitespace-pre-wrap"
          data-testid="pr-comment-markdown"
        >
          {markdown}
        </pre>
      )}
    </section>
  )
}
