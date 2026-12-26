# syntax=docker/dockerfile:1

# Three stages: install deps once, build, then copy only the runtime
# output into a minimal final image. Node's built-in `node:sqlite` is used
# for persistence (see src/lib/db/index.ts) instead of a native-compiled
# module, so this never needs a C++ toolchain in any stage -- a plain
# node:22-alpine image is enough throughout.

# ---- deps ----
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

# ---- build ----
FROM node:22-alpine AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# next.config.ts sets `output: "standalone"`, which produces a minimal
# .next/standalone server (its own copy of only the node_modules it
# actually needs) instead of requiring the full node_modules tree below.
RUN npm run build

# ---- run ----
FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

RUN addgroup --system --gid 1001 nodejs \
 && adduser --system --uid 1001 kweris

# .next/standalone already contains server.js, its own node_modules, and
# (verified by inspecting a real build) drizzle/ -- Next's output file
# tracer picks that up automatically because src/lib/db/index.ts reads
# the migration files at runtime via fs.readFileSync(path.join(process
# .cwd(), "drizzle", ...)). public/ and .next/static/ are NOT included in
# the standalone output by design (Next's own docs say to copy them
# separately), so those two lines below are required, not optional.
COPY --from=builder --chown=kweris:nodejs /app/.next/standalone ./
COPY --from=builder --chown=kweris:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=kweris:nodejs /app/public ./public

# Where the SQLite database file lives. Mount a volume at /app/data to
# persist it across container restarts/recreates -- see docker-compose.yml.
RUN mkdir -p /app/data && chown kweris:nodejs /app/data
ENV KWERIS_DB_PATH=/app/data/kweris.db

USER kweris
EXPOSE 3000
ENV PORT=3000
CMD ["node", "server.js"]
