import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { NodeHandles } from '@/canvas/nodes/NodeHandles'

vi.mock('@xyflow/react', () => ({
  Handle: ({
    id,
    type,
    position,
    isConnectable,
  }: {
    id: string
    type: string
    position: string
    isConnectable: boolean
  }) => (
    <div
      data-testid={`handle-${id}`}
      data-type={type}
      data-position={position}
      data-connectable={String(isConnectable)}
    />
  ),
  Position: { Top: 'top', Right: 'right', Bottom: 'bottom', Left: 'left' },
}))

describe('NodeHandles', () => {
  it('puts a connectable handle on every side', () => {
    render(<NodeHandles isConnectable />)
    for (const side of ['top', 'right', 'bottom', 'left']) {
      const handle = screen.getByTestId(`handle-${side}`)
      expect(handle).toHaveAttribute('data-position', side)
      // Loose mode: every handle starts and ends connections.
      expect(handle).toHaveAttribute('data-type', 'source')
      expect(handle).toHaveAttribute('data-connectable', 'true')
    }
  })
})
