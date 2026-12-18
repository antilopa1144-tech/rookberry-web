# Rookberry calculator audit · December 2026

## Scope and evidence

The inventory covers the 23 English calculator routes, six tools and two room planners. Translated pages share engines. Localized copy, local code adoption and product availability require separate review.

Run `pnpm test`, `pnpm --filter @kerfkit/core typecheck`, `pnpm --filter @kerfkit/web exec svelte-check`, `pnpm build` and `pnpm verify:seo`. The local core suite passed 285 tests across 56 files. After the last fence input changes the targeted fence and exterior tests passed again. Svelte reported six warnings and no errors. The 212-page build passed the SEO audit for 185 sitemap URLs.

- `packages/core/tests/numeric-sweep.test.js` exercises 26 engines across US, UK and EU presets. Its 78 cases compare purchase lines across display systems and check selected numeric boundaries for finite results and nonnegative quantities. These invariants cannot detect every wrong coefficient.
- Numerical regressions in `systems-audit`, `bulk-audit`, `room-audit`, `cut-audit` and `exterior-audit` supplement the individual calculator suites. Board feet and cut optimizers have separate input formats.
- The browser layout check covers 31 English routes in light and dark modes at 320, 390, 905 and 1366 CSS pixels. After the first pass, wrap drywall tabs and plan deduction fields. The targeted repeat also covers the new fence controls. These checks use desktop Chrome viewport emulation.

## Calculation inventory

| Calculator | Check or correction | Remaining assumption |
| --- | --- | --- |
| Asphalt | Convert compacted volume to mass, convert units before rounding the order | Supplier density and compaction |
| Baseboard trim | Door deductions, stock lengths, saw loss and miters | Confirm the joint layout |
| Board foot | 10 boards of 1 × 6 inches × 8 feet total 40 BF, round extra pieces per size | Nominal dimensions and approximate species density |
| Brick and block | Modular face area, wythes, bond and allowance. A fully open wall yields zero units and bags | Actual joints, special units, reinforcement and footing design |
| Concrete | Mixing water follows cement batched. Round joint spacing down within the stated rule | Bag yield, water and joint design depend on mix and placement |
| Countertop and backsplash | Deduct corners, count full-width strips and joins, retain precision through yield. A 3.957 m² top with 10% extra exceeds 4.352 m² usable | Linear stock assumes joints. The 85% slab yield cannot prove a nesting layout |
| Deck | Retain cut precision, account for kerf and whole joist capacity, share rail corners and flag ill-fitting posts | Approximate 28 mm decking and market-specific dropped beam and joist depths. Spans, supports and guards need independent checks |
| Drywall | Subtract openings, separate board layers from exposed tape and primer | Board arrangement and finish allowance |
| Fence | Deduct gate spans before rounding each run. A 5 m plus 2 m fence with a 1 m gate at 2 m spacing needs three fixed bays and five posts | Connected open runs. Each gate goes at the end of the longest remaining run. Separate gate leaves. Burial and bag quantities are allowances |
| Flooring | Net rectangular or L-shaped area, plank clipping and carton counts | Confirm stagger and minimum offcuts |
| Gutter | Count outlets separately on each eave and convert rainfall to L/s | Local design rain and manufacturer's flow tables |
| HVAC | Select capacity at or above the modeled load. Empty and zero electricity rates are distinct | Preliminary load model. Verify Manual J/S or local calculations and equipment nameplate |
| Insulation | Shared wall deductions, layer resistance and reciprocal U-value, no purchase at zero coverage | Layer performance excludes thermal bridges and other assembly layers |
| Mulch and gravel | Convert volume and weight before rounding purchase increments | Product density, moisture and settlement |
| Paint | Reuse measured openings and ceiling geometry across trades | Surface porosity, coats and label coverage |
| Paver patio | Preserve base volume, order US bedding sand in half cubic yards | Bed and base thickness depend on site and loading |
| Roofing | Correct hip direction and pyramid ridges, suppress low-slope shingles, distinguish metal area from panel counts | Check actual product coverage, membrane details and local requirements |
| Siding | Deduct openings without reserving a fictitious square metre | Trim profile, fastening schedule and usable exposure |
| Stair stringer | Check unrounded rise, going, pitch and stock fit | Only selected geometry rules. Verify headroom, nosing, handrails and structure separately |
| Tile | Coverage and package boundaries. Room planner uses net area for L shapes | Equivalent rectangle in combined takeoff cannot predict exact L-shaped cuts |
| Wall framing | Keep market timber dimensions, double header cuts and kerf consistent | Structural sizing depends on openings, spans and loads |
| Wallpaper | Reject rolls too short for a single required drop | Match type and product repeat |
| Wire gauge | Temperature bands, voltage drop and next breaker against available ampacity. Expose unsupported results | Selected conductor tables and installation assumptions only. Confirm local code, terminals, grouping, fault protection and equipment ratings |

## Other tools

- Room takeoff uses measured openings and a shared ceiling. A 6 × 4 m room with a 2 × 2 m corner cutout, 2.5 m walls, one 1.2 × 2 m door and a 2 × 1.5 m window yields 44.6 m² net wall, 20 m² ceiling and 64.6 m² combined. Wall trades are excluded when openings consume the walls.
- 3D room planner clips and unions openings, deducts doors from trim and uses the north wall for feature slats. Lighting uses net area in the combined estimate. Confirm luminaire positions and photometrics.
- Linear and sheet optimizers preserve unplaced demand and block incomplete estimates. Regression cases include a 0.002 mm shortfall and 415 parts against a 400-part layout limit. A feasible heuristic packing need not be globally optimal.
- Cabinet generator uses unrounded edge length in pricing. Verify joinery and actual panel thickness before fabrication.
- Plan takeoff applies per-trace waste and groups deductions by room and trade. Check scale and a second known dimension on the source plan. AI takeoff tests exercise parsing and calculation handoff. No live model accuracy benchmark was performed.

## Reference boundaries

- [NIST conversion factors](https://www.nist.gov/pml/us-surveyfoot/revised-unit-conversion-factors) and [QUIKRETE concrete mix data](https://www.quikrete.com/pdfs/spec_data-concretemix.pdf) inform units and example bag yields. [NRMCA CIP 6](https://www.nrmca.org/wp-content/uploads/2021/01/06pr.pdf) discusses joint layout. [CMHA TEK 04-02A](https://www.cmha.org/resource/tek-04-02a/) discusses masonry estimation.
- [GAF R-127](https://www.gaf.com/en-us/document-library/documents/technical-bulletins-%26-notes/r-127-shingle-application-on-low-slopes.pdf) describes shingle slope restrictions. [AWC DCA 6](https://web-media.awc.org/wp-content/uploads/2022/02/17210514/AWC-DCA62015-DeckGuide-1804.pdf) illustrates why a deck takeoff requires separate structural review.
- [2021 IRC R311](https://codes.iccsafe.org/s/IRC2021P3/chapter-3-building-planning/IRC2021P3-Pt03-Ch03-SecR311.7.5.1) and [England Approved Document K, Table 1.1](https://assets.publishing.service.gov.uk/government/uploads/system/uploads/attachment_data/file/996860/Approved_Document_K.pdf#page=15) inform selected stair checks. The England private stair check uses 150–220 mm rise, 220–300 mm going and a maximum 42° pitch. EU is a planning preset.
- [Cerrowire](https://www.cerrowire.com/products/resources/tables-calculators/ampacity-charts/), [Southwire](https://www.southwire.com/medias/sys_master/installation-manuals/installation-manuals/hca/hff/8887676010526/MC-Installation-Guide-Southwire.pdf#page=31) and [Schneider Electric, G20](https://www.electrical-installation.org/enwiki/General_method_for_cable_sizing) are table references. The metric selection assumes method C, PVC 70 °C and three loaded conductors. [ENERGY STAR room AC guidance](https://www.energystar.gov/products/room_air_conditioners) provides context for preliminary sizing.

This is an engineering software review. No jurisdiction-wide approval, product certification or site-specific structural or electrical design is implied.
