import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { Check, ChevronsUpDown, Plus } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { errorMessage } from '@/components/feedback'
import { Button } from '@/shared/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/ui/dropdown-menu'
import { useSession } from '@/stores/session.store'

import { useCreateOrg } from '../api/mutations'
import { NameDialog } from './NameDialog'

/** Org switcher from `/me` memberships (there is no list-orgs endpoint). */
export function OrgSwitcher() {
  const org = useSession((s) => s.org)
  const me = useSession((s) => s.me)
  const switchOrg = useSession((s) => s.switchOrg)
  const qc = useQueryClient()
  const navigate = useNavigate()
  const createOrg = useCreateOrg()
  const [creating, setCreating] = useState(false)

  const go = async (slug: string) => {
    try {
      await switchOrg(slug)
      qc.clear()
      await navigate({ to: '/' })
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  if (!org) return null
  const memberships = me?.memberships ?? []
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="sm" className="text-ink gap-1.5 px-2 font-medium">
            {org.name}
            <ChevronsUpDown className="text-ink-3 size-3.5" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="min-w-56">
          <DropdownMenuLabel className="text-2xs text-ink-3 font-medium tracking-[0.3px] uppercase">
            Organizations
          </DropdownMenuLabel>
          {memberships.map((m) => (
            <DropdownMenuItem key={m.organization.id} onSelect={() => void go(m.organization.slug)}>
              <span className="flex-1 truncate">{m.organization.name}</span>
              <span className="text-2xs text-ink-3">{m.role}</span>
              {m.organization.id === org.id && <Check className="size-3.5" />}
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setCreating(true)}>
            <Plus className="size-3.5" /> New organization
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <NameDialog
        open={creating}
        onOpenChange={setCreating}
        title="New organization"
        description="You'll be its owner."
        submitLabel="Create organization"
        onSubmit={async (name) => {
          const created = await createOrg.mutateAsync({ name })
          await go(created.organization.slug)
        }}
      />
    </>
  )
}
