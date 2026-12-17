import fs from "node:fs";
import path from "node:path";

const SITE_URL = "https://rookberry.com";
const KEY = "9a7e4f2c8b1d4e6a9c3f5b2d8e1a7c4f";
const sitemapPath = path.resolve("apps/web/dist/sitemap.xml");

if (!fs.existsSync(sitemapPath)) {
  console.log("[IndexNow] Skipping ping: dist/sitemap.xml not found.");
  process.exit(0);
}

const xml = fs.readFileSync(sitemapPath, "utf8");
const urlList = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
if (urlList.length === 0) {
  console.log("[IndexNow] No URLs found in sitemap.xml.");
  process.exit(0);
}

try {
  const res = await fetch("https://api.indexnow.org/indexnow", {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({
      host: "rookberry.com",
      key: KEY,
      keyLocation: `${SITE_URL}/${KEY}.txt`,
      urlList: urlList.slice(0, 500),
    }),
  });
  console.log(`[IndexNow] Submitted ${urlList.length} URLs -> HTTP ${res.status}`);
} catch (err) {
  console.log(`[IndexNow] Non-fatal submission notice: ${err instanceof Error ? err.message : String(err)}`);
}
