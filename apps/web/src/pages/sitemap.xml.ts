import type { APIRoute } from "astro";
import { getCollection } from "astro:content";
import { SITE_CONFIG, TOOL_CATALOG } from "@kerfkit/core";

export const prerender = true;

export const GET: APIRoute = async () => {
  const guides = await getCollection("guides");
  const staticRoutes = [
    "/",
    ...TOOL_CATALOG.map((t) => t.href),
    "/widgets",
    "/workshop",
    "/pro",
    "/guides",
    ...guides.map((g) => `/guides/${g.id}`),
    "/de",
    "/es",
    "/pl",
    "/projects",
    "/about",
    "/privacy",
    "/terms",
  ];

  const urls = staticRoutes
    .map(
      (path) => `  <url>
    <loc>${SITE_CONFIG.url}${path}</loc>
    <lastmod>${SITE_CONFIG.lastReviewed}</lastmod>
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
