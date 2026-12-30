#!/usr/bin/env python3
"""Validate the public routes and rebuild the synchronous browser allowlist."""
import argparse
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
def read(name):
    return json.loads((ROOT/name).read_text())

def catalog(routes):
    registered = {slug for route in routes.values() for slug in route['targets']}
    result = {}
    for row in read('download/apps.json'):
        base = row['page']
        slug = base.strip('/').split('/')[-1]
        # Directory membership alone never enrolls a profile in a campaign.
        if row.get('presentation') == 'profile' and slug not in registered:
            continue
        meta = read(base[1:]+'app-home.json')
        path = base + ('' if meta['lang']=='en' else 'en/')
        if not (ROOT/path[1:]/'index.html').exists():
            raise ValueError('missing destination '+slug)
        result[slug] = dict(app=meta['package_id'], path=path)
        if row.get('presentation') != 'profile':
            result[slug]['guide'] = '/guides/'+slug+'/'
    return result

def compile_routes(routes, targets):
    for code,r in routes.items():
        expected = 'referral' if r['source'] in ('website','medium','blogger') else 'organic_social'
        if (not re.fullmatch('[a-z0-9][a-z0-9_-]{1,55}',code) or code.startswith('qa_')
                or r['source'] not in ('website','medium','blogger','youtube','reddit','x','linkedin','facebook')
                or set(r) != {'source','medium','entry','targets'} or r['medium'] != expected):
            raise ValueError('invalid campaign '+code)
        apps = r['targets']
        if not apps or len(set(apps))!=len(apps) or not set(apps)<=targets.keys():
            raise ValueError('invalid packages '+code)
        valid = ['/guides/','/en/'] if len(apps)>1 else [targets[apps[0]]['path'],targets[apps[0]].get('guide')]
        if not isinstance(r['entry'], str) or (r['entry'] == '/guides/' and any('guide' not in targets[a] for a in apps)):
            raise ValueError('no guide for '+code)
        if r['entry'] not in valid:
            raise ValueError('invalid landing '+code)
    def emit(x):
        return json.dumps(x,indent=2,ensure_ascii=True).replace('\n','\n  ')
    return '  const articles = '+emit(routes)+';\n  const destinations = '+emit(targets)+';\n'

def main():
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--check',action='store_true')
    args=cli.parse_args()
    js=ROOT/'download/site-analytics.js'
    if js.resolve()!=js:
        raise ValueError('unexpected symlink')
    old=js.read_text()
    start=old.index('  const articles = ')
    end=old.index('  // End of public registry.')
    routes=read('download/promotions.json')
    new=old[:start]+compile_routes(routes,catalog(routes))+old[end:]
    if args.check:
        if old!=new:
            raise SystemExit('Stale routes. Run python3 -B scripts/sync-promotions.py')
    elif old!=new:
        js.write_text(new)
if __name__=='__main__':
    main()
