# Octopoda Studio (frontend)

React 19 + TypeScript + Vite, TanStack Router/Query, Zustand, Tailwind v4, React Flow + ELK,
Monaco, xterm.js.

**Implemented (1 Dec 2026):** dev sign-in → projects → architectures → canvas (graph store, realtime,
optimistic change sets, evidence badges) → `.octo` editor → inspector/record → proposals → Terraform
import → agent chat (streamed runs, proposal card, question with sources) → evidence (scans,
findings, waivers, one-click fixes, cost + what-if). FE-09/11/12/13/14/15/16 remain.

**Agent chat (FE-07):** `src/features/agent/` owns the stream: a zod contract for the `agent.*`
frames, a pure reducer (`lib/stream.ts`), a Zustand store of live runs, and the `/agent` page +
studio panel tab. Server state (transcript, runs, catalog) is TanStack Query; a finished run
refetches the transcript and drops its live copy. Replies render through `shared/ui/markdown.tsx`
(no raw HTML, no images). `/agent?session=ses_…` makes a chat shareable; the last chat per
architecture is remembered in `localStorage`.

**Evidence (FE-08):** `src/features/evidence/` owns `/evidence`: findings cursor-paged and filtered
by severity, a finding sheet with waive/revoke and fix→proposal, live scan progress (no polling;
`job.progress` / `run.finished` invalidate the queries), artifacts, the stored cost estimate and a
what-if profile. The canvas badges come from `services/evidence-badges.ts` (latest findings + the
latest estimate folded per component), so `GET /view` stays unchanged.

## Run

```bash
pnpm install
cp .env.example .env.local     # VITE_API_URL=http://localhost:8000
pnpm dev                       # http://localhost:5173 (backend: docker compose up in octopoda-backend)
```

| Script | |
| --- | --- |
| `pnpm typecheck` / `lint` / `test` / `build` | Quality gates |
| `pnpm gen:api` | Generate typed client + Zod schemas + TanStack Query helpers from the backend OpenAPI into `src/shared/api/generated` (backend must be running, or set `OPENAPI_URL`) |
| `pnpm dlx shadcn@latest add button` | Add shadcn components (into `src/shared/ui`) |

## Architecture

```
src/
├─ app/          entry wiring: providers, router, global styles (routeTree.gen.ts is generated)
├─ routes/       thin file-based routes; they compose features and hold no logic
├─ features/<f>/ vertical slices: components/ hooks/ services/ api/ store/ schemas/ + index.ts (public API)
├─ sdui/         server-driven UI engine: view-model schema, renderer registry, path bindings, JSON-Schema forms, actions
├─ canvas/       shared React Flow engine: container/resource/hybrid nodes, edges, handles, ELK layout (worker), collisions
├─ stores/       global Zustand: graph replica (graph · pending-ops · selection slices), session, ui-prefs
├─ services/     cross-feature services: change sets (optimistic + rebase), realtime (WS), layout sync
├─ components/   composed app components (layout shell, feedback)
└─ shared/       api (http/ws/query clients, generated/), ui (shadcn), lib, hooks, config (validated env), types
```

**Data flow:** component → hook → service → api → `shared/api`. Server state lives in TanStack Query.
Client and graph state lives in Zustand slices, read through selectors.

**Server-driven UI:** the backend (`ui_schema` module) sends component view models with
`ui` / `resource` / `parent` / `children` / `version` and form schemas. `sdui/` renders them through
the registry, and actions turn UI events into change-set ops.

**Rule (ESLint):** import a feature only through `@/features/<name>`, never its internals.
