import Markdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'

import { cn } from '@/shared/lib/utils'

/** Links leave the app; `rel` and `noopener` keep the new tab isolated. */
const COMPONENTS: Components = {
  a: ({ href, title, children }) => (
    <a href={href} title={title} target="_blank" rel="noreferrer noopener">
      {children}
    </a>
  ),
}

/**
 * Agent and PR-comment markdown (FE-07, reused by FE-11). Raw HTML is skipped and images are
 * dropped, so agent text can never load a remote tracker or inject markup; links are the only
 * interactive element. Styling comes from the tokens, not from a prose plugin.
 */
export function MarkdownText({
  text,
  className,
}: {
  text: string
  className?: string
}) {
  return (
    <div
      className={cn(
        'text-ink max-w-none break-words',
        'leading-6',
        '[&_p]:my-2 [&_p:first-child]:mt-0 [&_p:last-child]:mb-0',
        '[&_strong]:text-ink [&_strong]:font-semibold',
        '[&_em]:italic',
        '[&_a]:text-ink [&_a]:underline [&_a]:underline-offset-2 [&_a:hover]:text-ink-2',
        '[&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-5',
        '[&_li]:my-0.5 [&_li>p]:my-0',
        '[&_code]:bg-sunken [&_code]:rounded-sm [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-xs',
        '[&_pre]:bg-sunken [&_pre]:my-2 [&_pre]:overflow-auto [&_pre]:rounded-lg [&_pre]:border [&_pre]:p-3',
        '[&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_pre_code]:text-xs [&_pre_code]:leading-5',
        '[&_h1]:mt-4 [&_h1]:mb-2 [&_h1]:text-md [&_h1]:font-semibold',
        '[&_h2]:mt-4 [&_h2]:mb-2 [&_h2]:text-md [&_h2]:font-semibold',
        '[&_h3]:mt-3 [&_h3]:mb-1 [&_h3]:font-semibold',
        '[&_h4]:mt-3 [&_h4]:mb-1 [&_h4]:font-semibold',
        '[&_blockquote]:border-border [&_blockquote]:text-ink-2 [&_blockquote]:my-2 [&_blockquote]:border-l-2 [&_blockquote]:pl-3',
        '[&_hr]:border-border [&_hr]:my-4',
        '[&_table]:my-2 [&_table]:w-full [&_table]:text-xs',
        '[&_th]:border-border [&_th]:border-b [&_th]:px-2 [&_th]:py-1 [&_th]:text-left [&_th]:font-medium',
        '[&_td]:border-border [&_td]:border-b [&_td]:px-2 [&_td]:py-1 [&_td]:align-top',
        className,
      )}
    >
      <Markdown
        remarkPlugins={[remarkGfm]}
        components={COMPONENTS}
        skipHtml
        disallowedElements={['img']}
      >
        {text}
      </Markdown>
    </div>
  )
}
