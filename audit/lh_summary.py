import json
d=json.load(open('audit/lighthouse-home-mobile.json',encoding='utf-8'))
print({k:v['score'] for k,v in d['categories'].items()})
for k in ['first-contentful-paint','largest-contentful-paint','total-blocking-time','cumulative-layout-shift','speed-index','interactive','total-byte-weight','unused-javascript','render-blocking-resources','font-display','third-party-summary','uses-optimized-images','uses-responsive-images','modern-image-formats','mainthread-work-breakdown','bootup-time','network-requests','lcp-lazy-loaded','uses-text-compression','legacy-javascript','dom-size']:
 a=d['audits'].get(k)
 if a: print(k, '=>', a.get('displayValue'), '| score', a.get('score'))
print('LCP element:', d['audits'].get('largest-contentful-paint-element',{}).get('details',{}).get('items'))
print('warnings:', d.get('runWarnings'))
