import { createFileRoute, notFound } from '@tanstack/react-router'

import { DesignReference } from '@/features/design-reference'

export const Route = createFileRoute('/design')({
  beforeLoad: () => {
    if (!import.meta.env.DEV) throw notFound()
  },
  component: () => (
    <div className="h-full overflow-auto">
      <DesignReference />
    </div>
  ),
})
