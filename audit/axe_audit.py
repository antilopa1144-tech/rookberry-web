from __future__ import annotations

import json
import re
from collections import defaultdict
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
BASE = "http://127.0.0.1:8788"
AXE = ROOT / "audit" / "axe.min.js"
DIST = ROOT / "apps" / "web" / "dist"
sitemap = (DIST / "sitemap.xml").read_text(encoding="utf-8")
urls = [re.sub(r"^https?://[^/]+", "", u) for u in re.findall(r"<loc>(.*?)</loc>", sitemap)]
urls += ["/embed/concrete-calculator", "/embed/paint-calculator", "/does-not-exist"]
seen = set()
urls = [u for u in urls if not (u in seen or seen.add(u))]

results = []
page_errors = []

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    ctx = browser.new_context(viewport={"width": 1440, "height": 1000})
    page = ctx.new_page()
    page.on("pageerror", lambda exc: page_errors.append({"page": page.url, "error": str(exc)}))
    for url in urls:
        page.goto(BASE + url, wait_until="load", timeout=60000)
        page.wait_for_timeout(700 if "3d" in url or url == "/" else 300)
        if url.endswith("does-not-exist"):
            pass
        page.add_script_tag(path=str(AXE))
        axe_result = page.evaluate(
            """async () => {
                return await window.axe.run(document, {
                    runOnly: { type: 'tag', values: ['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa','best-practice'] },
                    resultTypes: ['violations','incomplete']
                });
            }"""
        )
        violations = []
        for v in axe_result.get("violations", []):
            violations.append(
                {
                    "id": v["id"],
                    "impact": v.get("impact"),
                    "help": v["help"],
                    "description": v["description"],
                    "nodes": [
                        {
                            "target": n["target"],
                            "html": n["html"][:300],
                            "failureSummary": (n.get("failureSummary") or "")[:400],
                        }
                        for n in v["nodes"][:4]
                    ],
                    "node_count": len(v["nodes"]),
                }
            )
        results.append(
            {
                "url": url,
                "violations": violations,
                "incomplete": [
                    {"id": v["id"], "help": v["help"], "node_count": len(v["nodes"])}
                    for v in axe_result.get("incomplete", [])
                ],
            }
        )

    # Light theme checks on a few pages, by disabling dark class before axe run.
    light_results = []
    page2 = ctx.new_page()
    for url in ["/", "/calculators/concrete-calculator", "/calculators/paint-calculator", "/guides", "/de"]:
        page2.goto(BASE + url, wait_until="load", timeout=60000)
        page2.wait_for_timeout(500)
        page2.evaluate("() => document.documentElement.classList.remove('dark')")
        page2.add_script_tag(path=str(AXE))
        axe_result = page2.evaluate(
            """async () => await window.axe.run(document, {
                runOnly: { type: 'tag', values: ['wcag2aa','wcag21aa','wcag22aa'] },
                resultTypes: ['violations']
            })"""
        )
        light_results.append(
            {
                "url": url,
                "violations": [
                    {
                        "id": v["id"],
                        "impact": v.get("impact"),
                        "help": v["help"],
                        "nodes": [{"target": n["target"], "html": n["html"][:250]} for n in v["nodes"][:3]],
                        "node_count": len(v["nodes"]),
                    }
                    for v in axe_result.get("violations", [])
                ],
            }
        )
    browser.close()

by_rule: dict[str, dict] = defaultdict(lambda: {"pages": set(), "node_count": 0, "impact": "", "help": ""})
for r in results:
    for v in r["violations"]:
        entry = by_rule[v["id"]]
        entry["pages"].add(r["url"])
        entry["node_count"] += v["node_count"]
        entry["impact"] = v["impact"]
        entry["help"] = v["help"]

summary = {
    "pages": len(results),
    "pages_with_violations": sum(1 for r in results if r["violations"]),
    "rules": [
        {
            "id": k,
            "impact": v["impact"],
            "help": v["help"],
            "pages_affected": len(v["pages"]),
            "node_count": v["node_count"],
            "sample_pages": sorted(v["pages"])[:10],
        }
        for k, v in sorted(by_rule.items(), key=lambda kv: (-len(kv[1]["pages"]), kv[0]))
    ],
    "light_theme": light_results,
    "page_errors": page_errors,
    "results": results,
}
out = ROOT / "audit" / "axe-audit.json"
out.write_text(json.dumps(summary, indent=2, ensure_ascii=False), encoding="utf-8")
print(json.dumps({k: v for k, v in summary.items() if k != "results"}, indent=2, ensure_ascii=False)[:16000])
