# Rookberry Master Execution Plan: Waves 1–20

Autonomous multi-wave engineering, architectural 3D visualization, contractor workflow, performance, accessibility, and launch roadmap for **Rookberry** (`https://rookberry.com`).

---

## Phase A — Engineering Calculators & 3D Architectural Cutaways (Waves 1–8)

- [x] **Wave 1 — Foundation & Decking Pro (`concrete.ts`, `deck.ts`)**:
  - Concrete self-mix volumetric ratios (`1:2:3`, `1:2:4`, `1:1.5:3`), vapor barrier, XPS foam (`50/100 mm`), rebar chairs & tie wire, form stakes, control joints + lazy Three.js `ConcreteCutaway3D`.
  - Deck elevation, doubled girders, `4×4` posts, footing concrete bags, house ledger + lag/flashing kit, butyl joist tape, fascia, hidden composite clips, guardrails + lazy Three.js `DeckCutaway3D` (`Realism | Cut Map`).
- [x] **Wave 2 — Structural Framing, Drywall & Casework (`framing.ts`, `drywall.ts`, `cabinet-box.ts`)**:
  - Span-sized headers (`2×6`–`2×12`), 3-stud California corners, fire blocking, sill gasket & anchors, 8d sheathing nails, housewrap, cavity insulation + `FramingCutaway3D`.
  - Board grades (`standard`, `moisture`, `fire_x`), Q2–Q4 finish levels, corner beads, acoustic wool + `DrywallCutaway3D`.
  - European 35 mm hinge/hardware BOM (`CabinetHardwareSummary`) + `CabinetBox3D`.
- [x] **Wave 3 — Hardscape, Roofing, Stairs & Interior Surfaces (`paver-patio.ts`, `roofing.ts`, `stairs.ts`, `flooring.ts`, `tile.ts`)**:
  - Pedestrian vs driveway load classes, 2% slope drop, soldier border, sealer + 5-layer `InstancedMesh` `PaverPatioCutaway3D`.
  - OSB roof decking, starter strip, ridge vent, pipe boots + `RoofingCutaway3D` (`gable` / `hip` / `shed`).
  - Handrails & balusters, concrete landing pad + notched `StairStringer3D`.
  - Vapor barrier, self-leveler & stair nosings in `flooring.ts`; waterproofing membrane, leveling clips, Schluter edge trim & silicone caulk in `tile.ts`.
- [x] **Wave 4 — Exterior Envelope & Kitchen Stone (`fence.ts`, `siding.ts`, `countertop.ts`)**:
  - Fence Pro (gravel post drainage base, weather post caps, rot kickboard, exterior stain, gate anti-sag hardware) + `FenceCutaway3D` + Paver Patio KPI spacing polish.
  - Siding & Cladding Pro (ventilated rainscreen furring strips, continuous exterior rigid foam, butyl window/door flashing & seam tape, perimeter caulk) + `SidingCutaway3D`.
  - Countertop & Backsplash Pro (edge profiles incl. mitered waterfall, CNC fabrication fees, plywood sub-top sheets, penetrating sealer/oil, miter seams) + `CountertopCutaway3D`.
- [x] **Wave 5 — Interior Finishing & Thermal Envelope (`insulation.ts`, `paint.ts`, `baseboard-trim.ts`, `wallpaper.ts`)**:
  - Insulation Pro (air sealing foam/caulk, rafter vent eave baffles, crawlspace support wires) + `InsulationCutaway3D` (via shared `three-studio.ts` & `CutawayHudBar`).
  - Paint Pro (sheen levels, primer types, doors & trim enamel) + `PaintRoom3D`.
  - Baseboard & Crown Trim Pro (quarter-round shoe molding, trim adhesive, acrylic caulk + filler) + `TrimCutaway3D`.
  - Wallpaper Pro (lining paper, hanging tool kit, explicit per-roll efficiency breakdown).
- [x] **Wave 6 — MEP & Sitework Engineering (`lighting.ts`, `hvac.ts`, `wire-gauge.ts`, `landscape.ts`)**:
  - Lighting Layout Pro (dimmer switch & Romex wiring toggles, beam angle overlap) + `LightingRoom3D`.
  - HVAC BTU Pro (SEER2 efficiency rating, electricity rate, annual operating cost & 14-SEER savings breakdown).
  - Wire Gauge & Voltage Drop Pro (ambient temp derating factors, PVC/EMT conduit & junction box sticks + inline Voltage Drop vs Run Distance curve).
  - Mulch, Gravel & Soil Pro (compaction settling allowance, perimeter landscape edging kits) + `LandscapeCutaway3D`.
- [x] **Wave 7 — Workshop & Timber Fabrication Pro (`panel-cut.ts`, `linear-cut.ts`, `board-foot.ts`)**:
  - 2D Sheet Cut Pro (`comparePanelGrainRotation` live grain-lock vs rotation sheet savings pill).
  - 1D Linear Cut Pro (miter kerf extra allowance + `salvageableOffcutList` inventory badges ≥ 300 mm).
  - Board Foot Pro (`computeBoardFootSpeciesWeight` species dry weight `kg`/`lb` + S4S planing reserve).
- [x] **Wave 8 — High-Demand Construction Expansion (26+ Tools)**:
  - Brick & CMU Block Masonry Pro + 3D wall/footing cutaway (`/calculators/brick-block-calculator`).
  - Asphalt & Driveway Paving Pro + 3D compacted sub-base cutaway (`/calculators/asphalt-calculator`).
  - Gutter & Downspout Drainage Pro (`/calculators/gutter-calculator`).

---

## Phase B — Unified Contractor Workflow, Project Model & Pro PDFs (Waves 9–14)

- [x] **Wave 9 — Shared 3D Architectural Engine (`three-studio.ts`) & `CutawayHudBar.svelte`**:
  - Extract shared WebGL setup, PMREM environment, `PCFSoftShadowMap`, theme observer, synchronous `ResizeObserver`, resource disposal, and accessible HUD bar across all 3D cutaways.
- [x] **Wave 10 — Unified Project & Revision Model (`project-model.ts` + Dexie v2)**:
  - `Project → Zone → Opening → TakeoffLine → QuoteRevision` with immutable snapshots, project-locked currency (`USD` / `GBP` / `EUR`), minor-unit money, and revision history.
- [x] **Wave 11 — Room Quote 2.0 (1 Measurement → 8 Trades + Multi-Room Rollup)**:
  - Expand `RoomTakeoffWorkspace.svelte` so one room measurement feeds Framing, Drywall, Paint, Flooring, Tile, Trim, Insulation, and Lighting into one consolidated BOM & quote.
- [x] **Wave 12 — Custom Pricebooks, Markup Rules & Trade Templates**:
  - User-editable unit pricing, labor rates, VAT/sales tax %, overhead & profit %, supplier CSV pricebook import/export, and full JSON workspace backup/restore.
- [x] **Wave 13 — Branded Field PDF Engine 2.0 + Unicode Fonts**:
  - Embed Unicode font via `@pdf-lib/fontkit`, unified Field-Manual/Job-Ticket PDF layout, company branding header, Client Quote vs Shop Order mode, `DRAFT` watermark for unpriced lines, and interactive `?s=` QR link.
- [x] **Wave 14 — Single-Snapshot Document Parity & `@media print`**:
  - Ensure identical snapshot math and pricing across UI, Project BOM, CSV export, PDF quote, and `?s=` share URLs, plus clean `@media print` job-ticket stylesheets.

---

## Phase C — Performance, Security, Accessibility, Localization & Launch Gate (Waves 15–20)

- [x] **Wave 15 — Mobile Performance & Core Web Vitals Sprint (Mobile ≥ 90, TBT < 200 ms)**:
  - Defer heavy islands, isolate Three.js / `pdf-lib` / Dexie into strict on-demand chunks, eliminate hydration main-thread spikes.
- [x] **Wave 16 — AI Takeoff Security, Cloudflare Turnstile & Blueprint Assistant 2.0**:
  - Server-side Turnstile verification, per-IP Worker rate limiting, strict upstream timeouts, direct Room Quote 2.0 population, graceful offline fallback.
- [x] **Wave 17 — WCAG 2.1 AA Accessibility & Outdoor Field-Use Mobile UX**:
  - Modal focus traps, `prefers-reduced-motion` support, skip-links, 44×44 px touch targets, high-contrast heading hierarchy & keyboard audit.
- [x] **Wave 18 — Complete Market Localization (`US` → `UK` → `DE`)**:
  - Locale-aware decimal comma (`3,5 m`) parsing/tests for DE/ES/PL, honest reference-check wording (no false code-compliance claims), localized DE flagship pages with DIN standards & `€`.
- [x] **Wave 19 — Embeddable Partner Widgets 2.0 (`/widgets`) & Static OG Previews**:
  - Self-serve brand tint, theme, region lock, compact/full preview, zero-tracking badge, clean attribution link, and dedicated static OG cards per flagship tool.
- [x] **Wave 20 — Pro Launch Readiness, Telemetry & Automated Playwright E2E Release Gate**:
  - Honest `/pro` live-vs-early-access split, "Request Free Takeoff Audit" CTA, privacy-safe funnel telemetry, Privacy/Terms legal polish, and automated E2E + visual regression suite.

---

## Phase D — Monetization Engine, Hosted Client Quotes, Multi-Language & Organic Growth (Waves 21–30)

- [x] **Wave 21 — Hosted Interactive Client Quotes (`/q/<id>`) + Mobile E-Signature (`worker.ts`, `worker-quotes.ts`)**:
  - Publish sanitized client quote snapshots (`WAITLIST_KV`, 90d TTL) with interactive HTML5 signature pad, instant approval persistence, and status polling from `/projects`.
- [x] **Wave 22 — Programmatic SEO Project Templates (`/templates` + 20 Pre-Filled Job Pages)**:
  - 20 static high-intent templates with exact SI calculations, BOM schedules, FAQs, and 1-click studio launch links.
- [x] **Wave 23 — 5-Language i18n Engine (`EN/DE/ES/PL/FR`) + Native Quote PDFs + `scripts/i18n-sync.mjs`**:
  - Decoupled UI/PDF language selector, localized client quote & shop order PDFs, French `/fr` hub, and automated AI glossary-aware translation CLI.
- [x] **Wave 24 — Multi-Strategy 2D Sheet Nesting Optimizer 2.0 (`panel-cut.ts`)**:
  - Pure zero-DOM TypeScript multi-heuristic search (6+ BSSF/BAF strategies, `< 50 ms` on 250+ parts) with sheet-savings comparison badge.
- [x] **Wave 25 — PDF Engine 3.0 (Vector QR Code, White-Label Toggle & QuickBooks CSV) (`qr-matrix.ts`, `pdf-export.ts`)**:
  - Pure TypeScript Reed-Solomon vector QR matrix linking PDF proposals to `/q/<id>`, White-Label PDF mode, and QuickBooks/Excel CSV export.
- [x] **Wave 26 — Initial Bundle Optimization (`concrete-model.ts`)**:
  - Replace static `three` import in `concrete-model.ts` with pure-TS perspective projection (0 eager Three.js imports across `apps/web/src`).
- [x] **Wave 27 — Regional Installation Labor Benchmarks (`labor-benchmarks.ts`)**:
  - Trade-by-trade installation hour estimator with 1-click Auto-Estimate Labor button in Quote mode.
- [x] **Wave 28 — Cross-Device Workspace Sync Code (`/api/sync`)**:
  - Passwordless 6-character encrypted-edge backup transfer between mobile and desktop via Cloudflare KV.
- [x] **Wave 29 — Privacy-Safe Server Funnel Telemetry (`/api/telemetry`)**:
  - Zero-cookie KV daily counters for core conversion milestones.
- [x] **Wave 30 — Final Pro Upgrade, Growth Readiness & Live E2E Gate**:
  - Update `/pro` positioning and run full build + SEO + live production WebGL/Quote verification across all routes.
