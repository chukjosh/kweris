# Security Policy

## How Kweris handles sensitive data

- **AI provider API keys** live only in the browser's `localStorage` and
  are forwarded per-request from the browser straight through
  `/api/chat` to the provider you selected. They are never written to the
  SQLite database, logged, or persisted server-side in any form. See
  `src/app/api/settings/route.ts` for the explicit allowlist that
  prevents a key from ever landing in the `settings` table, even by
  accident in a future change.
- **The SQLite database** (`data/kweris.db`) is a plain file on whatever
  machine you're self-hosting on. It holds conversations, messages,
  artifacts, non-sensitive settings, and skill definitions. Treat it like
  any other local data file — if you self-host on a shared machine, apply
  normal filesystem permissions.
- **The browser extension** only acts on domains you explicitly add to
  its allowlist, checked independently by the extension's own background
  worker (not just the web app's UI), and every action requires an
  explicit approve/deny confirmation before it fires. See the README's
  "Agent safety layer" section for the full model.

## Reporting a vulnerability

Please **do not** open a public GitHub issue for security
vulnerabilities. Instead:

1. Open a [GitHub Security Advisory](../../security/advisories/new) on
   this repository (preferred — keeps the report private until a fix
   ships), or
2. If that's not available to you, email the maintainer directly
   (see the repository's profile for contact info) with a clear
   description and reproduction steps.

We'll acknowledge reports within a reasonable timeframe and credit
reporters in the fix's release notes unless you'd prefer otherwise.

## Known issues

These are tracked, not hidden:

- `xlsx` (SheetJS) has unpatched advisories (prototype pollution, ReDoS)
  with no upstream fix currently published. Avoid feeding it untrusted
  spreadsheet input until that changes.
- `pptxgenjs`'s `image-size` dependency has a DoS advisory, fixable via
  a breaking major-version bump (`npm audit fix --force`) — not applied
  by default to avoid an unreviewed breaking change.

Run `npm audit` yourself before deploying to anything beyond local/
personal use, and check this file for updates.
