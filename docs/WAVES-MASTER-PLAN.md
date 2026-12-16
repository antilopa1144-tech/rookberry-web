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
- [ ] **Wave 6 — MEP & Sitework Engineering (`lighting.ts`, `hvac.ts`, `wire-gauge.ts`, `landscape.ts`)**:
  - Lighting Layout Pro (target lux/fc by room task, spacing-to-mounting ratio, fixture beam overlap) + 3D room cone preview.
  - HVAC BTU Pro (envelope heat loss/gain breakdown: windows, glazing, orientation, duct sizing estimate).
  - Wire Gauge & Voltage Drop Pro (NEC / BS 7671 / IEC conduit fill & ambient derating + voltage-drop curve chart).
  - Mulch, Gravel & Soil Pro (compaction settling factor, weed barrier fabric, edging stakes) + 3D layered bed cutaway.
- [ ] **Wave 7 — Workshop & Timber Fabrication Pro (`sheet-cut.ts`, `linear-cut.ts`, `board-foot.ts`)**:
  - 2D Sheet Cut Pro (grain-lock vs rotate side-by-side comparison, per-edge banding allowance, rip/crosscut sequence, batch DXF, 3D stack preview).
  - 1D Linear Cut Pro (multi-length stock optimizer, miter kerf compensation, offcut salvage inventory).
  - Board Foot Pro (`4/4`–`16/4` rough vs S4S, planing loss, species density payload warning, send-to-1D-cut link).
- [ ] **Wave 8 — High-Demand Construction Expansion (26+ Tools)**:
  - Brick & CMU Block Masonry Pro + 3D wall/footing cutaway (`/calculators/brick-block-calculator`).
  - Asphalt & Driveway Paving Pro + 3D compacted sub-base cutaway (`/calculators/asphalt-calculator`).
  - Gutter & Downspout Drainage Pro (`/calculators/gutter-calculator`).

---

## Phase B — Unified Contractor Workflow, Project Model & Pro PDFs (Waves 9–14)

- [ ] **Wave 9 — Shared 3D Architectural Engine (`three-studio.ts`) & `CutawayHudBar.svelte`**:
  - Extract shared WebGL setup, PMREM environment, `PCFSoftShadowMap`, theme observer, synchronous `ResizeObserver`, resource disposal, and accessible HUD bar across all 3D cutaways.
- [ ] **Wave 10 — Unified Project & Revision Model (`project-model.ts` + Dexie v2)**:
  - `Project → Zone → Opening → TakeoffLine → QuoteRevision` with immutable snapshots, project-locked currency (`USD` / `GBP` / `EUR`), minor-unit money, and revision history.
- [ ] **Wave 11 — Room Quote 2.0 (1 Measurement → 8 Trades + Multi-Room Rollup)**:
  - Expand `RoomTakeoffWorkspace.svelte` so one room measurement feeds Framing, Drywall, Paint, Flooring, Tile, Trim, Insulation, and Lighting into one consolidated BOM & quote.
- [ ] **Wave 12 — Custom Pricebooks, Markup Rules & Trade Templates**:
  - User-editable unit pricing, labor rates, VAT/sales tax %, overhead & profit %, supplier CSV pricebook import/export, and full JSON workspace backup/restore.
- [ ] **Wave 13 — Branded Field PDF Engine 2.0 + Unicode Fonts**:
  - Embed Unicode font via `@pdf-lib/fontkit`, unified Field-Manual/Job-Ticket PDF layout, company branding header, Client Quote vs Shop Order mode, `DRAFT` watermark for unpriced lines, and interactive `?s=` QR link.
- [ ] **Wave 14 — Single-Snapshot Document Parity & `@media print`**:
  - Ensure identical snapshot math and pricing across UI, Project BOM, CSV export, PDF quote, and `?s=` share URLs, plus clean `@media print` job-ticket stylesheets.

---

## Phase C — Performance, Security, Accessibility, Localization & Launch Gate (Waves 15–20)

- [ ] **Wave 15 — Mobile Performance & Core Web Vitals Sprint (Mobile ≥ 90, TBT < 200 ms)**:
  - Defer heavy islands, isolate Three.js / `pdf-lib` / Dexie into strict on-demand chunks, eliminate hydration main-thread spikes.
- [ ] **Wave 16 — AI Takeoff Security, Cloudflare Turnstile & Blueprint Assistant 2.0**:
  - Server-side Turnstile verification, per-IP Worker rate limiting, strict upstream timeouts, direct Room Quote 2.0 population, graceful offline fallback.
- [ ] **Wave 17 — WCAG 2.1 AA Accessibility & Outdoor Field-Use Mobile UX**:
  - Modal focus traps, `prefers-reduced-motion` support, skip-links, 44×44 px touch targets, high-contrast heading hierarchy & keyboard audit.
- [ ] **Wave 18 — Complete Market Localization (`US` → `UK` → `DE`)**:
  - Locale-aware decimal comma (`3,5 m`) parsing/tests for DE/ES/PL, honest reference-check wording (no false code-compliance claims), localized DE flagship pages with DIN standards & `€`.
- [ ] **Wave 19 — Embeddable Partner Widgets 2.0 (`/widgets`) & Static OG Previews**:
  - Self-serve brand tint, theme, region lock, compact/full preview, zero-tracking badge, clean attribution link, and dedicated static OG cards per flagship tool.
- [ ] **Wave 20 — Pro Launch Readiness, Telemetry & Automated Playwright E2E Release Gate**:
  - Honest `/pro` live-vs-early-access split, "Request Free Takeoff Audit" CTA, privacy-safe funnel telemetry, Privacy/Terms legal polish, and automated E2E + visual regression suite.
