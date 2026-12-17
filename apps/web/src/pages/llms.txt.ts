import type { APIRoute } from "astro";
import { getCollection } from "astro:content";
import { ANSWER_PAGES, PROJECT_TEMPLATES, SITE_CONFIG, TOOL_CATALOG } from "@kerfkit/core";

export const prerender = true;

const NATIVE_EU_ROUTES = [
  { lang: "de", path: "/de/betonrechner", title: "Betonrechner DIN (m³ & 25 kg Säcke)" },
  { lang: "de", path: "/de/fliesenrechner", title: "Fliesenrechner 3D (m², Pakete & C2-Kleber)" },
  { lang: "de", path: "/de/terrassenrechner", title: "Terrassenrechner 3D (WPC, Lärche & UK-Balken)" },
  { lang: "de", path: "/de/trockenbaurechner", title: "Trockenbaurechner (GKB 1250×2000 mm & Q1–Q4)" },
  { lang: "fr", path: "/fr/calculateur-beton", title: "Calculateur Béton (m³ & sacs 25 kg)" },
  { lang: "fr", path: "/fr/calculateur-carrelage", title: "Calculateur Carrelage 3D (colle C2 & joints)" },
  { lang: "fr", path: "/fr/calculateur-terrasse", title: "Calculateur Terrasse Bois & Composite" },
  { lang: "fr", path: "/fr/calculateur-placo", title: "Calculateur Placo BA13 (plaques & enduit)" },
  { lang: "es", path: "/es/calculadora-hormigon", title: "Calculadora de Hormigón (m³ y sacos 25 kg)" },
  { lang: "es", path: "/es/calculadora-azulejos", title: "Calculadora de Azulejos 3D (cemento cola y juntas)" },
  { lang: "es", path: "/es/calculadora-tarima", title: "Calculadora de Tarima Exterior y Rastreles" },
  { lang: "es", path: "/es/calculadora-pladur", title: "Calculadora de Pladur PYL (placas y pasta)" },
  { lang: "pl", path: "/pl/kalkulator-betonu", title: "Kalkulator Betonu (m³ i worki 25 kg)" },
  { lang: "pl", path: "/pl/kalkulator-plytek", title: "Kalkulator Płytek i Gresów 3D (klej C2 i fuga)" },
];

export const GET: APIRoute = async () => {
  const guides = await getCollection("guides");
  const toolLines = TOOL_CATALOG.map(
    (t) => `- [${t.title}](${SITE_CONFIG.url}${t.href}): ${t.shortDesc}`,
  ).join("\n");
  const guideLines = guides
    .map((g) => `- [${g.data.title}](${SITE_CONFIG.url}/guides/${g.id}): ${g.data.description}`)
    .join("\n");
  const templateSample = PROJECT_TEMPLATES.slice(0, 12)
    .map((t) => `- [${t.title}](${SITE_CONFIG.url}/templates/${t.slug}): ${t.description}`)
    .join("\n");
  const answerSample = ANSWER_PAGES.slice(0, 12)
    .map((a) => `- [${a.questionTitle}](${SITE_CONFIG.url}/answers/${a.slug}): ${a.evaluate().headlineMetric}`)
    .join("\n");
  const euLines = NATIVE_EU_ROUTES.map(
    (r) => `- [${r.lang.toUpperCase()} — ${r.title}](${SITE_CONFIG.url}${r.path})`,
  ).join("\n");

  const body = `# ${SITE_CONFIG.name}

> ${SITE_CONFIG.tagline}. Pure SI calculation core (mm, m², m³, kg, L) supporting US Fractional Imperial (1/16"), UK Hybrid, and EU DIN/IEC Metric standards with discrete store-pack rounding (Math.ceil) and Tight / Recommended / Safe waste scenarios.

- Complete formula tables & SI engineering corpus: ${SITE_CONFIG.url}/llms-full.txt
- Calculation standards & building code methodology: ${SITE_CONFIG.url}/standards
- Sitemap: ${SITE_CONFIG.url}/sitemap.xml

## Material cost and data sources

- [How to price a takeoff](${SITE_CONFIG.url}/guides/material-takeoff-cost): multiply purchase quantities by user-supplied prices, matching currency and package size. Blank prices are excluded, not treated as free.
- [Estimator](${SITE_CONFIG.url}/tools/ai-takeoff): AI interprets the scope. Calculators compute quantities. Rookberry has no live supplier price feed. Never attribute a local project price to a general market rate.

## Interactive Studios & Calculators (${TOOL_CATALOG.length} Tools)
${toolLines}
- [Project Bill of Materials & Quote Studio](${SITE_CONFIG.url}/projects): Client-side IndexedDB BOM with markup, tax/VAT, jobsite photo markup, live e-signature quote links, and Letter/A4 PDF export.
- [Workshop Cut-to-Size Quoting](${SITE_CONFIG.url}/workshop): 2D panel nesting + instant customer & shop quotes.
- [B2B Partner & Supplier Widget Portal](${SITE_CONFIG.url}/partners): Embed zero-tracking calculators with custom store material CTA banners.

## Worked Remodel Templates (${PROJECT_TEMPLATES.length} Pre-Filled Scenarios)
- [Browse all ${PROJECT_TEMPLATES.length} Worked Templates](${SITE_CONFIG.url}/templates)
${templateSample}

## Exact Dimension Answer Hub (${ANSWER_PAGES.length} Deterministic Specs)
- [Browse all ${ANSWER_PAGES.length} Exact Material Answers](${SITE_CONFIG.url}/answers)
${answerSample}

## Technical Trade Guides (${guides.length} Guides)
${guideLines}

## European Language Hubs & Native Metric Calculators (14 Pages)
- [Deutsch Hub](${SITE_CONFIG.url}/de)
- [Français Hub](${SITE_CONFIG.url}/fr)
- [Español Hub](${SITE_CONFIG.url}/es)
- [Polski Hub](${SITE_CONFIG.url}/pl)
${euLines}
`;
  return new Response(body, {
    headers: { "Content-Type": "text/markdown; charset=utf-8" },
  });
};
