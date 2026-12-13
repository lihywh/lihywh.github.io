#!/usr/bin/env python3
"""Build the Cloudflare public tree without modifying the GitHub Pages site."""
import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
from urllib.parse import urlsplit

from site_brand import ICONS
from site_origins import BRAND, LEGACY, WEB_APP, production_build

ROOT = Path(__file__).resolve().parents[1]
PUBLIC_DIRS = {
    'amao-dash', 'apk-manager', 'download', 'en', 'guides', 'keysprout-mini',
    'paperfold-studio', 'privacy', 'returnpocket', 'tea-banqi', 'zh-hant',
}
ROOT_FILES = {'index.html', '404.html', 'robots.txt', 'app-ads.txt', 'sitemap.xml'} | {path[1:] for path in ICONS}
EXTENSIONS = {'.html', '.js', '.css', '.png', '.jpg', '.webp', '.vtt', '.mp4', '.apk', '.zip', '.txt'}
MANIFESTS = {'app-home.json', 'apps.json', 'promotions.json', 'manifest.webmanifest', 'SHA256SUMS'}


def is_public(path):
    if path.as_posix() in ROOT_FILES:
        return True
    if path.parts[0] not in PUBLIC_DIRS or any(part.startswith(('.', '_')) for part in path.parts):
        return False
    # Keep the installed web app on its original storage origin.
    if path.is_relative_to(WEB_APP.strip('/')) or path.is_relative_to('download/app-home-preview'):
        return False
    if path.name.startswith('google') and path.suffix == '.html':
        return False
    return path.suffix in EXTENSIONS or path.name in MANIFESTS


def policies():
    result = set()
    for item in json.loads((ROOT/'download/apps.json').read_text()):
        manifest = ROOT/item['page'][1:]/'app-home.json'
        if manifest.resolve(strict=True) != manifest or not manifest.is_relative_to(ROOT):
            raise ValueError('Invalid manifest path')
        address = json.loads(manifest.read_text())['privacy_policy']
        if address.startswith(LEGACY + '/'):
            result.add(urlsplit(address).path)
    return sorted(result)


def render(path, text, external, live):
    # Match the complete origin, never the similarly named GitHub Releases repository.
    text = text.replace(LEGACY + '/', BRAND + '/')
    for policy in external:
        text = text.replace(BRAND + policy, LEGACY + policy)
    if path.suffix in ('.html', '.json'):
        text = text.replace('"' + WEB_APP + '"', '"' + LEGACY + WEB_APP + '"')
    if path.as_posix() == 'download/rideledger/page.js':
        text = text.replace('"' + LEGACY + '"', '"' + BRAND + '"')
    if path.as_posix() == 'download/site-analytics.js':
        old = "const siteOrigin = '" + LEGACY + "';"
        if text.count(old) != 1 or text.count('const qaOnly = false;') != 1:
            raise ValueError('Unrecognized analytics configuration')
        text = text.replace(old, "const siteOrigin = '" + BRAND + "';")
        if not live:
            text = text.replace('const qaOnly = false;', 'const qaOnly = true;')
    return text


def build(out, live):
    if out.resolve() != out or (out.exists() and (not out.is_dir() or any(out.iterdir()))):
        raise ValueError('Choose a new or empty output directory without symlinks')
    for name in ('render-app-home.py', 'update-app-catalog.py', 'sync-promotions.py'):
        subprocess.run([sys.executable, '-B', ROOT/'scripts'/name, '--check'], cwd=ROOT, check=True,
                       stdout=subprocess.DEVNULL)
    external = policies()
    if (ROOT/'.git').exists():
        names = subprocess.check_output(['git', 'ls-files', '-z'], cwd=ROOT).decode().split('\0')
        paths = [Path(name) for name in names if name]
    else:
        # Also support the contents of a clean git archive.
        if os.getenv('CF_PAGES'):
            raise ValueError('Cloudflare builds require a Git checkout')
        paths = [p.relative_to(ROOT) for p in ROOT.rglob('*') if p.is_file()]
    out.mkdir(parents=True, exist_ok=True)
    for path in filter(is_public, paths):
        src, dst = ROOT/path, out/path
        if src.resolve(strict=True) != src or not src.is_file() or src.stat().st_size > 25 * 1024**2:
            raise ValueError(f'Invalid Pages asset: {path}')
        dst.parent.mkdir(parents=True, exist_ok=True)
        if path.suffix in ('.html', '.xml', '.js', '.txt', '.json'):
            dst.write_text(render(path, src.read_text(), external, live))
        else:
            shutil.copyfile(src, dst)
    if any(not (out/p).is_file() for p in ROOT_FILES):
        raise ValueError('Missing required root documents')
    redirects = [f'{path} {LEGACY}{path} 302' for path in external]
    redirects.extend([f'{WEB_APP.rstrip("/")} {LEGACY}{WEB_APP} 302',
                      f'{WEB_APP}* {LEGACY}{WEB_APP}:splat 302'])
    (out/'_redirects').write_text('\n'.join(redirects) + '\n')
    # Serve the exact release, including public support addresses, without injected beacons.
    rules = ['/*', '  Cache-Control: public, max-age=0, must-revalidate, no-transform',
             '  X-Content-Type-Options: nosniff', '  Referrer-Policy: strict-origin-when-cross-origin']
    if live:
        rules.append('https://:project.pages.dev/*')
    rules.extend(['  X-Robots-Tag: noindex', '/app-ads.txt', '  Content-Type: text/plain; charset=utf-8'])
    rules.extend(['/favicon.ico', '  Content-Type: image/x-icon',
                  '/favicon.svg', '  Content-Type: image/svg+xml',
                  '/site.webmanifest', '  Content-Type: application/manifest+json'])
    (out/'_headers').write_text('\n'.join(rules) + '\n')
    if not live:
        # Allow crawlers to see the noindex header. Do not advertise a preview sitemap.
        (out/'robots.txt').write_text('User-agent: *\nAllow: /\n')
    print(f'{"Live" if live else "QA only"}: {out} ({len(external)} off-repository policies)')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--out', type=Path, default=ROOT/'dist')
    parser.add_argument('--live', action='store_true', default=production_build(), help='Enable indexing and production counts on the custom origin')
    args = parser.parse_args()
    if args.live and os.getenv('CF_PAGES') and os.getenv('CF_PAGES_BRANCH') != 'main':
        parser.error('Never enable live mode on a preview branch')
    build(Path(os.path.abspath(args.out)), args.live)
