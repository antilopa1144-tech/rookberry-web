from __future__ import annotations

import json
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:8788"
OUT = Path(__file__).resolve().parent / "screens"
with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    ctx = browser.new_context(viewport={"width": 1440, "height": 1000})
    page = ctx.new_page()
    page.goto(BASE + "/calculators/concrete-calculator?region=us", wait_until="networkidle")
    page.wait_for_timeout(800)
    page.screenshot(path=str(OUT / "concrete-desktop.png"), full_page=False)
    inputs = page.evaluate(
        """() => [...document.querySelectorAll('input,select,textarea')].map(e => ({
            tag: e.tagName, type: e.type, name: e.name, id: e.id,
            aria: e.getAttribute('aria-label'), value: e.value,
            label: e.labels ? [...e.labels].map(l => l.innerText.trim()).join(' | ') : null,
            labelText: e.labels?.[0]?.innerText?.trim(),
            min: e.min, max: e.max, step: e.step
        }))"""
    )
    buttons = page.evaluate("() => [...document.querySelectorAll('button')].map(b => (b.getAttribute('aria-label')||b.innerText||'').trim().replace(/\\s+/g,' ')).filter(Boolean)")
    print("INPUTS", json.dumps(inputs, indent=2, ensure_ascii=False)[:12000])
    print("BUTTONS", json.dumps(buttons, indent=2, ensure_ascii=False)[:8000])
    print("TEXTS", page.evaluate("() => document.body.innerText.slice(0,3000)"))

    page.goto(BASE + "/de", wait_until="networkidle")
    page.wait_for_timeout(800)
    page.screenshot(path=str(OUT / "de-hub.png"), full_page=False)
    print("DE", page.evaluate("() => ({lang: document.documentElement.lang, h1: document.querySelector('h1')?.innerText, cards: document.querySelectorAll('main a.surface-card').length, first: document.querySelector('main a.surface-card')?.getAttribute('href'), headerText: document.querySelector('header')?.innerText, bodyStart: document.body.innerText.slice(0,600)})"))

    # check /de hub in mobile
    m = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True).new_page()
    m.goto(BASE + "/de", wait_until="networkidle")
    m.wait_for_timeout(700)
    m.screenshot(path=str(OUT / "de-hub-mobile.png"), full_page=False)
    print("DE MOBILE", m.evaluate("() => ({scrollWidth: document.body.scrollWidth, innerWidth, cards: document.querySelectorAll('main a.surface-card').length})"))
    browser.close()
