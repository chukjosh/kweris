# Contributing to Kweris

Thanks for taking a look. Kweris is deliberately small in scope - the goal
is to be excellent at one thing (chat + artifacts + safe browser
automation) rather than to match every feature in LibreChat or Open WebUI.
Keep that in mind when proposing additions: the bar for a new feature is
"does this strengthen the core loop," not "is this a nice-to-have."

## Getting set up

```bash
git clone https://github.com/<you>/kweris.git
cd kweris
npm install
npm run dev
```

That's it - no native build step (the SQLite layer uses Node's built-in
`node:sqlite`, not a compiled native module), no separate database service
to start, no Docker required for local dev.

Open http://localhost:3000, add a provider API key in Settings, and you're
running.

To try the browser-automation side, load `extension/` as an unpacked
extension in `chrome://extensions` (Developer Mode → Load unpacked).

## Before you open a PR

- `npx tsc --noEmit` - must pass with no errors
- `npm run build` - must complete cleanly
- `npm run lint` - fix anything it flags

CI runs all three on every PR; a red check means it won't get reviewed
until it's green.

## Code style

- TypeScript everywhere in `src/`; the extension is plain JS (no build
  step, keep it that way - it needs to load unpacked with zero tooling).
- Keep components small and colocated by feature
  (`components/chat`, `components/workspace`, `components/agent`).
- Comments should explain *why*, not *what* - especially around the
  agent-safety code (confirmation gating, allowlist enforcement, the
  cycle cap) and the streaming artifact parser, where the reasoning isn't
  obvious from the code alone.

## Areas we especially welcome help with

- **Agent safety UX** - clearer confirmation dialogs, better allowlist
  management, smarter failure messages when a domain is blocked.
- **Artifact types** - more renderers (currently html/react/svg/markdown/
  mermaid/chart), better error states.
- **Provider coverage** - new entries in `src/lib/providers.ts` plus the
  matching case in `/api/chat/route.ts`.
- **Skills/tools** - the registry (`skills` table, `/api/skills`) exists;
  richer skill definitions (tool bindings, not just prompt fragments) are
  open territory.

## Areas we're intentionally *not* trying to build

Please check before spending time on a large PR in these areas - they're
out of scope by design (see the README for why):

- Multi-user auth, SSO, roles/permissions
- RAG / vector search / knowledge bases
- Admin dashboards
- A hosted, multi-tenant deployment mode

If you think one of these genuinely belongs, open an issue to discuss
before writing code.

## Reporting bugs / requesting features

Use the issue templates. For anything security-related, see
[SECURITY.md](./SECURITY.md) instead of opening a public issue.

## Commit / PR conventions

- Small, focused PRs review faster than large ones.
- Reference the issue you're addressing if there is one.
- Describe *why* the change is needed, not just what changed - the diff
  already shows what changed.
