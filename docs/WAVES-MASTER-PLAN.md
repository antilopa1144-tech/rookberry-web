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

---

## Phase E — Blueprint Takeoff, Quote Pipeline 2.0, Deep i18n, 40 Templates & 3D .GLB Export (Waves 31–40)

- [x] **Wave 31 — Blueprint & Floorplan Takeoff Math Core (`plan-takeoff.ts`)**:
  - Pure zero-DOM SI scale calibration (`mm/px`), Shoelace polygon areas with deductions, perimeter polylines, marker pin counts, and US/UK/EU purchase BOM generation.
- [x] **Wave 32 — Interactive PDF / Image Blueprint Canvas + Dynamic PDF.js (`blueprint-loader.ts`, `PlanTakeoffStudio.svelte`)**:
  - Lazy client-only `pdfjs-dist` worker loading, multi-page PDF switching, vector architectural starter plans, zoom/undo, and interactive drawing modes.
- [x] **Wave 33 — Annotated Blueprint PDF Export & Studio Route (`/tools/plan-takeoff`)**:
  - Color-coded blueprint PNG embedded in US Letter / A4 PDF takeoff reports (`downloadAnnotatedPlanPdf`), 1-click Project BOM export, and full 5-language catalog entry.
- [x] **Wave 34 — Batch 9 Verification & Live `/tools/plan-takeoff` QA**:
  - Full test, typecheck, build, SEO gate, and live production desktop + mobile QA.
- [x] **Wave 35 — Quote Pipeline 2.0 Edge Backend (`worker.ts`, `worker-quotes.ts`, `quote-pipeline.ts`)**:
  - `/q/<id>` view tracking, contractor info, deposit schedule + HTTPS payment CTA, Change Orders (`editToken` protected + 1-click client approval), client comments, SSRF-safe HTTPS webhooks, and Email+Passcode Cloud Workspace endpoints.
- [x] **Wave 36 — Quote Pipeline UI & Cloud Workspace Account (`ProjectBomWorkspace.svelte`, `db.ts`, `pro.astro`)**:
  - Live Viewed/Signed status badge, Change Order creator, client notes thread, webhook alert tester, and 365-day persistent cloud account sync.
- [x] **Wave 37 — Batch 10 Verification, Live `/q/<id>` Pipeline QA & Route Order Fix**:
  - Live E2E test of deposit terms, Change Orders, client comments, signature approval, and refresh pipeline in `/projects`.
- [x] **Wave 38 — Deep Flagship Studio i18n & 6 Native EU SEO Calculator Pages**:
  - Extended 5-language dictionary wired live into 6 flagship studios (`Concrete`, `Tile`, `Deck`, `Drywall`, `Room Quote`, `Sheet Cut`) + native `/de/betonrechner`, `/de/fliesenrechner`, `/fr/calculateur-beton`, `/fr/calculateur-carrelage`, `/es/calculadora-hormigon`, `/es/calculadora-azulejos`.
- [x] **Wave 39 — 40 Worked SEO Templates & Lazy 3D `.GLB` Export (`project-templates.ts`, `glb-export.ts`)**:
  - Expanded programmatic `/templates` catalog to 40 real-world builds and wired lazy `GLTFExporter` `.glb` export across `FloorCutaway3D`, `DeckCutaway3D`, `ConcreteCutaway3D`, and `Room3DPlanner`.
- [x] **Wave 40 — Bundle Hygiene Audit, Master Deploy & Final Live Production QA**:
  - Verified zero eager `three` / `pdfjs-dist` imports, full monorepo verification, Cloudflare deploy, and live desktop/mobile browser QA across all new flagship routes.

## Phase F — DeepSeek V4.1 Flash AI, Offline PWA, Photo Markup, Trade Assemblies, 14 EU Pages & B2B Partner Portal (Waves 41–50)

- [x] **Wave 41 — DeepSeek V4.1 Flash Multi-Engine AI Core (`worker.ts`, `deploy-cloudflare.yml`)**:
  - Integrated DeepSeek V4.1 Flash (`deepseek-flash` Multimodal + JSON mode) as primary AI provider with automatic Workers AI fallback and GitHub Actions secret synchronization.
- [x] **Wave 42 — Hybrid Blueprint Auto-Takeoff (`plan-cv.ts`, `/api/ai/plan-detect`, `PlanTakeoffStudio.svelte`)**:
  - Combined fast zero-DOM Canvas flood-fill polygon detection with DeepSeek Vision room labeling, scale calibration, door/fixture pin placement, and offline CV fallback.
- [x] **Wave 43 — Batch 12 Deploy & Live Auto-Takeoff QA**:
  - Verified `aiProvider: "deepseek-v4.1-flash"` on live `/api/health` and live browser AI plan auto-detection on `/tools/plan-takeoff`.
- [x] **Wave 44 — Offline-First Jobsite PWA (`public/sw.js`, `BaseLayout.astro`, `WorkspaceLayout.astro`, `RegionalBar.svelte`)**:
  - Added Service Worker caching static assets (stale-while-revalidate) and calculator pages (network-first fallback) while keeping `/api/*` and `/q/*` network-only, plus live offline status indicator.
- [x] **Wave 45 — Jobsite Photos & Freehand Markup + PDF & Hosted Quote Embed (`db.ts`, `JobsitePhotoMarkup.svelte`, `pdf-export.ts`, `worker-quotes.ts`)**:
  - Added Dexie `v4` `projectPhotos` storage, compressed upload & pointer stroke markup editor (up to 4 photos/project), 2-column grid embedding in Client Proposal PDFs and `/q/<id>` quotes.
- [x] **Wave 46 — Regional Starter Trade Assemblies & Custom BOM Kits (`starter-assemblies.ts`, `AssembliesBar.svelte`, `ProjectBomWorkspace.svelte`)**:
  - Added US/UK/EU starter remodel kits, custom saved BOM kits in IndexedDB, workspace backup inclusion, and live 1-click insertion into `/projects`.
- [x] **Wave 47 — Deeper Studio Localization & 8 Additional Native EU Calculators**:
  - Extended 5-locale UI strings (`58` keys), added `initialMarket` to `DeckStudio` and `DrywallStudio`, launched `/de/terrassenrechner`, `/de/trockenbaurechner`, `/fr/calculateur-terrasse`, `/fr/calculateur-placo`, `/es/calculadora-tarima`, `/es/calculadora-pladur`, `/pl/kalkulator-betonu`, and `/pl/kalkulator-plytek` (`14` native EU routes total).
- [x] **Wave 48 — B2B Partner & Supplier Widget Portal (`/partners`, `PartnerWidgetConfigurator.svelte`, `EmbedLayout.astro`)**:
  - Added HTTPS-validated `?partner=&ctaUrl=` store CTA bar in `EmbedLayout` and self-serve supplier iframe configurator on `/partners`.
- [x] **Wave 49 — Bundle Hygiene & Full Monorepo Verification**:
  - Confirmed zero eager `three` / `pdfjs-dist` imports, `58/58` i18n parity, unit tests, Astro/TS typecheck, static build, and SEO audit.
- [x] **Wave 50 — Master Phase F Production Deploy & Multi-Page Live QA**:
  - Deployed Batch 14 to Cloudflare Workers and verified live desktop & mobile experiences across AI plan takeoff, `/partners`, native DE/PL calculators, and `/projects`.

## Phase G — SEO / AEO / GEO Dominance & DeepSeek Estimating Agent (Waves 51–60)

- [x] **Wave 51 — GEO AI-Crawler Package (`robots.txt.ts`, `llms.txt.ts`, `llms-full.txt.ts`)**:
  - Explicit AI search crawler allow rules (`OAI-SearchBot`, `ChatGPT-User`, `PerplexityBot`, `ClaudeBot`, `Applebot-Extended`, `Google-Extended`), comprehensive `/llms.txt` v2, and full SI formulas & concrete/drywall/code corpus at `/llms-full.txt`.
- [x] **Wave 52 — Automated `BreadcrumbList`, Global Schema & Missing `FAQPage` Coverage**:
  - Extracted shared `seo-schema.ts`, added automatic `BreadcrumbList` in `BaseLayout` & `WorkspaceLayout`, upgraded guides to `TechArticle`, added `SearchAction` on homepage `WebSite`, and added visible `FAQPage` coverage across `ai-takeoff`, `room-3d`, and all 14 native EU calculators.
- [x] **Wave 53 — `/standards` E-E-A-T Hub, Topic Clusters, IndexNow & Stricter SEO Audit**:
  - Launched `/standards` SI math & building codes matrix, `<RelatedResources>` topic clusters in `WorkspaceLayout`, IndexNow post-deploy pinger (`scripts/ping-indexnow.mjs`), and strict JSON-LD / `BreadcrumbList` / `hreflang` validation in `scripts/verify-seo.mjs`.
- [x] **Waves 54–57 — 60 Deterministic Programmatic AEO Answer Pages (`/answers/*`) & CWV Check**:
  - Generated 60 exact slab, drywall, paint, tile, deck, and flooring calculation pages at build time via `@kerfkit/core` (`answer-pages.ts`) with Featured-Snippet Quick Answer Cards, `TechArticle` + `HowTo` + `FAQPage` schema, and topic cross-links.
- [x] **Wave 58 — Deterministic agent executor**
  - Validate plans for 13 task types including linear cuts. Reject incomplete scopes, calculate in core, preserve explicit zeroes and apply the specified quote terms.
- [x] **Wave 59 — Worker and project integration**
  - `POST /api/ai/agent-estimate` uses the configured text model to produce a plan. The Worker runs the calculators. Only the browser resolves matching local Price Book entries and recalculates the quote.
  - Preview uses a best-effort KV counter per IP per UTC day. Three successful requests including clarifications. This is not subscription enforcement or an atomic spending cap.
- [x] **Wave 60 — Estimating preview**
  - Review questions or itemized costs at `/tools/ai-takeoff`. Save the reviewed materials and terms together, then open the new project's Quote tab. Export and publication remain separate user actions.
### Earlier local verification of Phase G (superseded pricing fixture)

- The extended audit caught 29 issues on the prior build, including missing reciprocal alternates and x-default, and missing FAQ markup on the board foot calculator. The updated build contains 211 HTML pages. All 184 sitemap URLs passed the audit, including 23 pages with alternate languages and 150 with FAQPage markup. This checks rendered files only. Indexing, traffic and field CWV require separate evidence.
- The core and Worker have nine focused agent tests. The browser check used the actual Worker handler with a fixture model response and in-memory KV. Test against a real provider before releasing.
- Reproduction case for US pricing. Use a 2.4 × 3.2 m bathroom with a 2.6 m ceiling, no openings, 600 × 600 mm tile on five surfaces, 1.44 m² per box and a local price of $23.37 per box. Add moisture-resistant wall board, two ceiling coats, 18 hours at $75, 15% materials markup and 8% materials tax. With each surface rounded independently, five of 37 lines matched the Price Book. The preview, saved project and two-page PDF showed $3,808.68. This fixture checks consistency, not a supplier quote. A private draft has no public link or QR code.
- [ ] **Release checks for Waves 58–60**
  - Test real provider responses and quota behavior on a staging Worker. Confirm that the bathroom case returns five tile surfaces, moisture board, ceiling paint only, $1,350 labor, 15% markup and 8% tax, including after a clarification. Check the PDF and private sharing flow before release.
  - Confirm authenticated entitlements, provider budget limits and per-account metering before offering increased Pro limits. Production deployment and live verification are pending for this revision.

### Wave 61 — Supplier pricing and organic discovery

- [x] Remove preset material rates and default agent labor charges, markup and tax. The older bathroom amount above is a historical test fixture and must not be used as a price reference.
- [x] Support optional supplier inputs on calculators, all 60 worked answers and all 40 templates. Distinguish missing values from explicit zero. Show only priced subtotals until all rows are reviewed.
- [x] Allow local price matching by product name, unit and currency. Preserve old projects for review. Block incomplete client exports and hosted proposals.
- [x] Add a worked guide to box versus area pricing, visible FAQ answers, reciprocal links to related scenarios and price provenance guidance in both LLM resources.
- [ ] Measure impressions, clicks, calculator opens, priced projects and export completion by landing page and market. Use real Search Console and analytics data before adding more pages. Recheck indexed canonicals and actual field CWV after deployment.
- [ ] Add optional receipt date, pack identifier and supplier to local rates. Warn when packages change. Confirm real demand for cloud accounts and paid plans before enabling billing.
