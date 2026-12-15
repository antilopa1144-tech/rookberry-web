import json
for fn in ['lighthouse-home-desktop.json','lighthouse-concrete-mobile.json','lighthouse-home-mobile.json']:
 d=json.load(open('audit/'+fn,encoding='utf-8'))
 print('\n',fn, {k:v['score'] for k,v in d['categories'].items()})
 for k in ['first-contentful-paint','largest-contentful-paint','total-blocking-time','cumulative-layout-shift','speed-index','interactive','total-byte-weight']:
  a=d['audits'].get(k)
  if a: print(' ',k,a.get('displayValue'))
