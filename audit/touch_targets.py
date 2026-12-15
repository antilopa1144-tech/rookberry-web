from playwright.sync_api import sync_playwright
import json
with sync_playwright() as p:
 b=p.chromium.launch(headless=True)
 for url in ['/', '/calculators/concrete-calculator', '/calculators/paint-calculator', '/projects']:
  c=b.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
  pg=c.new_page(); pg.goto('http://127.0.0.1:8788'+url,wait_until='networkidle'); pg.wait_for_timeout(500)
  data=pg.evaluate('''() => {
    const out=[];
    for (const el of document.querySelectorAll('button, a[href], input, select')) {
      const r=el.getBoundingClientRect(); const s=getComputedStyle(el);
      if (r.width>0 && r.height>0 && s.visibility!=='hidden' && s.display!=='none' && r.bottom>0 && r.top<innerHeight*3) {
        if (r.width<44 || r.height<44) out.push({tag:el.tagName,text:(el.getAttribute('aria-label')||el.innerText||el.value||'').trim().replace(/\\s+/g,' ').slice(0,45),w:Math.round(r.width),h:Math.round(r.height)});
      }
    }
    return {total:out.length, samples:out.slice(0,25)};
  }''')
  print(url, json.dumps(data,ensure_ascii=False))
  c.close()
 b.close()
