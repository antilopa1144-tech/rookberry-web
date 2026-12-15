from playwright.sync_api import sync_playwright
from pathlib import Path
import json
out=Path('audit/downloads'); out.mkdir(exist_ok=True)
with sync_playwright() as p:
 b=p.chromium.launch(headless=True)
 c=b.new_context(viewport={'width':1440,'height':1000},accept_downloads=True,locale='en-US')
 pg=c.new_page(); pg.goto('http://127.0.0.1:8788/calculators/drywall-calculator?region=us',wait_until='networkidle'); pg.wait_for_timeout(700)
 prices=pg.locator('input[aria-label^="Unit price for"]')
 print('price inputs', prices.count())
 for i in range(min(3,prices.count())):
  print(i, prices.nth(i).get_attribute('aria-label'), prices.nth(i).input_value())
 if prices.count():
  prices.nth(0).fill('100'); pg.get_by_role('heading',name='2D Sheet Elevation & Cut Map').click(); pg.wait_for_timeout(500)
  print('after', prices.nth(0).input_value()); print([l for l in pg.locator('body').inner_text().splitlines() if 'Est.' in l or '100' in l][:8])
  with pg.expect_download(timeout=30000) as di:
   pg.get_by_role('button',name='PDF',exact=True).first.click()
  di.value.save_as(str(out/'drywall-price.pdf')); print('pdf',di.value.suggested_filename)
 c.close(); b.close()
