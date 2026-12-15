import json
from pathlib import Path
d=json.loads(Path('audit/static-audit.json').read_text(encoding='utf-8'))
g=[r for r in d['records'] if r['url'].startswith('/guides/') and r['url']!='/guides']
print('guide count',len(g),'word min/max/avg',min(r['words'] for r in g),max(r['words'] for r in g),round(sum(r['words'] for r in g)/len(g)))
for r in g:
    print(r['words'], r['url'])
print('\nHome words', [r['words'] for r in d['records'] if r['url']=='/'])
print('Hubs', [(r['url'],r['words'],r['lang']) for r in d['records'] if r['url'] in ['/de','/es','/pl']])
