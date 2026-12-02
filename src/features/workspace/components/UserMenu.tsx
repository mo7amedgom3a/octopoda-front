import { useQueryClient } from '@tanstack/react-query'
import { LogOut, Monitor, Moon, Sun } from 'lucide-react'

import { clearEtagCache } from '@/shared/api/etag'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/ui/dropdown-menu'
import { useSession } from '@/stores/session.store'
import { type ThemePref, useUiPrefs } from '@/stores/ui-prefs.store'

export function UserMenu() {
  const email = useSession((s) => s.email)
  const role = useSession((s) => s.role)
  const signOut = useSession((s) => s.signOut)
  const theme = useUiPrefs((s) => s.theme)
  const setTheme = useUiPrefs((s) => s.setTheme)
  const qc = useQueryClient()
  if (!email) return null
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="bg-muted text-2xs text-ink-2 grid size-7 place-items-center rounded-full border font-semibold uppercase"
        aria-label="Account"
      >
        {email[0]}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-56">
        <DropdownMenuLabel className="font-normal">
          <div className="truncate text-sm">{email}</div>
          {role && <div className="text-ink-3 text-xs capitalize">{role}</div>}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuRadioGroup value={theme} onValueChange={(v) => setTheme(v as ThemePref)}>
          <DropdownMenuRadioItem value="light">
            <Sun className="size-3.5" /> Light
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="dark">
            <Moon className="size-3.5" /> Dark
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="system">
            <Monitor className="size-3.5" /> System
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={() => {
            signOut()
            clearEtagCache()
            qc.clear()
          }}
        >
          <LogOut className="size-3.5" /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
