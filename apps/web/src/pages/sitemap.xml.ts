import type { APIRoute } from "astro";
import { getCollection } from "astro:content";
import { ANSWER_PAGES, PROJECT_TEMPLATES, SITE_CONFIG, TOOL_CATALOG } from "@kerfkit/core";

export const prerender = true;

export const GET: APIRoute = async () => {
  const guides = await getCollection("guides");
  const guideDates = new Map(guides.map((g) => [`/guides/${g.id}`, g.data.publishedDate]));
  const staticRoutes = [
    "/",
    ...TOOL_CATALOG.map((t) => t.href),
    "/templates",
    ...PROJECT_TEMPLATES.map((t) => `/templates/${t.slug}`),
    "/answers",
    ...ANSWER_PAGES.map((a) => `/answers/${a.slug}`),
    "/widgets",
    "/partners",
    "/workshop",
    "/pro",
    "/guides",
    ...guides.map((g) => `/guides/${g.id}`),
    "/de",
    "/de/betonrechner",
    "/de/fliesenrechner",
    "/de/terrassenrechner",
    "/de/trockenbaurechner",
    "/es",
    "/es/calculadora-hormigon",
    "/es/calculadora-azulejos",
    "/es/calculadora-tarima",
    "/es/calculadora-pladur",
    "/pl",
    "/pl/kalkulator-betonu",
    "/pl/kalkulator-plytek",
    "/pl/kalkulator-tarasu",
    "/pl/kalkulator-gk",
    "/fr",
    "/fr/calculateur-beton",
    "/fr/calculateur-carrelage",
    "/fr/calculateur-terrasse",
    "/fr/calculateur-placo",
    "/projects",
    "/standards",
    "/about",
    "/privacy",
    "/terms",
  ];

  const urls = staticRoutes
    .map(
      (path) => `  <url>
    <loc>${SITE_CONFIG.url}${path}</loc>
    <lastmod>${guideDates.get(path) ?? SITE_CONFIG.lastReviewed}</lastmod>
  </url>`,
    )
    .join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;
  return new Response(xml, {
    headers: { "Content-Type": "application/xml; charset=utf-8" },
  });
};
