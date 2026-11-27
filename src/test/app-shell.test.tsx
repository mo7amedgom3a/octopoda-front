import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'

import { ApiStatus } from '@/components/layout/ApiStatus'

describe('ApiStatus', () => {
  it('shows a pending status before the health check resolves', () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise(() => {})),
    )
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ApiStatus />
      </QueryClientProvider>,
    )
    expect(screen.getByRole('status')).toHaveTextContent('Checking API')
  })
})
