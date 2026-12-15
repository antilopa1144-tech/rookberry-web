from __future__ import annotations

import json
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
BASE = "http://127.0.0.1:8788"
AXE = ROOT / "audit" / "axe.min.js"
out = []
with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    ctx = browser.new_context(viewport={"width": 1440, "height": 1000})
    page = ctx.new_page()
    for url in ["/", "/guides", "/calculators/paint-calculator", "/calculators/concrete-calculator"]:
        page.goto(BASE + url, wait_until="load", timeout=60000)
        page.wait_for_timeout(500)
        page.evaluate("() => document.documentElement.classList.remove('dark')")
        page.wait_for_timeout(900)
        page.add_script_tag(path=str(AXE))
        res = page.evaluate("""async () => await window.axe.run(document, {
            runOnly: { type: 'rule', values: ['color-contrast'] },
            resultTypes: ['violations']
        })""")
        nodes = []
        for v in res.get("violations", []):
            for n in v["nodes"]:
                nodes.append({"target": n["target"], "html": n["html"][:220], "summary": n.get("failureSummary")})
        out.append({"url": url, "nodes": nodes})
        page.screenshot(path=str(ROOT / "audit" / "screens" / f"light-{url.strip('/').replace('/','-') or 'home'}.png"), full_page=False)
    browser.close()
(ROOT / "audit" / "contrast-light.json").write_text(json.dumps(out, indent=2, ensure_ascii=False), encoding="utf-8")
print(json.dumps(out, indent=2, ensure_ascii=False)[:12000])
