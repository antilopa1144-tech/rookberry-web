import json
d=json.load(open('audit/lighthouse-home-mobile.json',encoding='utf-8'))
for k in ['bootup-time','mainthread-work-breakdown','unused-javascript','render-blocking-resources','third-party-summary','network-requests','largest-contentful-paint-element','uses-third-party-facades','font-display','total-byte-weight','dom-size','long-tasks','js-execution-time']:
 a=d['audits'].get(k)
 if not a: continue
 print('\n###',k,a.get('score'),a.get('displayValue'))
 print('desc',a.get('description','')[:200])
 details=a.get('details',{})
 if isinstance(details,dict):
  items=details.get('items',[])
  for it in items[:12]:
   if isinstance(it,dict):
    print({kk:it[kk] for kk in list(it)[:8]})
