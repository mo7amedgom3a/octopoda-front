import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { Loader2 } from 'lucide-react'
import { useState } from 'react'

import { ErrorState } from '@/components/feedback'
import { projectsQuery, useCreateArchitecture } from '@/features/workspace'
import type { TemplateDetailOut } from '@/shared/api/sdk'
import { REGIONS } from '@/shared/lib/regions'
import { Button } from '@/shared/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { useSession } from '@/stores/session.store'

import { useProposeTemplate } from '../api/mutations'

interface Props {
  template: TemplateDetailOut
  open: boolean
  onOpenChange: (open: boolean) => void
}

/**
 * "Use template": a new architecture in the chosen project and region, then a proposal that adds
 * the template's components. The person lands on the proposal review; nothing is applied for them.
 */
export function UseTemplateDialog(props: Props) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent>{props.open && <UseTemplateForm {...props} />}</DialogContent>
    </Dialog>
  )
}

function UseTemplateForm({ template, onOpenChange }: Props) {
  const org = useSession((s) => s.org)
  const navigate = useNavigate()
  const projects = useQuery({ ...projectsQuery(org?.slug ?? ''), enabled: Boolean(org) })
  const live = (projects.data ?? []).filter((p) => !p.archivedAt)
  const [projectId, setProjectId] = useState<string>('')
  const chosen = projectId || live[0]?.id || ''
  const [name, setName] = useState(template.title)
  const [region, setRegion] = useState(
    REGIONS.includes(template.regionDefault) ? template.regionDefault : REGIONS[0]!,
  )
  const create = useCreateArchitecture(chosen)
  const propose = useProposeTemplate()
  const [error, setError] = useState<unknown>(null)
  // If the proposal fails after the architecture exists, a retry reuses it instead of a second one.
  const [created, setCreated] = useState<string | null>(null)
  const busy = create.isPending || propose.isPending

  const submit = async () => {
    setError(null)
    try {
      const architectureId = created ?? (await create.mutateAsync({ name: name.trim(), region })).id
      setCreated(architectureId)
      const proposal = await propose.mutateAsync({ architectureId, template: template.slug })
      onOpenChange(false)
      void navigate({
        to: '/architectures/$architectureId',
        params: { architectureId },
        search: { proposal: proposal.proposalId },
      })
    } catch (err) {
      setError(err)
    }
  }

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault()
        void submit()
      }}
    >
      <DialogHeader>
        <DialogTitle>Use “{template.title}”</DialogTitle>
        <DialogDescription>
          Creates a new architecture and opens a proposal with {template.componentCount} components.
          Review it on the canvas, then accept or reject it.
        </DialogDescription>
      </DialogHeader>
      <div className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="tpl-project">Project</Label>
          <Select
            value={chosen}
            onValueChange={setProjectId}
            disabled={!live.length || created !== null}
          >
            <SelectTrigger id="tpl-project" className="w-full">
              <SelectValue placeholder={projects.isPending ? 'Loading…' : 'No projects yet'} />
            </SelectTrigger>
            <SelectContent>
              {live.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="grid grid-cols-[1fr_auto] gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="tpl-name">Architecture name</Label>
            <Input
              id="tpl-name"
              required
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="tpl-region">Region</Label>
            <Select value={region} onValueChange={setRegion}>
              <SelectTrigger id="tpl-region" className="w-44 font-mono">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {REGIONS.map((r) => (
                  <SelectItem key={r} value={r} className="font-mono">
                    {r}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        {region !== template.regionDefault && (
          <p className="text-ink-3 text-xs">
            The template was costed in <span className="font-mono">{template.regionDefault}</span>;
            the new architecture is re-estimated for <span className="font-mono">{region}</span>.
          </p>
        )}
        {error != null && <ErrorState error={error} compact />}
      </div>
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
          Cancel
        </Button>
        <Button type="submit" disabled={busy || !chosen || !name.trim()}>
          {busy && <Loader2 className="animate-spin" />} Create and review
        </Button>
      </DialogFooter>
    </form>
  )
}
