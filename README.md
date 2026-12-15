# Rookberry — International Visual Construction Takeoff & Cut-List Platform

Visual construction calculators, 2D cut diagrams, 3D room planning, and store-ready material takeoffs targeting US, UK, and European markets (`en-US`, `en-GB`, `/de`, `/es`, `/pl`).

[Product and engineering roadmap (RU)](docs/ROADMAP.md) — audit findings, implementation stages and acceptance criteria.

## Stack

- **Monorepo**: `pnpm` workspaces (`packages/core`, `apps/web`)
- **Core Math (`packages/core`)**: Pure TypeScript with zero DOM dependencies. All geometry and material calculations run strictly in SI base units (`mm`, `m²`, `m³`, `kg`, `L`) with 3 independent localization axes (`locale`, `unitSystem`, `marketStandard`) and fractional `1/16"` US input parsing.
- **Web App (`apps/web`)**: Astro 7 (static output) + Svelte 5 islands + Tailwind CSS v4 + Three.js (lazy-loaded 3D planner) + Dexie.js (client-side Project BOM) + `pdf-lib` (Letter/A4 shop sheets).
- **Edge Runtime**: Cloudflare Workers Static Assets (`wrangler.jsonc` + `worker.ts` handling `/api/health`, `/api/region`, and `/api/ai-takeoff` via AI Gateway + Turnstile).

## Commands

```bash
pnpm dev        # Run Astro dev server
pnpm test       # Run Vitest unit tests in packages/core
pnpm typecheck  # Typecheck core, Astro/Svelte web app, and Worker
pnpm build      # Build core and static Astro dist/
pnpm preview:cf # Build and preview on local Cloudflare workerd runtime
pnpm deploy:cf  # Build and deploy to Cloudflare Workers
```
