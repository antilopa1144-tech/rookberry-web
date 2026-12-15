from playwright.sync_api import sync_playwright
import json
with sync_playwright() as p:
 b=p.chromium.launch(headless=True); c=b.new_context(viewport={'width':1440,'height':1000}); pg=c.new_page()
 pg.goto('http://127.0.0.1:8788/calculators/drywall-calculator?region=us',wait_until='networkidle'); pg.wait_for_timeout(800)
 print(pg.evaluate('''() => [...document.querySelectorAll('input')].map(e=>({aria:e.getAttribute('aria-label'), type:e.type, val:e.value, id:e.id}))'''))
 print('TEXT', '\n'.join([l for l in pg.locator('body').inner_text().splitlines() if '$' in l or 'Sheet' in l or 'price' in l.lower()][:40]))
 b.close()
