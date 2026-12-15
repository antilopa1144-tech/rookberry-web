from __future__ import annotations

import json
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:8788"
OUT = Path(__file__).resolve().parent / "screens"
OUT.mkdir(exist_ok=True)

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    ctx = browser.new_context(viewport={"width": 1440, "height": 1000}, device_scale_factor=1)
    page = ctx.new_page()
    errors = []
    page.on("console", lambda msg: errors.append({"type": msg.type, "text": msg.text}) if msg.type in ("error", "warning") else None)
    page.on("pageerror", lambda exc: errors.append({"type": "pageerror", "text": str(exc)}))
    page.goto(BASE + "/", wait_until="networkidle")
    page.wait_for_timeout(1500)
    page.screenshot(path=str(OUT / "home-desktop.png"), full_page=False)
    info = page.evaluate(
        """() => ({
            title: document.title,
            lang: document.documentElement.lang,
            theme: document.documentElement.className,
            canvases: document.querySelectorAll('canvas').length,
            h1: document.querySelector('h1')?.innerText,
            bodyScrollWidth: document.body.scrollWidth,
            innerWidth: innerWidth,
            resources: performance.getEntriesByType('resource').map(r => ({name: r.name, type: r.initiatorType, transfer: r.transferSize, encoded: r.encodedBodySize, duration: r.duration})),
            nav: performance.getEntriesByType('navigation').map(n => ({domContentLoaded: n.domContentLoadedEventEnd, load: n.loadEventEnd, transfer: n.transferSize, encoded: n.encodedBodySize, duration: n.duration})),
            localFonts: [...document.fonts].map(f => ({family: f.family, status: f.status})),
            metaTheme: document.querySelector('meta[name=theme-color]')?.content
        })"""
    )
    print(json.dumps({"info": info, "errors": errors}, indent=2))

    mobile = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=1, is_mobile=True, has_touch=True)
    m = mobile.new_page()
    m.goto(BASE + "/", wait_until="networkidle")
    m.wait_for_timeout(1200)
    m.screenshot(path=str(OUT / "home-mobile.png"), full_page=False)
    print("MOBILE", json.dumps(m.evaluate("() => ({scrollWidth: document.body.scrollWidth, innerWidth, header: document.querySelector('header')?.getBoundingClientRect().toJSON()})"), indent=2))
    browser.close()
