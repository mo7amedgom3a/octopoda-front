import { createFileRoute } from '@tanstack/react-router'

import { TemplateDetail } from '@/features/templates'

export const Route = createFileRoute('/templates/$slug')({
  component: function TemplateRoute() {
    const { slug } = Route.useParams()
    return <TemplateDetail key={slug} slug={slug} />
  },
})
