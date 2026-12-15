# Rookberry — Public Launch Pack (Show HN, Reddit, Product Hunt)

Ready-to-paste, non-promotional English posts designed to earn genuine early traffic, contractor/woodworker feedback, and authoritative backlinks. Every link uses UTM parameters so you can measure which channel brings real users in Cloudflare Web Analytics.

---

## 1. Show HN (Hacker News)

- **URL:** `https://rookberry.com/?utm_source=hackernews&utm_medium=showhn&utm_campaign=launch`
- **Title (under 80 chars):**
  `Show HN: Rookberry – Local-first construction takeoffs, 2D cut maps & PDF quotes`

- **First Comment (post immediately after submitting):**
```text
Hi HN — I built Rookberry (https://rookberry.com), a local-first web workspace for residential remodeling takeoffs, 2D plywood/sheet cut-list optimization, and client quote PDFs across US Imperial (1/16"), UK, and EU Metric standards.

Most online construction calculators are ad-heavy single-purpose forms that force you to re-enter the same room dimensions four times and give you numbers you can't hand to a client. I wanted something closer to a digital field manual that runs locally in the browser with zero login wall.

A few architecture choices that might be interesting here:

1. Strictly SI core, localized at the edges: All 27 calculators live in a zero-DOM TypeScript package running internally in mm, m², m³, kg, and L. Regional presets (US 4×8 ft drywall & 16" OC studs, UK 1200×2400 mm boards, EU DIN 1250×2000 mm & 625 mm profiles) pass physical dimensions into the same formulas, and rounding happens only upward at discrete store packaging (sheets, boxes, buckets, bags).

2. "AI translates messy input; deterministic math does the numbers": I wired Cloudflare Workers AI (Llama 3.3 70B, Llama 4 Scout Vision, Whisper Large v3 Turbo) strictly as an intake/drafting layer — never for arithmetic. On /planners/room-takeoff you can upload a floor-plan or sketch photo, paste a messy WhatsApp message, or dictate room specs; on /tools/sheet-cut-optimizer you can snap a photo of a handwritten cut list; on /projects you can scan a store receipt photo into your local Price Book. The model outputs clamped SI JSON that feeds our deterministic calculators, with a review/undo step before anything is calculated.

3. Client-side Unicode PDFs & local IndexedDB: Everything saves in browser IndexedDB (projects, custom supplier Price Book, quote revisions, portable .rookberry.json backups). PDFs are generated 100% client-side with pdf-lib + @pdf-lib/fontkit subsetted IBM Plex fonts (so € / £ / Polish / German / Spanish characters render natively) plus optional contractor company logo upload.

4. Stack: Astro 7 static output + Svelte 5 islands + Tailwind CSS v4 + Web Worker 2D guillotine nesting + Cloudflare Workers Static Assets. Self-hosted fonts (zero Google Fonts calls) and cookieless analytics.

Would love feedback from anyone who does woodworking, remodeling, or builds local-first tools — especially on edge cases in the 2D sheet optimizer, CNC DXF export, or room-to-quote flow:
- 4-trade Room Quote: https://rookberry.com/planners/room-takeoff
- 2D Plywood Cut Optimizer (DXF + Part Labels): https://rookberry.com/tools/sheet-cut-optimizer
- Parametric Cabinet & Bookshelf Box Generator: https://rookberry.com/tools/cabinet-box-generator
```

---

## 2. Reddit — r/woodworking & r/cabinetry

*(Check subreddit self-promotion rules before posting; lead with usefulness and answer every comment.)*

- **Title:**
  `I built a free 2D plywood cut-list optimizer + cabinet box generator with CNC DXF export, printable part labels, and photo scan (no login)`

- **Body:**
```text
I got tired of clunky sheet-cutting tools that hide PDF, DXF, or part-label export behind a paywall or ignore fractional inches like 23-1/2", so I built a free browser-based 2D plywood/MDF cut optimizer and parametric cabinet box generator:

- 2D Sheet Cut Optimizer: https://rookberry.com/tools/sheet-cut-optimizer?utm_source=reddit&utm_medium=woodworking
- Cabinet & Bookshelf Cut-List Generator (1-click handoff to 2D nesting): https://rookberry.com/tools/cabinet-box-generator?utm_source=reddit&utm_medium=woodworking

What it does:
- Standard US (4×8 ply, 5×5 Baltic Birch, 49×97 MDF), UK (2440×1220), and EU (2500×1250, 2800×2070) sheet presets — or any custom size
- Fractional inches (1/16"), decimal inches, or mm
- Guillotine rip/crosscut nesting with adjustable saw kerf and factory edge trim
- Global OR per-part 90° grain locking (so drawer fronts keep grain direction while hidden carcass panels rotate to save a sheet)
- Paste directly from Excel/Google Sheets CSV — OR click "Photo / Notes" to upload a photo of a handwritten cut list and preview the extracted dimensions before nesting
- Direct AutoCAD R12 CNC DXF export (mm or inches, separate STOCK_SHEET / CUT_PARTS / REUSABLE_OFFCUTS / PART_LABELS layers) for VCarve, Fusion 360, LightBurn, and AutoCAD
- Printable 3×8 Shop Part Labels PDF with visual edge-banding edge diagrams + US Letter / A4 shop diagram PDF with checkboxes
- Parametric Cabinet Box Generator (bookshelf, base, wall, credenza; butt/dado/top-over joinery; shelves, dividers, toe-kick, rabbet back, frameless doors) that sends the full cut list straight into the 2D optimizer in 1 click

Everything runs locally in your browser (no account required). If you spot any nesting, DXF, or joinery edge case I should add, drop a comment and I'll patch it.
```

---

## 3. Reddit — r/Carpentry, r/Contractors & r/HomeImprovement

- **Title:**
  `Free tool I made: measure a room once → get Drywall, Paint, Floor Tile & Baseboard quantities + a client quote PDF with your logo`

- **Body:**
```text
One thing that always bugged me when estimating a bedroom or bathroom remodel is typing the exact same room dimensions into 4 separate calculators (drywall, paint, tile, baseboard), then copying everything into a spreadsheet to quote a client.

So I built a single room-to-quote workspace that's completely free with no account wall:

https://rookberry.com/planners/room-takeoff?utm_source=reddit&utm_medium=contractors

How it works:
- Enter room length, width, ceiling height (rect or L-shape), doors & windows once — or upload a floor-plan/sketch photo, paste messy jobsite notes, or dictate by voice to pre-fill the dimensions
- Toggle any combination of Drywall, Paint, Floor Tile, and Baseboard Trim (doors/windows are deducted appropriately per trade)
- Compare Tight (+5%), Recommended (+10%), and Safe (+15%) waste scenarios with full math proof
- Push multiple rooms into /projects (grouped by room with per-room subtotals in the PDF), scan a store receipt photo into your local Price Book, run a "Check Missing Items" pass for forgotten consumables, add markup + labor + Sales Tax/VAT, upload your company logo, and export a clean Client Proposal PDF

All data stays locally in your browser with portable JSON backup. Would genuinely appreciate feedback from working remodelers on what's still missing for your daily quotes.
```

---

## 4. Product Hunt Launch Kit

- **Tagline (57 chars):**
  `Measure a room once. Quote four trades & 2D cut maps.`

- **Short Description:**
  `Local-first construction takeoff, 2D plywood cut-list optimizer, and contractor quote PDF studio for US Imperial (1/16"), UK, and EU Metric jobsites. Paste jobsite notes, dictate by voice, or scan a handwritten cut-list photo — verified by a deterministic SI math engine.`

- **Topics:** `Productivity`, `Design Tools`, `Developer Tools`, `Artificial Intelligence`

- **Maker First Comment:**
```text
Hey Product Hunt!

I built Rookberry because small remodeling contractors and woodworkers shouldn't have to juggle ad-riddled calculators, spreadsheets, and $150/mo bloated estimating software just to price a bathroom remodel or nest 3 sheets of Baltic birch.

Key things you can try right now with zero signup:
1. Measure Once, Quote Four Trades (/planners/room-takeoff): Shared room geometry drives Drywall, Paint, Tile, and Baseboard simultaneously — with jobsite voice dictation and messy notes intake.
2. 2D Plywood & Sheet Cut Optimizer (/tools/sheet-cut-optimizer) + Cabinet Box Generator (/tools/cabinet-box-generator): Parametric carcass parts (butt/dado joinery), guillotine nesting with saw kerf & grain locking, AutoCAD R12 CNC DXF export, 3×8 printable Part Labels PDF, and sketch photo scanning.
3. Branded Client Proposal PDFs (/projects): Add markup, labor, Sales Tax/VAT, upload your company logo, draft Scope & Exclusions with one click, and export Letter or A4 Job-Ticket PDFs right in the browser.

All 27 core studios are free forever and run locally in your browser. We're also opening Early Access for Rookberry Pro (/pro) for contractors who want cloud sync and shared crew price books.

I'd love your honest feedback on the workflow!
```

- **4 Recommended Screenshots for Product Hunt Gallery (1270×760):**
  1. `https://rookberry.com/` — Field Manual Hero + Live 4-Trade Job Ticket.
  2. `https://rookberry.com/planners/room-takeoff` — Shared Room Floor Plan + Voice/Notes Quick Fill + 4 Trades.
  3. `https://rookberry.com/tools/sheet-cut-optimizer` — 2D Plywood Guillotine Nesting Map + Photo/Notes Scanner.
  4. `https://rookberry.com/projects` — Client Quote Preview + Company Logo + Downloaded Field Job Ticket PDF side-by-side.

---

## 5. Launch-Day 20-Minute Execution Checklist

1. **Bing Webmaster Tools** (`bing.com/webmasters`): click *Import from Google Search Console* (feeds Bing, DuckDuckGo, and ChatGPT Search).
2. **Post Show HN** on Tuesday–Thursday between `13:00–15:30 UTC` (morning US East Coast).
3. **Post in `r/woodworking`** on a separate day (24–48h later) so you can reply promptly to every comment.
4. **Watch Cloudflare Web Analytics + KV `rookberry-waitlist`** for signups on `/pro` and follow up personally with every contractor who leaves a note.
