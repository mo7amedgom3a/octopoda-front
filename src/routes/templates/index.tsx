import { createFileRoute } from '@tanstack/react-router'

import { TemplatesGallery } from '@/features/templates'

export const Route = createFileRoute('/templates/')({ component: TemplatesGallery })
