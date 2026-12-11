# Repository Guidelines

## Project Structure & Module Organization

This is a Next.js App Router site written in TypeScript.

- `src/app/` contains routes, route-specific components, CSS Modules, and API handlers under `src/app/api/`. The hidden admin login is the dynamic route `src/app/[adminSlug]/`, which only answers to `HOMEPAGE_ADMIN_SLUG`.
- `src/components/` contains reusable UI (`site/`), map (`map/`), photo album (`photos/`), authentication (`auth/`), and icon components.
- `src/lib/` contains shared types (`types.ts`), JSON-file storage (`storage.ts`), validation schemas (`schemas.ts`), formatting, authentication helpers, the agent manifest (`manifest.ts`), EXIF parsing, photo, face and people helpers, region lookup (`geo/regions.ts`), private file access (`private-files.ts`), and the shared MapLibre GL style and 3D terrain helpers (`map3d.ts`).
- `data/` stores the site's local JSON collections: posts, map stories, works, collectibles, photos, trips, trip attachments, face instances (`faces.json`), person clusters (`people.json`), and generated administrative region boundaries (`admin-regions.json`, produced by a script). `data/private-uploads/` holds private trip attachments.
- `public/` contains static images and uploaded assets, the self-hosted Noto Serif SC font (`fonts/`), face-api models (`models/face-api/`), and the MapLibre worker plus guide overlays (`map/`). `docs/` documents the API, MCP integration, visual system, travel requirements, and design specs.
- `scripts/` holds the build and setup scripts behind the `npm run` commands below, plus two standalone assertion scripts.
- `agent/` and `mcp/` define the HERMES agent contract and MCP server.

## Build, Test, and Development Commands

Run commands from the repository root:

- `npm run dev` starts the local development server at `http://localhost:3000`.
- `npm run build` creates a production build and runs TypeScript validation.
- `npm run start` serves the previously built production application.
- `npm run mcp` starts the HERMES MCP server, loading `.env.local` when it exists.
- `npm run generate:media` regenerates placeholder media in `public/`.
- `npm run build:regions` rebuilds `data/admin-regions.json` from the DataV GeoAtlas boundary source.
- `npm run setup:faces` copies the bundled face-api models into `public/models/face-api/`.
- `npm run setup:map` copies the MapLibre GL worker into `public/map/`; re-run it after upgrading `maplibre-gl`.

There is currently no dedicated test or lint script. Run `npm run build` before submitting changes and manually exercise affected routes/API endpoints. Two standalone assertion scripts cover pure helpers and need no server: `node --experimental-strip-types scripts/check-regions.mjs` and `node --experimental-strip-types scripts/check-people.mjs`.

## Coding Style & Naming Conventions

Use two-space indentation, single quotes, semicolons, and strict TypeScript. Prefer named types from `src/lib/types.ts`, shared helpers over duplicated logic, and Server Components unless client state or browser APIs require `'use client'`. App and component code imports project modules through the `@/*` alias; `src/lib` uses relative imports. Name React components in PascalCase, functions and variables in camelCase, route folders in lowercase, and styles as `*.module.css`. Keep persisted data changes compatible with the schemas in `src/lib/schemas.ts`. Load MapLibre through `loadMapLibre()` in `src/lib/map3d.ts` so the worker URL and the tile proxy stay consistent across the map story, trip, and region album views.

## Testing Guidelines

No test framework or coverage threshold is configured. For UI changes, verify the affected page at desktop and mobile widths; `next.config.mjs` allows this machine's LAN addresses in development, so a phone on the same network can open the dev server by IP. For API or storage changes, check success, validation failure, authorization, and missing-data cases using the local server.

## Commit & Pull Request Guidelines

History mixes plain imperative subjects with Conventional Commits prefixes (`feat:`, `fix:`, `style:`, `refactor:`) and the occasional Chinese subject. Prefer a Conventional Commits prefix with a short imperative subject, for example `fix: correct homepage cover selection`. PRs should explain the behavior change, list verification commands, note data/schema migrations, and include screenshots for visual changes. Keep unrelated refactors out of the same PR.

## Security & Configuration Tips

Copy `.env.example` to `.env.local` for local configuration. Never commit secrets, session tokens, or personal data; `.gitignore` already excludes `public/uploads/`, `data/uploads.json`, `data/trips.json`, `data/trip-attachments.json`, and `data/private-uploads/`. Write operations require the admin session cookie (log in at `/{HOMEPAGE_ADMIN_SLUG}`, at least 8 characters) or `Authorization: Bearer $HERMES_API_TOKEN`; update validation schemas and API documentation together when changing public fields.
