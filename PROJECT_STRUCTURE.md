# Airtable Clone — Project Structure and File Guide

This document explains the entire repository structure in clear, practical terms so you can understand what every folder and key file does, and how the pieces work together.

If you only skim one section, read “How the app works (big picture)” and “Where do I…?” at the end.


# How the app works (big picture)
- **Frontend (Next.js App Router)** renders pages in `src/app/*` and makes calls to the backend using **tRPC**.
- **tRPC** provides a typesafe API layer. Client code calls `api.x.y.useQuery()` or `useMutation()` and talks to server routers in `src/server/api/routers/*`.
- **Database** is PostgreSQL accessed via **Prisma** ORM. Models live in `prisma/schema.prisma`. Migrations are in `prisma/migrations/*`.
- **Auth** is handled by **NextAuth.js** (Google provider). Middleware forces login for `/` and `/base/*`.

Simple flow:
```
Browser UI (React/Tailwind)
  ↕  tRPC client (src/trpc/*)
API routes (/api/trpc) → tRPC routers (src/server/api/routers/*)
  ↕  Prisma Client (src/server/db.ts)
PostgreSQL
```


# Directory map (top-level)
- **/.env, .env.example** — Your environment variables. Use `.env.example` as a template.
- **/eslint.config.js, prettier.config.js** — Lint and formatting rules.
- **/next.config.js, tsconfig.json, postcss.config.js** — Next.js/TypeScript/Tailwind build settings.
- **/package.json** — Dependencies and NPM scripts.
- **/start-database.sh** — Helper to start a local Postgres container from the `.env` settings.
- **/prisma/** — Prisma schema and migration SQLs (database structure and indexes).
- **/public/** — Static assets (icons, logos, login images).
- **/src/** — All application source code (frontend, API, server, auth, env, styles).


# Root files (what they do)
- **.env.example**
  - Example of required variables. Copy to `.env` and fill values.
  - Keys used: `AUTH_SECRET` (or `NEXTAUTH_SECRET`), `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `DATABASE_URL`.

- **next.config.js**
  - Loads `src/env.js` early to validate env vars at build/dev time.

- **tsconfig.json**
  - TypeScript settings. Path alias `@/*` maps to `src/*`.

- **eslint.config.js / prettier.config.js**
  - Code quality and formatting. Already configured for TypeScript + Next.js.

- **postcss.config.js**
  - Enables Tailwind via `@tailwindcss/postcss`.

- **package.json**
  - Scripts you’ll commonly use:
    - `npm run dev` — Start Next.js dev server.
    - `npm run build` — Production build.
    - `npm run preview` — Build then start.
    - `npm run db:generate` — Apply dev migration.
    - `npm run db:migrate` — Deploy migrations.
    - `npm run db:studio` — Prisma Studio.

- **start-database.sh**
  - Reads `DATABASE_URL` from `.env`, then starts a Postgres Docker container with matching DB name and port.
  - Warns if Docker/Podman isn’t running. Can auto-generate a random password if the default is detected.


# Database layer — /prisma
- **schema.prisma**
  - Models:
    - **User** — NextAuth user.
    - **Base** — A workspace/base that belongs to a user.
    - **Table** — A table within a base.
    - **Column** — The columns of a table. `type` is `text` or `number`.
    - **Row** — The actual data. Stored as JSONB in `data` with keys per column id.
    - **View** — Saved per-table view config (hidden columns, filters, sort state).
  - Important indexes inside schema:
    - `Row(tableId, createdAt)` and `Row(tableId, id)` for listing and keyset pagination.
    - `@@index([data], type: Gin)` to accelerate JSONB operations.

- **migrations/**
  - `20251015030407_init/` — Creates all tables and core indexes.
  - `20251017124525_dev/` — Safe index maintenance (drops/renames if exist).
  - `20251017130300_perf_indexes/` — Performance:
    - Enables `pg_trgm` extension for fast `ILIKE` searches over JSON text.
    - Adds `Row_tableId_id_idx` for keyset pagination.
    - Adds `Row_data_gin_idx` (GIN on `data`).
    - Adds `Row_data_trgm_idx` (trigram GIN on `data::text`).
    - Adds helpful “list” indexes on `Column`, `Table`, and `Base`.


# Public assets — /public
- **/icons/icon_definitions.svg** — All SVG icons used throughout UI.
- **/login/** — Images for the login screen.
- **logo*.{png,jpeg}** — Logos for favicon and branding.


# App code — /src

## Environment and middleware
- **src/env.js**
  - Validates required environment variables using Zod at build/run time.
  - Server keys: `AUTH_SECRET`/`NEXTAUTH_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `DATABASE_URL`, `NODE_ENV`.

- **src/middleware.ts**
  - Forces authentication for `/` and `/base/*`.
  - If no session token, redirects to `/login?callbackUrl=…`.

- **src/styles/globals.css**
  - Imports Tailwind and defines a `no-scrollbar` utility.


## App Router (frontend routes) — src/app
Next.js routes correspond to folders. Each `page.tsx` is a route.

- **src/app/layout.tsx**
  - Global HTML layout. Wraps the app with `TRPCReactProvider`.
  - Renders the top navigation bar (`AppHeader`) except on `/login` and `/base/*`.

- **src/app/page.tsx** (Home)
  - Requires auth (middleware). Lists all bases for the user using `api.base.getAll`.
  - Provides a “Create” modal to create a new base via `api.base.create` and navigates to it.
  - Simple, clean UI with grid/list views.

- **src/app/_components/app-header.tsx**
  - Top bar (logo, menu, help, notifications).
  - Broadcasts a sidebar collapse/expand event used by the Home page.

- **src/app/_components/post.tsx**
  - Example component using tRPC (`post` router). Not core to the Airtable features.

- **src/app/login/page.tsx**
  - Public login page showing the Google Sign-In option.

- **src/app/login/_components/login-card.tsx**
  - The login form UI. The “Continue with Google” button calls `signIn("google")` (NextAuth).

- **src/app/api/auth/[...nextauth]/route.ts**
  - Exposes NextAuth handlers (`GET`, `POST`). Uses the server config in `src/server/auth`.

- **src/app/api/trpc/[trpc]/route.ts**
  - tRPC HTTP handler for client components to call server routers.

- **src/app/base/[id]/page.tsx** (Base)
  - Main workspace screen for a specific Base id.
  - Responsibilities:
    - Loads the base (`api.base.getById`) and its first table.
    - Loads columns (`api.column.getByTableId`).
    - Ensures a default view exists (`api.view.getOrCreateDefaultByTableId`).
    - Loads all views (`api.view.listByTableId`) and tracks the active view.
    - Persists view config: hidden columns, filters, and sort rules (`api.view.updateConfig`).
    - Triggers data generation (`api.row.generateBulk`).
    - Fetches filtered/search-aware row counts (`api.row.count`).
    - Renders the grid via `TableGrid`.
  - Notes:
    - View configuration is the single source of truth (no localStorage). Hidden columns, filters, and sort state are saved to the `View.config` JSON.

- **src/app/base/[id]/_components/table-grid.tsx** (TableGrid)
  - Virtualized, keyboard-navigable grid using TanStack Table + React Virtual.
  - Infinite loading of rows via:
    - `row.getByTableIdInfinite` for default browsing.
    - `row.searchRows` when a search term is active.
  - Editing cells persists via `row.updateCell` with optimistic updates and undo-on-error logic.
  - Supports:
    - Hiding/showing columns (driven by the active `View` config from the Base page).
    - Server-side search across all cells (ILIKE with trigram index).
    - Server-side sorting by column type (number vs text casts handled in SQL).
    - Server-side filtering with AND/OR joins.
  - Performance touches:
    - Keyset pagination (by `id`).
    - Smaller page sizes for responsiveness.
    - Caches and avoids unnecessary refetches.

- **src/app/base/[id]/_components/raw-html.ts**
  - A few fixed inline SVG/HTML snippets used by the base sidebar.


## tRPC client helpers — src/trpc
- **react.tsx**
  - Creates the `api` client used by React components.
  - Wraps the app with `TRPCReactProvider`, sets the `/api/trpc` endpoint, and enables SuperJSON.

- **query-client.ts**
  - Central React Query client with sensible defaults and SuperJSON (de)serialization.

- **server.ts**
  - Helpers for using tRPC from React Server Components (RSC). Mostly internal plumbing.


## Server (API, Auth, DB) — src/server
- **db.ts**
  - Exposes a singleton Prisma client (`db`). Shows SQL logs in development.

- **auth/**
  - `config.ts` — NextAuth configuration:
    - Google provider (enabled when env vars set).
    - Prisma adapter stores users/sessions in the DB.
    - JWT sessions. Custom callbacks enrich the session with `user.id`.
    - Routes `signIn: "/login"`.
  - `index.ts` — Exports `handlers`, `auth`, `signIn`, `signOut` for use in routes and RSC.

- **api/trpc.ts**
  - Initializes tRPC, creates the server context (session + `db`).
  - Exports `publicProcedure` and `protectedProcedure` (the latter requires a logged-in user).
  - Adds a dev-only timing middleware for simple performance logging.

- **api/root.ts**
  - Combines all routers into `appRouter` and exports the tRPC `createCaller`.

- **api/lib/default-table.ts**
  - Default columns for a new table and a helper to create empty rows.

- **api/routers/** (your backend endpoints)
  - `base.ts`
    - `getAll` — All bases for the current user.
    - `create` — Creates a base, its first table, default columns, and 3 empty rows (transaction).
    - `getById` — One base with tables and owner info (scoped to current user).
    - `getRowCount` — Number of rows across all tables in a base.
    - `touchOpened` — Updates `Base.updatedAt` for “last opened” display.

  - `table.ts`
    - `getByBaseId` — Lists tables in a base.
    - `getRowCount` — Row count for a specific table.
    - `create` — Creates a table with default columns and 3 empty rows.

  - `column.ts`
    - `getByTableId` — Columns for a table.
    - `create` — Adds a column (default name/type if not provided).
    - `update` — Rename or change column type (validates at least one field is provided).

  - `view.ts`
    - `listByTableId` — Lists views and parses `config` safely.
    - `getOrCreateDefaultByTableId` — Ensures a default “Grid view” exists.
    - `setHiddenColumns` — Updates only hidden columns without wiping filters/sorts.
    - `updateConfig` — Saves full view config `{ hiddenColumnIds, filters, sortBy }`.
    - `create` — Creates a new view (optionally with initial config).

  - `row.ts`
    - `getByTableIdInfinite` — Infinite list of rows with keyset pagination. Accepts optional `sortBy` and `filters`.
      - Handles number columns by casting to `double precision` via `NULLIF((data->>col),'')::double precision`.
    - `searchRows` — Same pagination, but filters rows by a global `ILIKE` match over `data::text`. Trigram index makes this fast.
    - `count` — Returns row count for current table considering optional global search and filters.
    - `createEmptyRow` — Inserts an empty row.
    - `updateCell` — Validates and updates a single cell (with number validation and type coercion).
    - `generateBulk` — Generates many rows with realistic values using Faker.js.
      - Uses simple heuristics based on column names (name, email, phone, address, etc.).
      - Inserts in batches (looping with `createMany`). Default total is 100,000 rows.

  - `post.ts` (example/demo)
    - Small sample router used in the example `LatestPost` component.


# Styling — Tailwind CSS
- Tailwind is enabled globally via `src/styles/globals.css` and `postcss.config.js`.
- Utility-first classes are used throughout components for consistent layout and styling.


# How filters, sorting, and column visibility persist
- A **View** represents saved UI state per table.
- `View.config` contains:
  - `hiddenColumnIds: string[]` — which columns are hidden.
  - `filters?: { columnId, operator, value, join? }[]` — AND/OR filter rules.
  - `sortBy?: { columnId, direction }[]` — server-side sort order.
- The Base page reads and writes this config through `view` router methods. The grid respects the active view’s config.


# Performance notes (why searching/sorting is fast)
- JSONB column indexes:
  - GIN on `Row.data` accelerates JSON existence/containment.
  - Trigram GIN on `Row.data::text` accelerates `ILIKE` searches.
- Keyset pagination uses `Row(id)` with `tableId` = constant for consistent, fast page fetches.
- Number sorts are handled by casting text to numbers in SQL where needed.


# Where do I…?
- **Add a new backend endpoint (API)**
  - Create it in `src/server/api/routers/<yourRouter>.ts` using `publicProcedure` or `protectedProcedure`.
  - Add your router to `src/server/api/root.ts` to expose it under `appRouter`.
  - Call it from the client via `api.<router>.<procedure>.useQuery()` or `.useMutation()`.

- **Change login provider or auth behavior**
  - Update env vars in `.env`. Adjust providers/callbacks in `src/server/auth/config.ts`.

- **Change how many rows load per page or tune pagination**
  - See defaults and limits in `row.getByTableIdInfinite` and `row.searchRows`.

- **Change row generation logic (Faker)**
  - Edit the heuristics in `src/server/api/routers/row.ts` under `generateBulk`.

- **Add a new column type**
  - Update `prisma/schema.prisma` enum `ColumnType` and run migrations.
  - Update client/editor validation in `TableGrid` and `row.updateCell` casting/validation.
  - Update icon mapping in `TableGrid`’s `ColumnTypeIcon`.


# Glossary (very short)
- **tRPC** — A library to call server functions from the client with end-to-end types.
- **Prisma** — Typesafe database client to read/write Postgres.
- **JSONB** — PostgreSQL JSON column type; great for flexible row data.
- **Keyset pagination** — Fetch next page using last seen id (fast and stable) instead of OFFSET/LIMIT.


# File index (quick reference)
- Root
  - `.env.example` — Env template
  - `next.config.js` — Next config, validates env
  - `tsconfig.json` — TypeScript config with `@/*` paths
  - `eslint.config.js`, `prettier.config.js` — Lint/format
  - `postcss.config.js` — Tailwind setup
  - `start-database.sh` — Start local Postgres container
- Prisma
  - `schema.prisma` — DB schema and model relations
  - `migrations/*` — SQL migrations (setup + performance indexes)
- Public
  - `icons/icon_definitions.svg` — Icon sprite
  - `login/*` — Login images
- Src
  - `env.js` — Env validation
  - `middleware.ts` — Auth enforcement for `/` and `/base/*`
  - `styles/globals.css` — Tailwind + utilities
  - `app/layout.tsx` — Global app layout
  - `app/page.tsx` — Home (bases list, create base)
  - `app/_components/app-header.tsx` — Top bar
  - `app/login/page.tsx` — Login screen
  - `app/login/_components/login-card.tsx` — Google sign-in UI
  - `app/base/[id]/page.tsx` — Base workspace page
  - `app/base/[id]/_components/table-grid.tsx` — Grid (virtualized, edit, search, sort, filter)
  - `app/base/[id]/_components/raw-html.ts` — Inline SVG/HTML snippets
  - `app/api/auth/[...nextauth]/route.ts` — Auth API
  - `app/api/trpc/[trpc]/route.ts` — tRPC API endpoint
  - `trpc/react.tsx` — tRPC client and provider
  - `trpc/query-client.ts` — React Query setup
  - `trpc/server.ts` — tRPC helpers for RSC
  - `server/db.ts` — Prisma client
  - `server/auth/config.ts` — NextAuth config (Google)
  - `server/auth/index.ts` — Exports auth handlers
  - `server/api/trpc.ts` — tRPC init/context/middleware
  - `server/api/root.ts` — Combines routers
  - `server/api/lib/default-table.ts` — Default table helpers
  - `server/api/routers/{base,table,column,view,row,post}.ts` — Backend endpoints


# Last notes
- You can search for any procedure or component quickly with your IDE’s search. Procedure names appear exactly as listed above (for example `row.searchRows`, `view.updateConfig`).
- Environment issues are the most common setup problems. If the app builds but redirects to `/login` repeatedly, re-check your `AUTH_SECRET` (or `NEXTAUTH_SECRET`) and Google client ID/secret.
