<h1 align="center">
  <img src="./src/app/icon.png" alt="" width="48" height="48" valign="middle">
  Kweris
</h1>

<p align="center">
  Bring-your-own-key AI for chat, generated documents, and carefully supervised
  browser automation.
</p>

Kweris works with your existing provider keys and can act inside your real,
logged-in browser through a companion extension. Every browser action requires
your approval and is restricted by a domain allowlist.

## Contents

- [Demo](#demo)
- [Features](#features)
- [Quick start](#quick-start)
- [Browser extension](#browser-extension)
- [Docker](#docker)
- [Data and privacy](#data-and-privacy)
- [Sample skills](#sample-skills)
- [Development notes and limitations](#development-notes-and-limitations)
- [Contributing](#contributing)

## Demo

The video is stored with Git LFS and served through GitHub's media endpoint so
it can play inline on GitHub after the LFS object has been pushed.

<p align="center">
  <video
    src="https://media.githubusercontent.com/media/chukjosh/kweris/main/demo/video/kweris.mp4"
    controls
    preload="metadata"
    width="100%"
    poster="https://raw.githubusercontent.com/chukjosh/kweris/main/demo/image/dark.png">
    Your browser does not support embedded video.
  </video>
</p>

[Open or download the demo video](./demo/video/kweris.mp4). If you cloned
without Git LFS, run `git lfs pull` to fetch it.

<p align="center">
  <img src="./demo/image/light.png" alt="Kweris in light mode" width="49%">
  <img src="./demo/image/dark.png" alt="Kweris in dark mode" width="49%">
</p>

## Features

### Chat and workspace

- **Seven providers:** Anthropic, OpenAI, Google Gemini, Mistral, DeepSeek,
  OpenRouter, and local Ollama.
- **Conversation history:** create, rename, search, pin, fork, delete, and
  restore conversations with their artifact history.
- **Temporary chats:** start a session that is not saved to the database or
  included in exports.
- **Data export:** export a conversation as JSON or Markdown, or download all
  conversation data as JSON.
- **Themes and layouts:** light, dark, and system themes; responsive chat and
  workspace panels for desktop and mobile.
- **Keyboard shortcuts:** `Ctrl/Cmd + K` starts a new chat; `Escape` closes
  open modals or the mobile sidebar.

### Generated artifacts

The workspace renders 11 artifact types. Documents and source files can be
downloaded in their corresponding formats.

| Type | Preview and export |
| --- | --- |
| `markdown` | GFM document preview, Mermaid code fences rendered as diagrams, `.md` download |
| `mermaid` | Sanitized Mermaid diagram rendering |
| `chart` | Line, bar, and area charts from JSON |
| `latex` | Mixed prose and KaTeX equations |
| `code` | Syntax-highlighted source and downloadable file |
| `react` | TSX source preview and `.tsx` download |
| `html` | Sandboxed preview and `.html` download |
| `svg` | Sandboxed vector-image preview and `.svg` download |
| `spreadsheet` | Table preview and `.xlsx` download |
| `slides` | Slide preview and `.pptx` download |
| `pdf` | Document preview and paginated `.pdf` download |

Artifacts stream into the workspace, support version navigation and
highlight-to-edit, and can be resumed after an interrupted generation.

### Browser agent

The optional Manifest V3 extension (`extension/`) provides page scraping,
navigation and clicks, form filling, scrolling, screenshots, and native file
saving. Browser automation is **off by default**. When enabled:

- Every browser action requires explicit approval.
- A domain allowlist is checked in both the app and extension; no domains are
  allowed by default.
- Agent runs are capped at 10 action cycles.
- Actions are recorded in a reviewable extension log.

Optional web search uses your own Brave Search API key and is configured
separately from browser automation.

## Quick start

### Requirements

- Node.js 22.5 or later (for built-in `node:sqlite`)
- npm or pnpm
- Chrome or another Chromium-based browser for the optional extension

### Run the app

```bash
git clone https://github.com/chukjosh/kweris.git
cd kweris
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000), select a provider in
Settings, and enter your API key. Keys are stored in browser `localStorage`;
they are sent through the app's API route to the provider and are not saved in
the database.

The SQLite database is created at `data/kweris.db` on first run. Set
`KWERIS_DB_PATH` to change its location. No native database build step is
needed.

To download the demo video after cloning, install Git LFS and run:

```bash
git lfs install
git lfs pull
```

## Browser extension

1. (Optional) Build a clean copy of the extension:
   ```bash
   npm run build:extension
   ```
2. Open `chrome://extensions` and enable **Developer mode**.
3. Choose **Load unpacked** and select `dist/extension/` or `extension/`.
4. In Kweris, open **Agent Settings**, add the domains you want to allow, and
   enable browser tools if desired.
5. Reload the extension and Kweris tab after updating the extension files.

The extension is not included in the Docker image.

## Docker

With Compose:

```bash
docker compose up
```

Or build and run the image directly:

```bash
docker build -t kweris .
docker run -p 3000:3000 -v kweris-data:/app/data kweris
```

Compose mounts a named volume at `/app/data`, preserving the SQLite database
across container rebuilds. The production image uses Next.js standalone output
and `node:22-alpine`.

## Data and privacy

- Conversations, messages, artifacts, non-sensitive settings, and skills are
  stored in the local SQLite database.
- Provider and search API keys stay in browser storage and are never written
  to SQLite.
- The settings API accepts an explicit allowlist of non-sensitive keys.
- Temporary chats are not persisted.
- `GET /api/health` checks database connectivity.

See [SECURITY.md](./SECURITY.md) for security details and reporting
instructions.

## Sample skills

Create skills in the **Skills** panel. Enabled skills are appended to the
system prompt.

**Browser and form automation**

```text
Inspect pages with BROWSER_SCRAPE before acting. Use exact selectors for
form fills, verify important changes, and wait for user confirmation before
submitting forms or taking other consequential actions.
```

**Concise code review**

```text
Report only concrete bugs, security risks, or maintainability issues. For
each issue, explain why it matters and give a minimal fix. Skip style-only
comments.
```

**Structured research**

```text
Write a two-sentence summary, followed by 3–5 key takeaways. Add a comparison
table when it helps distinguish options or sources.
```

## Development notes and limitations

- Browser automation is opt-in and uses the same confirmation dialog,
  allowlist, and cycle cap whether actions are started manually or by the
  model.
- Browser screenshots currently report that a capture occurred and its
  dimensions; the image itself is not provided to the model as visual input.
- Provider-specific tool calling and successful live search require real API
  keys and have not been verified across every provider/model.
- Skills currently add prompt instructions; they do not register new tools.
- `NATIVE_FILE_WRITE` must be initiated by a page script directly from a user
  click because of the browser's transient-activation requirement.
- SQLite schema changes use Drizzle migrations. After changing
  `src/lib/db/schema.ts`, run `npx drizzle-kit generate` and keep the
  generated migration in `drizzle/`.
- Spreadsheet, slide, and PDF generation libraries are imported on demand.
- `xlsx` currently has unpatched prototype-pollution and ReDoS advisories.
  `pptxgenjs` also has a transitive `image-size` advisory with a breaking
  upgrade as the available fix; review before applying `npm audit fix --force`.
- For local inference, install [Ollama](https://ollama.com) and pull a model
  before selecting it in Settings.
- The Dockerfile has not been verified with a live Docker build in this
  environment.

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md) for setup and code style. The project
is licensed under [GPLv3](./LICENSE).

---

<div align="center">
  <p>⭐ Star this repo if you found it helpful!</p>
</div>

