import type { APIRoute } from "astro";
import { SITE_CONFIG } from "@kerfkit/core";

export const prerender = true;

export const GET: APIRoute = () => {
  // /embed/* is intentionally crawlable: those pages ship `noindex, follow`
  // (meta + X-Robots-Tag). Blocking them here would hide the noindex from
  // Google and stop link signals from third-party embeds flowing to the site.
  const disallowed = [
    "Allow: /",
    "Disallow: /api/",
    "Disallow: /q/",
  ].join("\n");

  const aiBots = [
    "OAI-SearchBot",
    "ChatGPT-User",
    "PerplexityBot",
    "ClaudeBot",
    "Applebot-Extended",
    "Google-Extended",
  ];

  const aiSections = aiBots
    .map((bot) => `User-agent: ${bot}\n${disallowed}`)
    .join("\n\n");

  const body = `# ${SITE_CONFIG.name} Crawler Policy
# Machine-readable catalog: ${SITE_CONFIG.url}/llms.txt
# Full engineering reference: ${SITE_CONFIG.url}/llms-full.txt

User-agent: *
${disallowed}

${aiSections}

Sitemap: ${SITE_CONFIG.url}/sitemap.xml
`;
  return new Response(body, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
};
