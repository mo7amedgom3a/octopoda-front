import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'

import { ApiStatus } from '@/components/layout/ApiStatus'
import { TooltipProvider } from '@/shared/ui/tooltip'

describe('ApiStatus', () => {
  it('shows a pending status before the health check resolves', () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise(() => {})),
    )
    render(
      <QueryClientProvider client={new QueryClient()}>
        <TooltipProvider>
          <ApiStatus />
        </TooltipProvider>
      </QueryClientProvider>,
    )
    expect(screen.getByRole('status')).toHaveAccessibleName('Checking API…')
    vi.unstubAllGlobals()
  })
})
