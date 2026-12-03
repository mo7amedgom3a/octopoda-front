import { createFileRoute } from '@tanstack/react-router'

/**
 * The Terminal page. The studio layout renders the terminal dock at full height here (see the
 * parent route), so this route itself renders nothing and open shells survive the navigation.
 */
export const Route = createFileRoute('/architectures/$architectureId/terminal')({
  component: () => null,
})
