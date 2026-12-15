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
    page.goto(BASE + "/projects", wait_until="networkidle")
    page.wait_for_timeout(1000)
    page.screenshot(path=str(OUT / "projects-desktop.png"), full_page=True)
    print("PROJECT INPUTS")
    print(json.dumps(page.evaluate("""() => [...document.querySelectorAll('input,select,textarea,button')].map(e => ({
      tag: e.tagName, type: e.type, id: e.id, name: e.name, placeholder: e.placeholder,
      aria: e.getAttribute('aria-label'), label: e.labels ? [...e.labels].map(l=>l.innerText.trim()).join(' | ') : null,
      value: e.value, text: (e.innerText||'').trim().replace(/\\s+/g,' ').slice(0,120)
    }))"""), indent=2, ensure_ascii=False)[:18000])
    print("PROJECT TEXT", page.evaluate("() => document.body.innerText.slice(0,3000)"))

    page.goto(BASE + "/widgets", wait_until="networkidle")
    page.wait_for_timeout(500)
    page.screenshot(path=str(OUT / "widgets-desktop.png"), full_page=False)
    print("WIDGETS", page.evaluate("() => ({h1: document.querySelector('h1')?.innerText, cards: document.querySelectorAll('article').length, text: document.body.innerText.slice(0,700)})"))
    browser.close()
