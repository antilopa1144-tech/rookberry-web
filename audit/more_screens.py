from playwright.sync_api import sync_playwright
from pathlib import Path
out=Path('audit/screens')
with sync_playwright() as p:
 b=p.chromium.launch(headless=True)
 pg=b.new_context(viewport={'width':1440,'height':1000},locale='en-US',timezone_id='America/New_York').new_page()
 pg.goto('http://127.0.0.1:8788/guides',wait_until='networkidle'); pg.wait_for_timeout(500); pg.screenshot(path=str(out/'guides-desktop.png'))
 pg.goto('http://127.0.0.1:8788/pl',wait_until='networkidle'); pg.wait_for_timeout(500); pg.screenshot(path=str(out/'pl-hub.png'))
 pg.goto('http://127.0.0.1:8788/',wait_until='networkidle'); pg.wait_for_timeout(700); pg.evaluate("document.documentElement.classList.remove('dark')"); pg.wait_for_timeout(700); pg.screenshot(path=str(out/'home-light.png'),full_page=False)
 pg.goto('http://127.0.0.1:8788/calculators/paint-calculator',wait_until='networkidle'); pg.wait_for_timeout(700); pg.screenshot(path=str(out/'paint-desktop.png'),full_page=False)
 b.close()
