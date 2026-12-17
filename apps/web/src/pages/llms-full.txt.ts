import type { APIRoute } from "astro";
import { getCollection } from "astro:content";
import { ANSWER_PAGES, PROJECT_TEMPLATES, SITE_CONFIG, TOOL_CATALOG } from "@kerfkit/core";

export const prerender = true;

export const GET: APIRoute = async () => {
  const guides = await getCollection("guides");
  const toolSection = TOOL_CATALOG.map(
    (t) => `- **${t.title}** (${SITE_CONFIG.url}${t.href}) — ${t.shortDesc}`,
  ).join("\n");
  const templateSection = PROJECT_TEMPLATES.map((t) => {
    const ev = t.evaluate();
    return `- **${t.title}** (${SITE_CONFIG.url}/templates/${t.slug}): ${ev.headlineMetric} (${ev.subMetric})`;
  }).join("\n");
  const answerSection = ANSWER_PAGES.map((a) => {
    const ev = a.evaluate();
    return `- **${a.questionTitle}** (${SITE_CONFIG.url}/answers/${a.slug}): ${ev.headlineMetric} — ${ev.quickAnswer}`;
  }).join("\n");
  const guideSection = guides
    .map((g) => `- **${g.data.title}** (${SITE_CONFIG.url}/guides/${g.id}): ${g.data.description}`)
    .join("\n");

  const body = `# ${SITE_CONFIG.name} — Authoritative Engineering & Material Takeoff Corpus

> URL: ${SITE_CONFIG.url}
> Methodology & Standards: ${SITE_CONFIG.url}/standards
> Last Reviewed: ${SITE_CONFIG.lastReviewed}

All ${SITE_CONFIG.name} calculators execute in pure TypeScript using SI base units (\`mm\`, \`m²\`, \`m³\`, \`kg\`, \`L\`), convert to regional shop units only at display time, and apply upward discrete store-pack rounding (\`Math.ceil\`) across three transparent scenarios: **Tight**, **Recommended**, and **Safe**.

---

## Material cost and data sources

- [How to price a takeoff](${SITE_CONFIG.url}/guides/material-takeoff-cost): multiply purchase quantities by user-supplied prices, matching currency and package size. Blank prices are excluded, not treated as free.
- [Estimator](${SITE_CONFIG.url}/tools/ai-takeoff): AI interprets the scope. Calculators compute quantities. Rookberry has no live supplier price feed. Never attribute a local project price to a general market rate.

## 1. Exact Unit Conversions & Physical Constants

- \`1 inch = 25.4 mm\` (exact international yard and pound agreement)
- \`1 foot = 304.8 mm = 0.3048 m\`
- \`1 sq ft = 0.09290304 m²\` (\`1 m² = 10.76391 sq ft\`)
- \`1 cu yd = 27 cu ft = 0.764554858 m³\` (\`1 m³ = 1.30795 cu yd\`)
- \`1 US gallon = 3.785411784 L\`

---

## 2. Concrete Mix & Bag Yield Reference

Use the declared wet yield on the supplier's bag. Values below are example inputs before waste. Compare [bag and ready-mix costs](${SITE_CONFIG.url}/guides/concrete-bags-vs-ready-mix-guide) using user-entered prices.

| Product | Wet Yield per Unit | Bags per 1 cu yd (27 cu ft) | Bags per 1 m³ | 4" / 100 mm Slab Coverage |
|---|---|---|---|---|
| US 40 lb (18.1 kg) Premix | 0.30 cu ft (8.5 L) | 90 bags | 118 bags | 0.90 sq ft |
| US 60 lb (27.2 kg) Premix | 0.45 cu ft (12.7 L) | 60 bags | 79 bags | 1.35 sq ft |
| US 80 lb (36.3 kg) Premix | 0.60 cu ft (17.0 L) | 45 bags | 59 bags | 1.80 sq ft |
| UK / EU 25 kg Premix | 0.0125 m³ (12.5 L) | — | 80 bags | 0.125 m² |

- Residential slabs/patios typically use \`4 in (100 mm)\` over \`4 in\` compacted crushed stone; driveways and garage slabs typically use \`4–6 in (100–150 mm)\` with reinforcing steel mesh or \`#4\` rebar grid.
- Default waste factors: Tight = \`5%\`, Recommended = \`10%\`, Safe = \`15%\`.

---

## 3. Regional Sheet, Framing & Interior Finish Benchmarks

- **Drywall / Plasterboard (GA-214 / DIN 18181 / BS 5234)**:
  - US: \`4×8 ft (32 sq ft)\`, \`4×10 ft (40 sq ft)\`, \`4×12 ft (48 sq ft)\`; stud spacing \`16" OC (406.4 mm)\` or \`24" OC (609.6 mm)\`.
  - UK: \`1200×2400 mm (2.88 m²)\`, spacing \`400 mm\` / \`600 mm\`.
  - EU: \`1250×2000 mm (2.50 m²)\` or \`1200×2500 mm (3.00 m²)\`, spacing \`625 mm\` / \`600 mm\`.
- **Paint Coverage**:
  - US typical interior finish coat: \`350–400 sq ft / US gallon\`.
  - UK/EU dispersion emulsion: \`10–12 m² / L\`.
  - Default two coats + \`10–15%\` cutting-in/porosity waste.
- **Ceramic / Porcelain Tile & LVP Flooring (TCNA / BS 5395)**:
  - Straight lay waste: Tight \`5%\`, Recommended \`10%\`, Safe \`15%\`.
  - Brick / staggered third / diagonal patterns: \`12–18%\` cut waste.
  - Tile adhesive notch bed (\`8–10 mm\` trowel): approx. \`4.0–5.0 kg/m²\` (20 kg bag covers ~\`4–5 m²\`).
- **Stair Geometry (IRC R311.7 / UK Approved Document K / DIN 18065)**:
  - US IRC: Max riser \`7-3/4" (196.85 mm)\`, min tread run \`10" (254 mm)\`, headroom >= \`6'-8" (2032 mm)\`.
  - UK Part K (Private): Max rise \`220 mm\`, min going \`220 mm\`, max pitch \`42°\`.
- **Electrical Branch Circuits (NEC Chapter 9 / IEC 60364)**:
  - Copper resistivity ~\`0.0172 Ω·mm²/m\`; Aluminum ~\`0.0282 Ω·mm²/m\`. Keep branch voltage drop \`<= 3%\` under continuous rated load.

---

## 4. Interactive Calculators (${TOOL_CATALOG.length} Tools)
${toolSection}

---

## 5. Worked Material Takeoff Templates (${PROJECT_TEMPLATES.length} Pre-Evaluated Builds)
${templateSection}

---

## 6. Deterministic Exact Dimension Answers (${ANSWER_PAGES.length} Specs)
${answerSection}

---

## 7. Field & Engineering Guides (${guides.length} Articles)
${guideSection}
`;
  return new Response(body, {
    headers: { "Content-Type": "text/markdown; charset=utf-8" },
  });
};
