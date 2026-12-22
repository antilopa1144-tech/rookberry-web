# AGENTS.md

## Overview

International visual construction takeoff, cut-list, and material calculator platform targeting US, UK, and European markets.

- **Monorepo**: `pnpm` workspaces (`packages/core`, `apps/web`).
- **Core Math (`packages/core`)**: Pure TypeScript with zero DOM dependencies. All internal geometry and material calculations run strictly in SI base units (`mm`, `m²`, `m³`, `kg`, `L`).
- **Web App (`apps/web`)**: Astro 7 (static output) + Svelte 5 islands + Tailwind CSS v4 + Dexie.js (client-side IndexedDB Project BOM) + `pdf-lib` (client-side Letter/A4 PDF export), deployed to Cloudflare Workers Static Assets (`wrangler.jsonc`).
- **Language**: All code, comments, UI copy, URLs, and schemas are strictly in English (with EU hubs at `/de/`, `/es/`, `/fr/`, and `/pl/`).

## Commands

```bash
pnpm dev        # Run Astro dev server
pnpm test       # Run Vitest unit tests in packages/core
pnpm typecheck  # Typecheck core and Astro/Svelte web app
pnpm build      # Build core and static Astro dist/
pnpm preview    # Preview production bundle locally
pnpm deploy:cf  # Build and deploy to Cloudflare Workers
```

## Calculation & Localization Rules

1. **Three independent localization axes**: `locale` (`en-US`, `en-GB`, ...), `unitSystem` (`imperial_frac`, `imperial_dec`, `metric`), and `marketStandard` (`us`, `uk`, `eu`). Never couple them blindly into one flag.
2. **SI-only core**: Never duplicate formulas per country. Regional presets pass physical SI dimensions (`mm`, `L`, `kg`) into `packages/core`.
3. **Round only at purchase packaging**: Keep internal math exact; round discrete purchase units (sheets, boards, boxes, buckets, bags) upward (`Math.ceil`).
4. **Three scenarios**: Provide `tight`, `recommended`, and `safe` estimates with transparent waste assumptions and a human-readable math proof.
5. **Centralized brand config**: Brand name, domain, and support links live in `packages/core/src/site-config.ts`.
6. **International & Edge-native**: Keep all code, copy, and tooling strictly English (plus EU hubs `/de`, `/es`, `/fr`, `/pl`) and compatible with Cloudflare Workers Static Assets and `workerd`.
