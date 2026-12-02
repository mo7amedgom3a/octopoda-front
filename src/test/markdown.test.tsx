import { render, screen } from '@testing-library/react'

import { MarkdownText } from '@/shared/ui/markdown'

describe('MarkdownText', () => {
  it('renders the agent formatting the studio relies on', () => {
    render(
      <MarkdownText
        text={'**Fixed** the bucket\n\n- one\n- two\n\n| a | b |\n| - | - |\n| 1 | 2 |\n\nUse `retention`.'}
      />,
    )
    expect(screen.getByText('Fixed').tagName).toBe('STRONG')
    expect(screen.getAllByRole('listitem')).toHaveLength(2)
    expect(screen.getByRole('table')).toBeInTheDocument()
    expect(screen.getByText('retention').tagName).toBe('CODE')
  })

  it('never renders raw HTML or images from an agent', () => {
    const { container } = render(
      <MarkdownText text={'Hello <script>alert(1)</script> and <img src="https://tracker/x.png" />'} />,
    )
    expect(container.querySelector('script')).toBeNull()
    expect(container.querySelector('img')).toBeNull()
  })

  it('opens links in a new tab and drops unsafe protocols', () => {
    render(<MarkdownText text={'[guide](https://example.com/a) [bad](javascript:alert(1))'} />)
    const guide = screen.getByRole('link', { name: 'guide' })
    expect(guide).toHaveAttribute('href', 'https://example.com/a')
    expect(guide).toHaveAttribute('target', '_blank')
    expect(guide).toHaveAttribute('rel', 'noreferrer noopener')
    const bad = screen.getByText('bad').closest('a')
    expect(bad?.getAttribute('href') ?? '').not.toMatch(/^javascript:/i)
  })
})
