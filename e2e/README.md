# End-to-end specs

Playwright runs the studio against a real backend (`make up` in `octopoda-backend`, API on :8400).

| Command              | Runs                                                                                      | Needs                                                |
| -------------------- | ----------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| `pnpm e2e:ci`        | canvas, `.octo`, proposals, versions, import, export, catalog, templates, MCP, dashboards | the backend stack                                    |
| `pnpm e2e`           | everything                                                                                | also a sandbox node, and a model for the agent specs |
| `pnpm e2e w3-canvas` | one spec                                                                                  |                                                      |
| `pnpm e2e:loop`      | the whole demo loop, and closed, re-opened and re-pulled pull requests                    | the loop stack and a sandbox node                    |

For the loop specs, run `make mvp-loop` in `octopoda-backend`: it starts the loop stack (API on :8401, a
local stand-in for GitHub on :8402, studio on :5181), runs `pnpm e2e:loop` and stops the stack again.
They run one at a time, because the sandbox node allows three scans at once. `mvp-loop.spec.ts` writes
its ids, hashes and pictures to `evidence/`.

Viewer checks use `joinAsViewer` from [`helpers.ts`](helpers.ts): a real viewer token, and proof that
the server refuses that viewer's edit. Never fake a role in the injected session.
