import type { TemplateCategory } from '@/shared/api/sdk'

export const CATEGORY_LABEL: Record<TemplateCategory, string> = {
  containers: 'Containers',
  serverless: 'Serverless',
  web: 'Web apps',
  data: 'Data',
  ai: 'AI / ML',
  networking: 'Networking',
  security: 'Security',
}

export const CATEGORIES = Object.keys(CATEGORY_LABEL) as TemplateCategory[]
