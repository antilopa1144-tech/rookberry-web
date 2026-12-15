from __future__ import annotations

import json
import re
from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
BASE = "http://127.0.0.1:8788"
DIST = ROOT / "apps" / "web" / "dist"
sitemap = (DIST / "sitemap.xml").read_text(encoding="utf-8")
urls = [re.sub(r"^https?://[^/]+", "", u) for u in re.findall(r"<loc>(.*?)</loc>", sitemap)]
urls += ["/embed/concrete-calculator", "/embed/paint-calculator", "/404"]

out: dict = {"overflow": [], "page_errors": []}

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    for width, height in [(320, 640), (390, 844), (768, 1024)]:
        ctx = browser.new_context(
            viewport={"width": width, "height": height}, is_mobile=width < 600, has_touch=width < 600
        )
        page = ctx.new_page()
        errors = []
        page.on("pageerror", lambda exc, errors=errors: errors.append(str(exc)))
        for url in urls:
            try:
                page.goto(BASE + url, wait_until="load", timeout=45000)
                page.wait_for_timeout(250 if width == 768 else 350)
                data = page.evaluate(
                    """() => {
                    const doc = document.documentElement;
                    const offenders = [];
                    for (const el of document.querySelectorAll('body *')) {
                        const r = el.getBoundingClientRect();
                        if (r.width > 0 && r.right > innerWidth + 1 && getComputedStyle(el).position !== 'fixed') {
                            offenders.push({tag: el.tagName, cls: (el.className && el.className.toString().slice(0,80)) || '', right: Math.round(r.right), text: (el.innerText||'').trim().slice(0,50)});
                            if (offenders.length >= 5) break;
                        }
                    }
                    return {scrollWidth: doc.scrollWidth, clientWidth: doc.clientWidth, overflow: doc.scrollWidth > doc.clientWidth + 1, offenders};
                }"""
                )
                if data["overflow"]:
                    out["overflow"].append({"width": width, "url": url, **data})
            except Exception as exc:  # noqa: BLE001
                out["page_errors"].append({"width": width, "url": url, "error": str(exc)[:200]})
        ctx.close()

    # Sticky bar hidden-state focusability on mobile after scrolling to results.
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
    page = ctx.new_page()
    page.goto(BASE + "/calculators/paint-calculator", wait_until="networkidle")
    page.wait_for_timeout(700)
    bar_initial = page.evaluate(
        "() => { const b=document.querySelector('.sticky-estimate-bar'); const r=b?.getBoundingClientRect(); return b ? {cls:b.className, opacity:getComputedStyle(b).opacity, pointerEvents:getComputedStyle(b).pointerEvents, ariaHidden:b.getAttribute('aria-hidden'), top:r.top, height:r.height} : null; }"
    )
    page.locator("#estimate").scroll_into_view_if_needed()
    page.wait_for_timeout(800)
    bar_hidden = page.evaluate(
        """() => {
          const b=document.querySelector('.sticky-estimate-bar');
          const btn=b?.querySelector('button');
          if (!b || !btn) return null;
          btn.focus();
          return {cls:b.className, opacity:getComputedStyle(b).opacity, pointerEvents:getComputedStyle(b).pointerEvents,
                  ariaHidden:b.getAttribute('aria-hidden'), tabIndex:btn.tabIndex, focused:document.activeElement===btn,
                  visibleBox:b.getBoundingClientRect().toJSON()};
        }"""
    )
    out["sticky_bar"] = {"initial": bar_initial, "after_results_in_view": bar_hidden}
    ctx.close()

    # Reduced-motion: does the hero 3D canvas still animate?
    ctx = browser.new_context(viewport={"width": 1280, "height": 900}, reduced_motion="reduce")
    page = ctx.new_page()
    page.goto(BASE + "/", wait_until="networkidle")
    page.wait_for_timeout(1800)
    canvas = page.locator("canvas").first
    canvas.screenshot(path=str(ROOT / "audit" / "screens" / "hero-reduced-1.png"))
    page.wait_for_timeout(700)
    canvas.screenshot(path=str(ROOT / "audit" / "screens" / "hero-reduced-2.png"))
    img1 = np.asarray(Image.open(ROOT / "audit" / "screens" / "hero-reduced-1.png").convert("RGB")).astype(int)
    img2 = np.asarray(Image.open(ROOT / "audit" / "screens" / "hero-reduced-2.png").convert("RGB")).astype(int)
    out["reduced_motion"] = {
        "canvas_animates_under_reduce": bool(np.abs(img1 - img2).mean() > 0.1),
        "mean_abs_pixel_diff": float(np.abs(img1 - img2).mean()),
    }
    ctx.close()
    browser.close()

(ROOT / "audit" / "responsive-audit.json").write_text(json.dumps(out, indent=2, ensure_ascii=False), encoding="utf-8")
print(json.dumps(out, indent=2, ensure_ascii=False)[:14000])
