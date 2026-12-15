from playwright.sync_api import sync_playwright
import json
with sync_playwright() as p:
 b=p.chromium.launch(headless=True); pg=b.new_context(viewport={"width":1440,"height":1000}).new_page()
 pg.goto("http://127.0.0.1:8788/guides", wait_until="load"); pg.wait_for_timeout(500)
 print("before", pg.evaluate("() => ({cls: document.documentElement.className, bg: getComputedStyle(document.querySelector('.surface-card')).backgroundColor, root: getComputedStyle(document.documentElement).getPropertyValue('--bg-surface')})"))
 pg.evaluate("() => document.documentElement.classList.remove('dark')")
 pg.wait_for_timeout(800)
 print("after", pg.evaluate("() => ({cls: document.documentElement.className, bg: getComputedStyle(document.querySelector('.surface-card')).backgroundColor, root: getComputedStyle(document.documentElement).getPropertyValue('--bg-surface'), bodybg: getComputedStyle(document.body).backgroundColor, color: getComputedStyle(document.querySelector('.surface-card p')).color})"))
 b.close()
