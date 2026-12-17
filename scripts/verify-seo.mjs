import fs from "node:fs";
import path from "node:path";

const distDir = path.resolve("apps/web/dist");
const sitemapPath = path.join(distDir, "sitemap.xml");

if (!fs.existsSync(sitemapPath)) {
  console.error("Missing dist/sitemap.xml — run `pnpm build` first.");
  process.exit(1);
}

const sitemapXml = fs.readFileSync(sitemapPath, "utf8");
const locMatches = [...sitemapXml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);

const errors = [];
const titles = new Map();
const descriptions = new Map();

function urlToHtmlFile(loc) {
  const u = new URL(loc);
  const clean = u.pathname.replace(/^\/|\/$/g, "");
  return clean ? path.join(distDir, clean, "index.html") : path.join(distDir, "index.html");
}

for (const loc of locMatches) {
  const htmlPath = urlToHtmlFile(loc);
  if (!fs.existsSync(htmlPath)) {
    errors.push(`Missing built HTML for sitemap URL: ${loc} (${htmlPath})`);
    continue;
  }

  const html = fs.readFileSync(htmlPath, "utf8");
  const titleMatch = html.match(/<title>([^<]+)<\/title>/i);
  const descMatch = html.match(/<meta\s+name="description"\s+content="([^"]*)"/i);
  const canonicalMatch = html.match(/<link\s+rel="canonical"\s+href="([^"]+)"/i);
  const noindexMatch = html.match(/<meta\s+name="robots"\s+content="[^"]*noindex/i);
  const h1Count = (html.match(/<h1[\s>]/gi) ?? []).length;

  const title = titleMatch?.[1]?.trim() ?? "";
  const desc = descMatch?.[1]?.trim() ?? "";
  const canonical = canonicalMatch?.[1]?.trim() ?? "";

  if (!title) errors.push(`${loc}: missing <title>`);
  else if (titles.has(title)) errors.push(`${loc}: duplicate <title> with ${titles.get(title)}`);
  else titles.set(title, loc);

  if (!desc) errors.push(`${loc}: missing meta description`);
  else if (descriptions.has(desc)) {
    errors.push(`${loc}: duplicate meta description with ${descriptions.get(desc)}`);
  } else {
    descriptions.set(desc, loc);
  }

  if (!canonical) errors.push(`${loc}: missing canonical link`);
  else if (canonical.replace(/\/$/, "") !== loc.replace(/\/$/, "")) {
    errors.push(`${loc}: canonical mismatch (${canonical})`);
  }

  if (noindexMatch) errors.push(`${loc}: sitemap URL has noindex!`);
  if (h1Count !== 1) errors.push(`${loc}: expected 1 <h1>, found ${h1Count}`);

  // Validate JSON-LD structured data blocks and BreadcrumbList on non-home pages
  const ldMatches = [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)];
  const schemaTypes = new Set();
  for (const m of ldMatches) {
    try {
      const parsed = JSON.parse(m[1]);
      const list = Array.isArray(parsed) ? parsed : [parsed];
      for (const node of list) {
        if (node && typeof node === "object" && node["@type"]) {
          schemaTypes.add(String(node["@type"]));
        }
      }
    } catch {
      errors.push(`${loc}: invalid JSON-LD script block`);
    }
  }
  const pathname = new URL(loc).pathname.replace(/\/$/, "") || "/";
  if (pathname !== "/" && !schemaTypes.has("BreadcrumbList")) {
    errors.push(`${loc}: missing BreadcrumbList JSON-LD schema`);
  }

  // Validate hreflang alternate URLs resolve in dist
  for (const altMatch of html.matchAll(/<link\s+rel="alternate"\s+hreflang="[^"]+"\s+href="([^"]+)"/gi)) {
    try {
      const altUrl = new URL(altMatch[1]);
      if (altUrl.origin === new URL(loc).origin) {
        const cleanAlt = altUrl.pathname.replace(/^\/|\/$/g, "");
        const altFile = cleanAlt ? path.join(distDir, cleanAlt, "index.html") : path.join(distDir, "index.html");
        if (!fs.existsSync(altFile)) {
          errors.push(`${loc}: broken hreflang target "${altMatch[1]}"`);
        }
      }
    } catch {
      errors.push(`${loc}: malformed hreflang href "${altMatch[1]}"`);
    }
  }

  // Check internal hrefs resolve to built static routes
  for (const hrefMatch of html.matchAll(/href="(\/[^"#?]*)"/g)) {
    const href = hrefMatch[1];
    if (
      href.startsWith("/_astro/") ||
      href.startsWith("/brand/") ||
      href.startsWith("/concrete/") ||
      /\.(png|svg|ico|webp|jpg|webmanifest|xml|txt|css|js)$/i.test(href)
    ) {
      continue;
    }
    const clean = href.replace(/^\/|\/$/g, "");
    const target = clean ? path.join(distDir, clean, "index.html") : path.join(distDir, "index.html");
    if (!fs.existsSync(target)) {
      errors.push(`${loc}: broken internal link "${href}"`);
    }
  }
}

console.log(`SEO Audit: checked ${locMatches.length} sitemap URLs.`);
if (errors.length > 0) {
  console.error(`SEO Audit FAILED (${errors.length} issues):`);
  for (const err of errors) console.error("  -", err);
  process.exit(1);
}
console.log("SEO Audit PASSED: 0 errors, unique titles/descriptions, valid canonicals, 1 <h1> per page, 0 broken internal links.");
