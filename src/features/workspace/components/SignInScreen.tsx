import { useState } from 'react'

import { ErrorState } from '@/components/feedback'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import { useSession } from '@/stores/session.store'

/** Local dev sign-in: a dev token for an email + org (created on first use). */
export function SignInScreen() {
  const signIn = useSession((s) => s.signIn)
  const [email, setEmail] = useState('dev@octopoda.local')
  const [orgSlug, setOrgSlug] = useState('acme')
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)

  return (
    <div className="bg-canvas grid h-full place-items-center p-6">
      <form
        className="bg-surface shadow-1 w-full max-w-sm space-y-6 rounded-lg border p-6"
        onSubmit={async (e) => {
          e.preventDefault()
          setBusy(true)
          setError(null)
          try {
            await signIn(email.trim(), orgSlug.trim())
          } catch (err) {
            setError(err)
          } finally {
            setBusy(false)
          }
        }}
      >
        <div className="space-y-1">
          <h1 className="text-xl font-semibold tracking-[-0.5px]">Sign in to Octopoda</h1>
          <p className="text-ink-3 text-base">Local development sign-in.</p>
        </div>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="org">Organization</Label>
            <Input
              id="org"
              required
              pattern="[a-z0-9][a-z0-9\-]*"
              title="Lowercase letters, numbers and dashes"
              value={orgSlug}
              onChange={(e) => setOrgSlug(e.target.value)}
              className="font-mono"
            />
          </div>
        </div>
        {error !== null && <ErrorState error={error} compact />}
        <Button type="submit" className="w-full" disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>
    </div>
  )
}
