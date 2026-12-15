from playwright.sync_api import sync_playwright
import json, json
with sync_playwright() as p:
 b=p.chromium.launch(headless=True)
 for value in ['3,5 m','3.5 m']:
  c=b.new_context(viewport={'width':1280,'height':900},locale='de-DE')
  pg=c.new_page(); pg.goto('http://127.0.0.1:8788/embed/concrete-calculator?region=eu&theme=light',wait_until='networkidle'); pg.wait_for_timeout(500)
  inp=pg.get_by_label('Length',exact=True); inp.fill(value); pg.get_by_label('Thickness',exact=True).click(); pg.wait_for_timeout(400)
  text=pg.locator('body').inner_text()
  print(value, '=>', 'Length=' + inp.input_value(), '|', [l for l in text.splitlines() if 'Order volume' in l or 'm³' in l][:5])
  c.close()
 b.close()
