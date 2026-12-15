from __future__ import annotations

import json
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:8788"
ROOT = Path(__file__).resolve().parents[1]

results = []
with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    for i in range(6):
        ctx = browser.new_context(
            viewport={"width": 1280, "height": 900}, locale="de-DE", timezone_id="Europe/Berlin"
        )
        page = ctx.new_page()
        page.goto(BASE + "/calculators/concrete-calculator?region=eu", wait_until="networkidle")
        page.wait_for_timeout(1000)
        results.append(
            {
                "iteration": i + 1,
                "headerRegion": page.locator(".pour-region").inner_text(),
                "orderLine": [x.strip() for x in page.locator("body").inner_text().splitlines() if "m³" in x or "yd³" in x][:3],
                "lang": page.evaluate("document.documentElement.lang"),
            }
        )
        ctx.close()

    embeds = []
    for i in range(3):
        ctx = browser.new_context(viewport={"width": 900, "height": 800}, locale="de-DE", timezone_id="Europe/Berlin")
        page = ctx.new_page()
        page.goto(BASE + "/embed/concrete-calculator?region=eu&theme=light", wait_until="networkidle")
        page.wait_for_timeout(800)
        embeds.append(
            {
                "iteration": i + 1,
                "text": [x.strip() for x in page.locator("body").inner_text().splitlines() if "m³" in x or "yd³" in x][:3],
                "theme": page.evaluate("document.documentElement.className"),
            }
        )
        ctx.close()
    browser.close()

out = {"direct_query": results, "embed_query": embeds}
(ROOT / "audit" / "region-race.json").write_text(json.dumps(out, indent=2, ensure_ascii=False), encoding="utf-8")
print(json.dumps(out, indent=2, ensure_ascii=False))
