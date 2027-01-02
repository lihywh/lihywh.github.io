#!/usr/bin/env python3
"""Check a Pages export and optionally compare anonymous, non-JavaScript live responses."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
from http.client import IncompleteRead
from html.parser import HTMLParser
import json
from pathlib import Path
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urljoin, urlsplit
from urllib.request import Request, urlopen
from xml.etree import ElementTree

from app_channels import directory_channels
from site_origins import profile_locale_path
from site_brand import ICONS
from site_origins import BRAND, LEGACY, WEB_APP, production_build


def require(value, note):
    if not value:
        raise ValueError(note)


class Page(HTMLParser):
    def __init__(self, html):
        super().__init__()
        self.nodes = []
        self.feed(html)
        self.close()

    def handle_starttag(self, name, attrs):
        self.nodes.append((name, dict(attrs)))

    def values(self, name, attr, **filters):
        return [row.get(attr) for tag, row in self.nodes if tag == name and
                all(row.get(k) == v for k, v in filters.items())]

    def links(self, kind):
        return [row['href'] for tag, row in self.nodes
                if tag == 'a' and kind in row.get('class', '').split()]


def local_path(out, path):
    return out / (path.lstrip('/') + ('index.html' if path.endswith('/') else ''))


def check(out, live):
    def read(path):
        return local_path(out, path).read_text()

    def load(path):
        return json.loads(read(path))

    for path in out.rglob('*'):
        require(not path.is_symlink() and path.suffix not in ('.gs', '.py', '.mjs', '.md') and
                path.name not in ('scripts', '_website-counts', '_app-home', '.git'), f'Private asset: {path}')
    headers = read('/_headers')
    require('Cache-Control: public, max-age=0, must-revalidate, no-transform' in headers,
            'Keep contact addresses readable and prevent added tracking scripts')
    require('X-Robots-Tag: noindex' in headers and ('https://:project.pages.dev/*' in headers) == live,
            'Indexing policy mismatch')
    require((BRAND + '/sitemap.xml' in read('/robots.txt')) == live, 'Sitemap policy mismatch')
    js = read('/download/site-analytics.js')
    require(f"const siteOrigin = '{BRAND}';" in js and
            f"const qaOnly = {str(not live).lower()};" in js, 'Analytics guard mismatch')
    require('google.com,' in read('/app-ads.txt'), 'Missing ad seller')
    catalog = load('/download/apps.json')
    manifests = {a['page']: load(a['page'] + 'app-home.json') for a in catalog}
    require(len(manifests) == len(catalog) == len({m['package_id'] for m in manifests.values()}),
            'Duplicate catalog item')
    policies = {m['privacy_policy'] for m in manifests.values() if m['privacy_policy'].startswith(LEGACY + '/')}
    redirects = read('/_redirects').splitlines()
    for address in policies:
        require(f'{urlsplit(address).path} {address} 302' in redirects, 'Missing policy redirect: ' + address)
    require(f'{WEB_APP}* {LEGACY}{WEB_APP}:splat 302' in redirects, 'Progress origin not preserved')
    urls = [loc.text for loc in ElementTree.fromstring(read('/sitemap.xml')).findall("./{*}url/{*}loc")]
    require(urls and len(urls) == len(set(urls)), 'Empty or duplicate sitemap')
    targets = {'/app-ads.txt', '/robots.txt', '/sitemap.xml', '/privacy/', '/download/apps.json',
               '/download/promotions.json', '/download/site-analytics.js'}
    targets.update(ICONS)
    for asset in ICONS:
        require(local_path(out, asset).is_file(), 'Missing site asset: ' + asset)
    for absolute in urls:
        require(absolute.startswith(BRAND + '/'), 'Wrong sitemap origin: ' + absolute)
        path = urlsplit(absolute).path
        targets.add(absolute[len(BRAND):])
        doc = Page(read(path))
        pinned = '?lang=' + doc.values('html', 'lang')[0] if 'data-detect-language' in read(path) else ''
        require(absolute == BRAND + path + pinned, 'Unstable language in sitemap: ' + absolute)
        require(doc.values('link', 'href', rel='canonical') == [absolute], 'Wrong canonical: ' + path)
    for file in out.rglob('*.html'):
        path = '/' + file.relative_to(out).as_posix().removesuffix('index.html')
        doc = Page(file.read_text())
        icons = doc.values('link', 'href', rel='icon')
        require(icons, 'Missing tab icon: ' + path)
        if '/favicon.svg' in icons:
            require(icons == ['/favicon.ico', '/icon-192.png', '/favicon.svg'] and
                    doc.values('link', 'href', rel='apple-touch-icon') == ['/apple-touch-icon.png'],
                    'Incomplete site icons: ' + path)
        if path != '/404.html':
            targets.add(path)
        for tag, row in doc.nodes:
            for attr in ('href', 'src', 'poster', 'content'):
                if attr == 'content' and row.get('property') not in ('og:url', 'og:image'):
                    continue
                ref = row.get(attr, '')
                if not ref or ref.startswith(('#','mailto:', 'data:','tel:')):
                    continue
                target = urljoin(BRAND + path, ref)
                if target.startswith(LEGACY + '/'):
                    require(target in policies or target == LEGACY + WEB_APP, f'Stale link: {path} -> {target}')
                if target.startswith(BRAND + '/'):
                    dest = urlsplit(target).path
                    require(local_path(out, dest).is_file(), f'Broken link: {path} -> {target}')
                    if row.get('property') == 'og:image':
                        targets.add(dest)
    all_channels = []
    for path, meta in manifests.items():
        item = next(a for a in catalog if a['page'] == path)
        apk, stores = directory_channels(item, meta)
        expected = ([apk['url']] if apk else []) + [s['url'] for s in stores]
        all_channels.extend(expected)
        targets.add(path + 'app-home.json')
        targets.add(path + 'icon.png')
        for address in [path, *(profile_locale_path(path, meta['package_id'], lang) for lang in meta.get('translations', {}))]:
            pinned = '?lang=' + meta['lang'] if address == path and meta.get('translations') else ''
            require(BRAND + address + pinned in urls, 'Missing locale: ' + address)
            doc = Page(read(address))
            require(doc.links('install-link') == expected, 'Wrong install links: ' + address)
            require(doc.values('input', 'value', id='app-address') == [BRAND + path], 'Wrong share: ' + address)
            # Keep the app share target stable. Cards for localized URLs identify their own page.
            require(doc.values('meta', 'content', property='og:url') == [BRAND + address + pinned], 'Wrong card: ' + address)
            require(urljoin(BRAND, meta['privacy_policy']) in doc.values('a','href'), 'Wrong policy: ' + address)
            lang = doc.values('html', 'lang')[0]
            wanted = set()
            for base, other in manifests.items():
                if base == path:
                    continue
                if lang in other.get('translations', {}):
                    wanted.add(profile_locale_path(base, other['package_id'], lang))
                elif lang == other['lang'] and other.get('translations'):
                    wanted.add(base + '?lang=' + lang)
                else:
                    wanted.add(base)
            _, marker, catalog_html = read(address).partition('<section class="app-catalog"')
            require(marker, 'Missing app catalog: ' + address)
            more = Page(catalog_html.partition('</section>')[0])
            others = more.values('a', 'href')
            require(set(others) == wanted and len(others) == len(wanted),
                    'Incomplete, wrong language or self-referencing catalog: ' + address)
        if 'galaxy' in meta:
            address = path + 'galaxy/'
            require(Page(read(address)).values('input', 'value', id='app-address') == [BRAND+address],
                    'Wrong Galaxy share: ' + address)
    for path in ['/', '/en/', '/zh-hant/']:
        require(sorted(Page(read(path)).links('app-download')) == sorted(all_channels),
                'Directory channels do not match: ' + path)
    print(f'{len(urls)} sitemap URLs, {len(catalog)} apps, {len(all_channels)} install links per locale, '
          f'{len(policies)} external policies, {len(targets)} deployment checks')
    return sorted(targets)


def remote(out, paths, live, preview=False):
    host = 'https://amaoapps.pages.dev' if preview else BRAND
    headers = {'Cache-Control': 'no-cache', 'User-Agent': f'AmaoWebsiteCheck/1.0 (+{BRAND}/)'}

    def verify(path):
        for attempt in range(3):
            try:
                with urlopen(Request(host+path, headers=headers), timeout=25) as response:
                    dest = response.url
                    require(dest == host+path or (path.endswith('.html') and dest == host+path[:-5]), dest)
                    require(response.status == 200, 'HTTP %s' % response.status)
                    if path == '/':
                        noindex = 'noindex' in response.headers.get('X-Robots-Tag', '')
                        require(noindex == (preview or not live), 'Indexing header')
                        require('no-transform' in response.headers.get('Cache-Control',''), 'Transform policy')
                    if path == '/app-ads.txt':
                        require(response.headers.get_content_type() == 'text/plain', 'Seller file MIME')
                    if path in ICONS:
                        require(response.headers.get_content_type() in ICONS[path],
                                'Site asset MIME: ' + response.headers.get_content_type())
                    received = response.read()
                    expected = local_path(out, urlsplit(path).path).read_bytes()
                    require(received == expected, 'Unexpected response sha256=' + hashlib.sha256(received).hexdigest())
                return None
            except (HTTPError, ValueError) as error:
                return path + ': ' + str(error)
            except (URLError, OSError, IncompleteRead) as error:
                if attempt == 2:
                    return path + ': ' + str(error)
                time.sleep(1 + attempt)
    with ThreadPoolExecutor(5) as pool:
        errors = list(filter(None, pool.map(verify, paths)))
    require(not errors, f'{len(errors)} failures\n' + '\n'.join(errors))
    print('Remote responses match the local export.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out', type=Path)
    parser.add_argument('--live', action='store_true', default=production_build())
    target = parser.add_mutually_exclusive_group()
    target.add_argument('--remote', action='store_true', help='Check the deployed custom domain')
    target.add_argument('--preview', action='store_true', help='Check the project pages.dev site')
    args = parser.parse_args()
    paths = check(args.out, args.live)
    if args.remote or args.preview:
        remote(args.out, paths, args.live, args.preview)
