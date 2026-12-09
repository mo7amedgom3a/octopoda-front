import { useQuery } from '@tanstack/react-query'
import { GitBranch, Loader2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'

import { isApiError } from '@/shared/api/errors'
import type { AppModulesGitIntegrationApiSchemasConnectIn } from '@/shared/api/sdk'
import { usePermission } from '@/shared/auth/permissions'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'
import { useSession } from '@/stores/session.store'

import { installationsQuery, installationReposQuery, sourcesQuery } from '../api/queries'
import { useBindRepository, useConnectUrl, useStartOnboarding } from '../api/mutations'

/** "infra/prod, modules" → ["infra/prod", "modules"]; empty → the root. */
function splitList(value: string): string[] {
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
}

export function ConnectPanel({ architectureId }: { architectureId: string }) {
  const org = useSession((s) => s.org)
  const canBind = usePermission('bind-repo')
  const orgSlug = org?.slug ?? ''
  // A GitHub setup redirect lands back on the studio with ?installation=…: start there.
  const installed = useMemo(
    () => new URLSearchParams(window.location.search).get('installation'),
    [],
  )
  const [provider, setProvider] = useState<'github' | 'mock'>('github')
  const [installation, setInstallation] = useState<string | null>(installed)
  const [repository, setRepository] = useState<string>('')
  const [rootPath, setRootPath] = useState('.')
  const [rootPaths, setRootPaths] = useState('')
  const [branches, setBranches] = useState('main')

  const sources = useQuery(sourcesQuery())
  const githubConfigured = sources.data?.githubConfigured ?? false
  const installations = useQuery({ ...installationsQuery(orgSlug), enabled: Boolean(orgSlug) })
  const repositories = useQuery(installationReposQuery(orgSlug, installation))

  const connectUrl = useConnectUrl(architectureId)
  const bind = useBindRepository(architectureId)
  const onboard = useStartOnboarding(architectureId)

  const greeted = useRef(false)
  useEffect(() => {
    if (!installed || greeted.current) return
    greeted.current = true
    toast.success('GitHub installed — choose a repository')
  }, [installed])

  const mockRepos = useMemo(() => sources.data?.providers.mock ?? [], [sources.data])
  const githubRepos = repositories.data ?? []
  const chosen =
    provider === 'github' ? githubRepos.find((r) => r.fullName === repository) : undefined

  const onInstall = () => {
    connectUrl.mutate(undefined, {
      onSuccess: (data) => {
        window.location.assign(data.url)
      },
      onError: (error) =>
        toast.error(isApiError(error) ? error.message : 'The GitHub App is not configured'),
    })
  }

  const onBind = () => {
    if (!repository) {
      toast.error('Choose a repository first')
      return
    }
    const body: AppModulesGitIntegrationApiSchemasConnectIn = {
      provider,
      fullName: repository,
      branch: chosen?.defaultBranch ?? branches.split(',')[0]?.trim() ?? 'main',
      rootPath: rootPath.trim() || '.',
      rootPaths: splitList(rootPaths),
      branches: splitList(branches),
      installation: provider === 'github' ? (installation ?? undefined) : undefined,
    }
    bind.mutate(body, {
      onSuccess: () => {
        toast.success('Repository bound', {
          description: 'Onboarding it: reading and assessing the repository.',
        })
        // Right after binding, understand the repository (import or design, then assess).
        onboard.mutate(undefined, {
          onError: (error) =>
            toast.error(isApiError(error) ? error.message : 'Could not start the onboarding'),
        })
      },
      onError: (error) =>
        toast.error(isApiError(error) ? error.message : 'Could not bind the repository'),
    })
  }

  if (!canBind) {
    return (
      <section className="border-border-subtle rounded-lg border p-6 text-sm">
        <p className="font-medium">No repository is bound to this architecture.</p>
        <p className="text-ink-3 mt-1">An admin connects one in the settings.</p>
      </section>
    )
  }

  return (
    <section className="border-border-subtle rounded-lg border p-4" data-testid="git-connect">
      <h2 className="flex items-center gap-2 font-medium">
        <GitBranch className="size-4" /> Connect a repository
      </h2>
      <p className="text-ink-3 mt-1 text-sm">
        Install the Octopoda GitHub App, pick the repositories it may read, then bind one here.
      </p>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="git-provider">Provider</Label>
          <Select
            value={provider}
            onValueChange={(value) => setProvider(value as 'github' | 'mock')}
          >
            <SelectTrigger id="git-provider">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="github" disabled={!githubConfigured}>
                GitHub (App)
              </SelectItem>
              <SelectItem value="mock">Mock fixtures</SelectItem>
            </SelectContent>
          </Select>
          {!githubConfigured && (
            <p className="text-ink-3 text-2xs">
              The GitHub App is not configured on this deployment (`GITHUB_ENABLED`).
            </p>
          )}
        </div>

        {provider === 'github' ? (
          <div className="space-y-1">
            <Label htmlFor="git-installation">Installation</Label>
            <Select value={installation ?? ''} onValueChange={setInstallation}>
              <SelectTrigger id="git-installation">
                <SelectValue placeholder="Choose an installation" />
              </SelectTrigger>
              <SelectContent>
                {(installations.data ?? []).map((item) => (
                  <SelectItem key={item.id} value={item.id}>
                    {item.account} ({item.status})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              size="xs"
              variant="outline"
              onClick={onInstall}
              disabled={connectUrl.isPending || !githubConfigured}
            >
              {connectUrl.isPending && <Loader2 className="mr-1 size-3 animate-spin" />}
              Install / manage repositories
            </Button>
          </div>
        ) : (
          <div className="space-y-1">
            <Label htmlFor="git-repository">Fixture repository</Label>
            <Select value={repository} onValueChange={setRepository}>
              <SelectTrigger id="git-repository">
                <SelectValue placeholder="octopoda-examples/…" />
              </SelectTrigger>
              <SelectContent>
                {mockRepos.map((name) => (
                  <SelectItem key={name} value={name}>
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        {provider === 'github' && (
          <div className="space-y-1 sm:col-span-2">
            <Label htmlFor="git-repository">Repository</Label>
            <Select value={repository} onValueChange={setRepository} disabled={!installation}>
              <SelectTrigger id="git-repository">
                <SelectValue
                  placeholder={
                    installation ? 'Choose a repository' : 'Choose an installation first'
                  }
                />
              </SelectTrigger>
              <SelectContent>
                {githubRepos.map((item) => (
                  <SelectItem key={item.fullName} value={item.fullName}>
                    {item.fullName}
                    {item.private ? ' · private' : ''}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        <div className="space-y-1">
          <Label htmlFor="git-root">Terraform root</Label>
          <Input
            id="git-root"
            value={rootPath}
            onChange={(event) => setRootPath(event.target.value)}
            placeholder="."
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="git-folders">Watched folders</Label>
          <Input
            id="git-folders"
            value={rootPaths}
            onChange={(event) => setRootPaths(event.target.value)}
            placeholder="empty = the root"
          />
        </div>
        <div className="space-y-1 sm:col-span-2">
          <Label htmlFor="git-branches">Watched branches (globs allowed)</Label>
          <Input
            id="git-branches"
            value={branches}
            onChange={(event) => setBranches(event.target.value)}
            placeholder="main, release/*"
          />
        </div>
      </div>

      <div className="mt-4 flex items-center gap-2">
        <Button onClick={onBind} disabled={bind.isPending || !repository}>
          {bind.isPending && <Loader2 className="mr-1 size-4 animate-spin" />}
          Bind repository
        </Button>
        <span className="text-ink-3 text-2xs">
          Binding is an admin action; the App only ever sees the repositories you pick.
        </span>
      </div>
    </section>
  )
}
