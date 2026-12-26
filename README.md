# Kweris

Bring-your-own-key AI that chats, generates artifacts, and can act **inside
your real, logged-in browser** - one confirmed step at a time.

Most self-hosted AI UIs (LibreChat, Open WebUI, etc.) are excellent at
provider-agnostic chat with server-side tools. Kweris leans into something
different: a companion browser extension that lets the model scrape,
click, type, and save files in tabs you're already signed into - gated by
an explicit confirmation dialog and a domain allowlist enforced
independently by the extension itself.

## What's here

- **Next.js 16 / React 19 / Tailwind v4** app in `src/`
- **7 AI providers**: Anthropic, OpenAI, Google Gemini, Mistral, DeepSeek,
  OpenRouter, and local Ollama - one registry (`src/lib/providers.ts`)
  drives both the API route and the settings UI
- **SQLite persistence** - conversations, messages, and artifact version
  history are saved server-side to a plain `data/kweris.db` file, no
  separate database service to run. Uses Node's built-in `node:sqlite`
  (via a Drizzle ORM proxy driver) rather than a native compiled module,
  so `npm install` never needs a C++ toolchain. Real, tracked migrations
  live in `drizzle/` (regenerate with `npx drizzle-kit generate` after
  changing `schema.ts`).
- **Full conversation lifecycle**: new chat, inline rename, real-time
  sidebar search filter, delete, and switch between conversations -
  messages *and* artifacts are both restored when you come back to a past
  conversation, not just the chat text.
- **Keyboard shortcuts**: `Ctrl/Cmd + K` starts a new chat; `Escape`
  closes open modals or the mobile sidebar drawer.
- **Health check endpoint**: `GET /api/health` verifies SQLite
  connectivity and returns `{ status, db, timestamp }` for container and
  self-hosting health checks.
- **Temporary chat**: a ghost-icon toggle next to "New chat" starts a
  session that's never written to the database at all - no conversation
  row, no messages, no artifacts. Everything still streams and renders
  normally, it just doesn't persist or show up in history/export.
- **Export**: per-conversation export as JSON or Markdown (buttons in the
  sidebar), plus a "download all my data" endpoint (`/api/export`) that
  dumps every conversation, message, artifact, and setting as one JSON
  bundle - no lock-in, script against your own data however you like.
- **Skills registry**: define, edit, reorder, and toggle reusable
  instruction snippets in the **Skills** panel; enabled ones are
  automatically appended to the system prompt on every request
  (`src/lib/systemPrompt.ts`, `/api/skills`).

### Sample skills

You can paste any of these into the **Skills** panel:

1. **Browser & Form Automation** - *Guides the model to inspect pages, fill forms, and verify actions safely using the Kweris extension.*
   ```text
   When interacting with web pages through the browser extension:
   1. Inspect first: Start with BROWSER_SCRAPE (and BROWSER_SCROLL if content is lazy-loaded) to see the actual DOM, labels, and selectors before clicking or typing.
   2. Fill forms cleanly: Use BROWSER_FORM_FILL with exact CSS selectors and values. Only submit if the user asked to submit, or confirm first.
   3. Verify actions: Whenever using BROWSER_NAVIGATE_ACTION or BROWSER_FORM_FILL, include verifySelector (and verifyText when applicable) so the extension confirms the page updated as expected.
   4. One step at a time: Explain what each action will do and wait for user confirmation. Never guess selectors or assume an action succeeded without verification.
   ```

2. **Concise Code Reviewer** - *Reviews code for bugs, security issues, and readability.*
   ```text
   When reviewing code, list only concrete bugs, security risks, or maintainability issues. For each issue, state the file/line, why it matters, and a minimal fix. Skip praise and style nitpicks.
   ```

3. **Structured Research Summary** - *Formats research and web lookup answers into scannable briefs.*
   ```text
   Present research findings as: (1) a 2-sentence TL;DR, (2) 3–5 key takeaways with bullet points, and (3) a Markdown table comparing options or sources when applicable.
   ```
- **Light / dark / system theme**, persisted per-browser and mirrored to
  the settings table for a complete export.
- **Responsive across desktop, tablet, and mobile**: the conversation
  sidebar becomes a slide-over drawer below the `md` breakpoint (768px)
  instead of a fixed inline column; the chat/workspace split gives way to
  single-pane navigation on phone-sized viewports (workspace takes over
  full-screen when open, its own close button doubles as "back to chat");
  every modal scales to `92vw` with a `max-width` instead of a fixed pixel
  width so nothing overflows a narrow screen.
- **Streaming artifact parser** (`src/lib/artifactParser.ts`) - intercepts
  `<artifact type="..." title="..." id="...">...</artifact>` tags mid-stream
- **Ten artifact types**, each with a real renderer:
  - `html` / `react` / `svg` - sandboxed iframe preview
  - `markdown` - react-markdown + GFM
  - `mermaid` - client-side diagram rendering, strict sanitization
  - `chart` - recharts, from a small JSON spec
  - `code` - syntax highlighting (react-syntax-highlighter), copy button,
    download as the right file extension for the language
  - `latex` - KaTeX rendering of mixed prose + `$inline$` / `$$display$$` math
  - `spreadsheet` - table preview + a real downloadable `.xlsx` (SheetJS),
    from a `{ sheets: [{ name, rows }] }` JSON spec
  - `slides` - slide-card preview + a real downloadable `.pptx`
    (pptxgenjs), from a `{ slides: [{ title, bullets, notes }] }` spec
  - `pdf` - markdown-style preview + a real downloadable, paginated `.pdf`
    (jsPDF), from heading/paragraph text
  All formats are fully specified for the model in `src/lib/systemPrompt.ts`.
  Version history (back/forward) and highlight-to-edit work across all of
  them.
- **Resume on connection drop**: if a stream dies mid-artifact, the partial
  content isn't discarded - a banner offers to regenerate the complete
  artifact from what was captured so far
- **Manifest V3 browser extension** (`extension/`) implementing
  `BROWSER_SCRAPE`, `BROWSER_NAVIGATE_ACTION`, `BROWSER_FORM_FILL`,
  `BROWSER_SCREENSHOT`, `BROWSER_SCROLL`, `NATIVE_FILE_WRITE`.
  `BROWSER_NAVIGATE_ACTION` and `BROWSER_FORM_FILL` both accept an
  optional `verifySelector`/`verifyText` pair - after the click/type/
  fill/submit, the extension re-checks the page for that element (after a
  short delay for AJAX/redirects to settle) and reports back whether it
  appeared and whether its text matched, rather than reporting bare
  success just because a click didn't throw. Without a `verifySelector`,
  `verification` comes back `null` - no signal to fake. `BROWSER_SCROLL`
  scrolls by direction/amount or brings a specific element into view (for
  pages that lazy-load content on scroll - `BROWSER_SCRAPE` alone only
  sees what's rendered on initial load). `BROWSER_SCREENSHOT` captures the
  visible viewport for visual grounding; currently the tool result reports
  that a capture succeeded and its dimensions, not the image content
  itself as something the model can see - see the caveat below.
- **Web search, entirely optional**: a separate toggle in Agent Settings
  (independent of the browser-automation toggle) lets the model search
  the web using your own key for a search provider (currently Brave
  Search). Unlike the browser tools, this doesn't touch your actual
  browser tab, so it runs automatically without a confirmation dialog -
  the same trust model as any other AI SDK tool call, not the
  browser-acting one. Leaving it off (the default) or unconfigured means
  `/api/chat` never even registers the tool; nothing else in the app
  depends on it.
- **Agent safety layer**:
  - every browser-acting call requires an explicit approve/deny dialog
    before it fires (`src/components/agent/AgentConfirmDialog.tsx`) -
    this applies whether the action was triggered manually or by the
    model calling a tool autonomously; there's no separate, less-guarded
    path for the latter
  - a domain allowlist checked twice - once in the confirmation UI, once
    independently inside the extension's background worker
  - a persistent action log (`chrome.storage.local`) reviewable and
    clearable from Agent Settings; screenshot image data is deliberately
    excluded from that log (only a note that a capture happened) to avoid
    quietly filling up extension storage with image blobs
  - a hard 10-cycle cap per task, enforced *before* the confirmation
    prompt even appears
- **Autonomous tool use, opt-in**: a toggle in Agent Settings lets the
  model call the browser tools itself mid-conversation instead of only
  running them when triggered manually - off by default. See the detailed
  writeup and verification notes below.

## Run it locally (start to finish)

### 1. Prerequisites
- **Node.js 22.5+** (required for built-in `node:sqlite`)
- **npm** (or **pnpm**)
- **Google Chrome** or any Chromium-based browser (for the optional Agent Bridge extension)

### 2. Install & start the web app

```bash
git clone <your-repo-url>
cd kweris
npm install
npm run dev
```

Open http://localhost:3000. On first load, Settings opens automatically -
pick a provider, paste your API key. The key lives in `localStorage` only
and is forwarded straight through to the provider from `/api/chat` - never
written to the SQLite database. A `data/kweris.db` file is created
automatically on first run (gitignored).

No native build step: persistence uses Node's built-in `node:sqlite`
(stable since Node 22.5), so there's nothing for node-gyp to compile.

### 3. Load or build the Chrome extension (optional, for browser automation)

1. (Optional) Build a clean distribution copy to `dist/extension/` (gitignored):
   ```bash
   npm run build:extension
   ```
2. Open `chrome://extensions` in Chrome (or Edge / Brave).
3. Enable **Developer mode** (toggle in the top-right corner).
4. Click **Load unpacked** and select `dist/extension/` (or `extension/` directly).
5. You should see **Kweris Agent Bridge** with its icon in your extensions list and toolbar.
6. Reload `http://localhost:3000`, open **Agent Settings** in Kweris, and add the domains you want to allow. Every browser action will still prompt you for confirmation before running.

## Run with Docker

```bash
docker compose up
```

That builds the image and starts it with a named volume
(`kweris-data`) mounted at `/app/data`, so `kweris.db` survives
`docker compose down` and image rebuilds. Open http://localhost:3000 -
same first-run experience as running it locally.

Without Compose:

```bash
docker build -t kweris .
docker run -p 3000:3000 -v kweris-data:/app/data kweris
```

A few things worth knowing about the image itself:
- It's a 3-stage build (deps → build → run) targeting a plain
  `node:22-alpine` throughout - no native compiler toolchain needed at
  any stage, since persistence uses `node:sqlite` rather than a
  native-compiled module.
- `next.config.ts` sets `output: "standalone"`, so the final image only
  carries the handful of `node_modules` the app actually needs at
  runtime, not the full dependency tree used to build it.
- `.env.example` documents the one real server-side environment
  variable (`KWERIS_DB_PATH`) - copy it to `.env` if you're running
  outside Docker and want to override where the database file lives.
  Every AI provider key and search API key still lives in the
  browser's `localStorage`, entered in Settings - never a server
  environment variable, in Docker or otherwise.
- The browser extension (`extension/`) is loaded unpacked into Chrome
  separately and isn't part of this image at all.

This was verified by building with `output: "standalone"`, inspecting
the real produced file tree to confirm which paths actually need
copying (Next's docs say `public/` and `.next/static/` need an explicit
copy since standalone output doesn't include them; `drizzle/` turned out
to already be included automatically, since Next's build-time file
tracer picks up the `fs.readFileSync` calls `src/lib/db/index.ts` makes
to read the migration files at runtime), then assembling that exact
directory structure by hand and running `server.js` with the same
environment variables the Dockerfile sets - which handled a real HTTP
request and created the SQLite database at the configured path. The
Dockerfile itself hasn't been run through an actual `docker build`
(no Docker engine was available to verify against), so the image build
step specifically - as opposed to the runtime behavior it produces -
is unverified; if something's off there, it's most likely a base-image
or layer-caching detail rather than a wrong path, since the paths
themselves were checked against a real build.

## Data & the database

- Everything except API keys lives in `data/kweris.db` - a single SQLite
  file, no separate service. Back it up, copy it, open it with any SQLite
  browser (e.g. `sqlite3 data/kweris.db`, DB Browser for SQLite, TablePlus).
- Schema lives in `src/lib/db/schema.ts`: `conversations`, `messages`,
  `artifacts` (one row per version), `settings` (non-sensitive only -
  theme, default provider/model), and `skills` (user-defined instruction
  snippets, toggleable per conversation).
- `src/app/api/settings/route.ts` enforces an explicit allowlist of keys
  it will accept - API keys are rejected outright, by design, so a future
  refactor can't accidentally let one slip into the database.
- Point `KWERIS_DB_PATH` at a different location if you want the file
  somewhere other than `./data/kweris.db` (useful for Docker volumes).

## Load the browser extension

1. Go to `chrome://extensions`
2. Enable Developer Mode
3. "Load unpacked" -> select the `extension/` folder
4. Reload your Kweris tab, then open the bot icon in the chat header
   (Agent Settings) to confirm it says "Extension connected"
5. Add a domain to the allowlist before asking the agent to act on it -
   nothing is allowed by default

**Reload the extension after pulling updates.** In `chrome://extensions`,
click the reload icon on the Kweris Agent Bridge card, then reload the
Kweris tab. An earlier version of `extension/content.js` only relayed
three message types to the background worker, so the allowlist and log
calls (and the newer form-fill, screenshot, and scroll tools) were
silently dropped and timed out. That was found through real browser use
and fixed by removing the hardcoded list, since `background.js` already
validates the message type. Related hardening: allowlist saves now report
failure in the UI instead of appearing to succeed, and Agent Settings
checks the connection with an active ping instead of waiting on a
one-time broadcast it could miss. The earlier mock-model and jsdom tests
never exercised the relay between the two extension files, which is why
this was not caught sooner.

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md) for setup, code style, and which
areas we're (and aren't) trying to grow into. [SECURITY.md](./SECURITY.md)
covers how sensitive data is handled and how to report vulnerabilities.
Licensed under [GPLv3](./LICENSE).

## Notes / things to decide as you extend this

- **Autonomous tool use is implemented, opt-in, and off by default.**
  Enable it from the toggle at the top of Agent Settings. When on,
  `/api/chat` registers `browserScrape`, `browserNavigateAction`, and
  `browserFormFill` (`src/lib/agentTools.ts`) as tools the model can call.
  These are *client-side* tools - they have no `execute` function, because
  the actual action has to run in the browser via the extension bridge,
  not on the server where `streamText` runs. The route re-serializes
  `streamText`'s tool-call parts onto a small custom NDJSON wire format
  (one JSON object per line - see the comment above the streaming code in
  `route.ts` for why, instead of the SDK's own response helpers) rather
  than adopting the SDK's full UIMessage protocol, so the existing
  `<artifact>`-tag text parser didn't need to be rewritten around message
  parts. `ChatPanel.tsx` reads that stream, and when a tool-call comes
  through, it dispatches it through **the exact same confirmation dialog,
  domain allowlist, and 10-cycle cap** already built for manual use - the
  model doesn't get a separate, less-supervised path. The tool's result is
  sent back to the model in a follow-up request as a proper
  assistant-tool-call + tool-result message pair, and the loop continues
  (bounded by `MAX_TOOL_ROUNDS` in `ChatPanel.tsx`, independent of the
  store's own action-count cap) until the model produces a final answer.
- **How this was verified without a real API key**: the AI SDK ships a
  `MockLanguageModelV4` test harness (`ai/test`) that can be scripted to
  emit exact stream parts. Before writing any real code, the whole
  mechanism - tool-call extraction with Zod-validated structured input,
  and a continuation request shaped exactly like `ChatPanel` builds one -
  was proven against a scripted mock model. Once the real route was
  written, it was re-verified by temporarily standing up a throwaway
  route wired to the same mock model and hitting it with real `curl`
  requests against a real running dev server, confirming the actual
  production NDJSON serialization code (not a hand-copied stand-in)
  produces correct output over real HTTP - then that throwaway route was
  deleted; it was never part of the app. The client-side NDJSON parser
  was separately tested against that real captured output, including a
  line deliberately split across two chunks, to confirm the buffering
  logic is correct. The scroll DOM logic (element-targeted scrolling,
  page/explicit-pixel amounts, direction sign) was verified against jsdom
  the same way the form-fill logic was earlier.
- **A real bug was found and fixed while verifying webSearch's
  auto-execute-then-continue behavior** (search has a server-side
  `execute`, unlike the browser tools, so a step that only calls it can
  auto-continue to a final answer within a single request - see the
  architecture note above). The first version of that test used a
  malformed mock "finish" stream chunk - a flat `usage: {inputTokens,
  outputTokens, totalTokens}` and a bare string `finishReason:
  "tool-calls"` - silenced with an `as never` type cast instead of fixing
  the actual shape. At runtime this meant the SDK never properly
  registered step completion, so the tool's `execute` never ran and the
  step never continued - output that looked exactly like a real
  limitation ("auto-continuation doesn't work") but was actually a bug in
  the test's mock data. Removing the `as never` casts and using the
  SDK's real nested usage shape (`{ inputTokens: { total, noCache,
  cacheRead, cacheWrite }, outputTokens: { total, text, reasoning } }`)
  and structured finish reason (`{ unified: "tool-calls", raw: undefined
  }`) made the type checker itself catch the mismatch, and fixing it
  produced the correct behavior: tool-call → auto-executed result → final
  text, all in one HTTP response. Worth recording plainly rather than
  quietly fixing, since it's exactly the kind of masked type error this
  project's verification approach exists to catch.
- **What's still not verified**: no *real* provider (Anthropic, OpenAI,
  etc.) has actually been asked to call one of these tools - that depends
  on how well each provider's own function-calling support works through
  its AI SDK adapter, which varies by provider and model and can't be
  fully verified without live keys. The DOM-manipulation logic that runs
  once a tool call reaches the browser was tested against a real jsdom
  document (filling fields, a real click-handler firing, a missing
  selector correctly reporting `found: false`), but the Chrome extension
  message-passing layer around it (`chrome.tabs`, `chrome.scripting`)
  still only exists in a real browser and hasn't been clicked through -
  this applies to the new `BROWSER_SCREENSHOT`/`BROWSER_SCROLL` handlers
  too. The real Brave Search API call inside `runSearch()` has only been
  verified at the validation-error level (missing query/provider/key all
  correctly reject) - an actual successful search response has not been
  exercised, since that needs a real API key and this sandbox's network
  egress is restricted to an allowlist that doesn't include Brave's API.
  Delivering the screenshot's image data to the model as something it can
  actually see (rather than just metadata confirming a capture happened)
  would need the AI SDK's multimodal tool-result content shape, which
  hasn't been attempted - the risk of guessing that shape wrong and
  shipping it unverified, after what the usage-shape bug above just
  demonstrated, outweighed adding it this pass.
  message-passing layer around it (`chrome.tabs`, `chrome.scripting`),
  which only exists in a real browser.

- **shadcn/ui**: plain Tailwind components were used instead - the shadcn
  CLI needs network access this build environment didn't have. Run
  `npx shadcn@latest init` / `add <component>` locally if you want to swap
  components in.
- **Migrations are real**: `drizzle/` contains generated Drizzle migrations
  (via `npx drizzle-kit generate`), applied by a small synchronous runner
  in `src/lib/db/index.ts` that tracks what's been applied in a
  `__drizzle_migrations` table - safe to re-run, and safe to add new
  migrations later without hand-editing `CREATE TABLE IF NOT EXISTS` SQL.
  After changing `schema.ts`, run `npx drizzle-kit generate` and commit the
  new file in `drizzle/`.
- **Skills are prompt-only for now**: the registry stores instruction text
  that gets appended to the system prompt. Binding a skill to an actual
  callable tool (rather than just steering the model's behavior) is open
  territory - see CONTRIBUTING.md.
- **NATIVE_FILE_WRITE**: the actual `showSaveFilePicker()` call must happen
  in a page script triggered directly by a click (browser "transient
  activation" rule) - `nativeFileWrite()` in `extensionBridge.ts` does
  this; don't route it through the background service worker or it will
  silently fail.
- **Document-generation libraries are loaded on demand**: xlsx, pptxgenjs,
  and jspdf are only dynamically imported inside their respective artifact
  renderers (`SpreadsheetArtifact.tsx`, `SlidesArtifact.tsx`,
  `PdfArtifact.tsx`), so they don't bloat the main bundle for people who
  never generate a spreadsheet or slide deck.
- **Known audit warnings**: `xlsx` (SheetJS) has two unpatched advisories
  (prototype pollution, ReDoS) with no fix currently published, and
  `pptxgenjs`'s `image-size` dependency has a DoS advisory fixable via
  `npm audit fix --force` (bumps `pptxgenjs` to a breaking major).
- **Ollama**: install it locally (https://ollama.com) and `ollama pull` a
  model first - the app just points at its local API.
