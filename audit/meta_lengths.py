import json
from pathlib import Path
d=json.loads(Path('audit/static-audit.json').read_text(encoding='utf-8'))
for r in d['records']:
    if not r['noindex'] and not r['is_embed'] and (r['title_len']>65 or r['desc_len']>160):
        print(r['url'], r['title_len'], r['desc_len'], '|', r['title'][:100])
