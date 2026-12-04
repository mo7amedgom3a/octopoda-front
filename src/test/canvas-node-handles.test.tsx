import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { NodeHandles } from '@/canvas/nodes/NodeHandles'

vi.mock('@xyflow/react', () => ({
  Handle: ({
    type,
    position,
    isConnectable,
  }: {
    type: string
    position: string
    isConnectable: boolean
  }) => (
    <div
      data-testid={`handle-${type}`}
      data-position={position}
      data-connectable={String(isConnectable)}
    />
  ),
  Position: { Left: 'left', Right: 'right' },
}))

describe('NodeHandles', () => {
  it('renders source and target handles with the requested connection setting', () => {
    render(<NodeHandles isConnectable />)

    expect(screen.getByTestId('handle-target')).toHaveAttribute(
      'data-position',
      'left',
    )
    expect(screen.getByTestId('handle-source')).toHaveAttribute(
      'data-position',
      'right',
    )
    expect(screen.getByTestId('handle-target')).toHaveAttribute(
      'data-connectable',
      'true',
    )
  })
})
