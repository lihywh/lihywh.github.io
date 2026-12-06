#!/usr/bin/env python3
"""Generate a static app homepage with its public install and privacy links."""

import argparse
from html import escape
import json
from pathlib import Path
import re
import runpy
from string import Template
from urllib.parse import parse_qs, urlsplit


ROOT = Path(__file__).resolve().parents[1]
SITE = 'https://lihywh.github.io'
CATALOG = runpy.run_path(str(ROOT / 'scripts/update-app-catalog.py'))
PAGE = re.compile(r'/(?:[a-z0-9-]+/)+')
LANGUAGES = {'en': 'English', 'zh-Hans': '简体中文', 'zh-Hant': '繁體中文'}
STRINGS = {
    'home_label': ('App homepage', '应用官网', '應用程式官網'),
    'install_label': ('Install', '下载安装', '下載安裝'),
    'download_apk': ('Download APK', '下载 APK', '下載 APK'),
    'install_help': ('APK installation and release details', 'APK 安装与版本信息', 'APK 安裝與版本資訊'),
    'apk_instructions': (
        'On Android, open the downloaded APK. If prompted, allow this browser to install apps and return to the installer.',
        '在 Android 上打开下载的 APK。若系统提示，请允许当前浏览器安装未知应用，再返回安装界面。',
        '在 Android 上開啟已下載的 APK。若系統提示，請允許目前的瀏覽器安裝未知的應用程式，再返回安裝畫面。',
    ),
    'release_label': ('Release details', '查看发行说明', '查看發行說明'),
    'share_label': ('Share app', '分享 App', '分享 App'),
    'address_label': ('Official app address', '应用官网地址', '應用程式官網網址'),
    'system_share': ('Open share menu', '打开系统分享', '開啟系統分享'),
    'copy_label': ('Copy link', '复制链接', '複製連結'),
    'copied': ('Link copied.', '链接已复制。', '連結已複製。'),
    'select_address': ('Select and copy the address above.', '请选中上方地址并手动复制。', '請選取上方網址並手動複製。'),
    'use_copy': ('Could not open the share menu. Use Copy link.', '无法打开系统分享，请使用「复制链接」。', '無法開啟系統分享，請使用「複製連結」。'),
    'screens_label': ('Screenshots', '应用截图', '應用程式截圖'),
    'privacy_section': ('Privacy and permissions', '隐私与授权', '隱私權與授權'),
    'privacy_label': ('Privacy policy', '隐私政策', '隱私權政策'),
    'preview_label': ('Template preview', '模板预览', '範本預覽'),
    'official_label': ('Official app page', '应用正式官网', '應用程式正式官網'),
    'languages_label': ('Page language', '页面语言', '頁面語言'),
}


def local_file(url):
    if not re.fullmatch(r'/(?:[a-zA-Z0-9_.-]+/)*[a-zA-Z0-9_.-]+', url) or any(
        part in ('.', '..') for part in url.split('/')
    ):
        raise ValueError(f'Expected a site asset path: {url}')
    if not CATALOG['site_file'](url).is_file():
        raise ValueError(f'Site file not found: {url}')
    return url


def https_link(url):
    parts = urlsplit(url)
    if (parts.scheme != 'https' or not parts.hostname or parts.username or parts.password
            or any(ord(char) <= 32 or char == '\\' for char in url)):
        raise ValueError(f'Expected a public HTTPS URL: {url}')
    return url


def site_links(config, page):
    catalog_page = config.get('catalog_page', page)
    if not PAGE.fullmatch(catalog_page):
        raise ValueError(f'Invalid catalogue page: {catalog_page}')
    preview = config.get('preview', False)
    if preview and (catalog_page == page or not CATALOG['site_file'](catalog_page + 'index.html').is_file()):
        raise ValueError('A preview must name an existing official app page')
    privacy = config['privacy_policy']
    if PAGE.fullmatch(privacy):
        local_file(privacy + 'index.html')
        privacy_url = SITE + privacy
    else:
        privacy_url = SITE + local_file(privacy) if privacy.startswith('/') else https_link(privacy)
    return {'official_url': SITE + (catalog_page if preview else page), 'privacy_url': privacy_url}


def install_html(config, labels):
    links = []
    for store in config.get('stores', []):
        url = https_link(store['url'])
        parts = urlsplit(url)
        if parts.hostname == 'play.google.com' and (
            parts.path != '/store/apps/details' or parse_qs(parts.query).get('id') != [config['package_id']]
        ):
            raise ValueError('Google Play URL must match package_id')
        if parts.hostname == 'galaxystore.samsung.com' and parts.path.rstrip('/') != f'/detail/{config["package_id"]}':
            raise ValueError('Galaxy Store URL must match package_id')
        status = store.get('status', 'public')
        if status == 'pending':
            continue
        if status != 'public':
            raise ValueError(f'Unknown store status: {status}')
        primary = ' primary' if not links else ''
        label = f"{labels['install_label']} <small>{escape(store['name'])}</small>" if primary else escape(store['name'])
        links.append(f'<a class="install-link{primary}" href="{escape(url)}">{label}</a>')

    apk = config.get('apk')
    details = ''
    if apk:
        repo, asset = apk['repo'], apk['asset']
        tag = apk.get('tag')
        if not re.fullmatch(r'[a-zA-Z0-9-]+/[a-zA-Z0-9][a-zA-Z0-9._-]*', repo):
            raise ValueError('Expected apk.repo in owner/repo format')
        if not re.fullmatch(r'[a-zA-Z0-9][a-zA-Z0-9._-]*\.apk', asset):
            raise ValueError('Expected a GitHub Release APK asset name')
        if tag is not None and not re.fullmatch(r'[a-zA-Z0-9][a-zA-Z0-9._-]*', tag):
            raise ValueError('Invalid GitHub Release tag')
        if repo.lower() == 'lihywh/lihywh.github.io' and tag is None:
            raise ValueError('Use an explicit tag in the shared site release repository')
        releases = f'https://github.com/{repo}/releases'
        url = f'{releases}/download/{tag}/{asset}' if tag else f'{releases}/latest/download/{asset}'
        notes = f'{releases}/tag/{tag}' if tag else f'{releases}/latest'
        primary = ' primary' if not links else ''
        label = f"{labels['install_label']} <small>Android APK</small>" if primary else labels['download_apk']
        links.append(f'<a class="install-link{primary}" href="{url}">{label}</a>')
        checksum = ''
        if tag:
            sha, size = apk['sha256'], apk['size_bytes']
            if not re.fullmatch(r'[a-fA-F0-9]{64}', sha) or type(size) is not int or size <= 0:
                raise ValueError('Expected APK size in bytes and a SHA-256 digest')
            size_mib = size / (1024 * 1024)
            details = f'<p class="install-meta">{escape(apk["version"])} · Android {escape(apk["min_android"])} · {size_mib:.1f} MiB</p>\n'
            checksum = f'<p>SHA-256 <code>{sha.lower()}</code></p>\n'
        details += (f'<details class="install-help"><summary>{labels["install_help"]}</summary>\n'
                    f'<p>{labels["apk_instructions"]}</p>\n{checksum}'
                    f'<a href="{notes}">{labels["release_label"]}</a></details>')

    note = config.get('availability_note', '')
    if not links and not note.strip():
        raise ValueError('Add an availability note when there are no public install channels')
    actions = f'<div class="install-actions">{"".join(links)}</div>\n' if links else ''
    if note:
        details += f'\n<p class="install-note">{escape(note)}</p>'
    return actions + details, bool(links)


def image_info(image):
    width, height = image['width'], image['height']
    if any(type(value) is not int or value <= 0 for value in (width, height)):
        raise ValueError('Images need positive integer dimensions')
    return local_file(image['path']), width, height


def render(config, page, links, language_urls=None):
    lang = config['lang']
    index = tuple(LANGUAGES).index(lang)
    labels = {key: escape(values[index]) for key, values in STRINGS.items()}
    installs, downloadable = install_html(config, labels)
    apps = json.loads((ROOT / 'download/apps.json').read_text(encoding='utf-8'))
    listed = next((app for app in apps if app['page'] == page), None)
    preview = config.get('preview', False)
    if listed and (preview or not downloadable):
        raise ValueError('Only publicly installable app pages belong in download/apps.json')

    icon = local_file(config['icon'])
    if listed and icon != page + 'icon.png':
        raise ValueError('A listed page must use the same icon.png as the catalogue')
    image = config['preview_image']
    src, width, height = image_info(image)
    screens = []
    for shot in config['screenshots']:
        path, shot_width, shot_height = image_info(shot)
        caption = escape(shot['caption'])
        screens.append(
            f'<li><a href="{escape(path)}"><img src="{escape(path)}" width="{shot_width}" height="{shot_height}" '
            f'alt="" loading="lazy"><span>{caption}</span></a></li>'
        )
    if not screens:
        raise ValueError('Add at least one app screenshot')

    hint = config.get('privacy_hint')
    official_url = escape(links['official_url'])
    notice = ''
    if preview:
        notice = (f'    <p class="preview-notice">{labels["preview_label"]} · '
                  f'<a href="{official_url}">{labels["official_label"]}</a></p>')
    catalog_entry = listed or {'page': config.get('catalog_page', page), 'group': config['group']}
    catalog = CATALOG['render_catalog'](apps, catalog_entry)
    language_nav = ''
    if language_urls:
        current = language_urls[lang]
        browser_default = ' data-detect-language' if current == page else ''
        choices = []
        for locale, url in language_urls.items():
            name = LANGUAGES[locale]
            if locale == lang:
                choices.append(f'<span lang="{locale}" aria-current="true">{name}</span>')
            else:
                explicit = '?lang=' + locale if url == page else ''
                choices.append(f'<a lang="{locale}" hreflang="{locale}" href="{url}{explicit}">{name}</a>')
        language_nav = (f'    <nav class="app-languages" aria-label="{labels["languages_label"]}"{browser_default}>'
                        + ''.join(choices) + '</nav>')
    template = Template((ROOT / '_app-home/index.html').read_text(encoding='utf-8'))
    return template.substitute(
        **labels, lang=lang, name=escape(config['name']), description=escape(config['description']),
        icon=escape(icon), official_url=official_url, privacy_url=escape(links['privacy_url']),
        preview_path=escape(src), preview_url=escape(SITE + src), preview_width=width, preview_height=height,
        preview_alt=escape(image['alt']), preview_notice=notice, install_actions=installs,
        privacy_hint=f'<p>{escape(hint)}</p>' if hint else '', screenshots='\n      ' + '\n      '.join(screens) + '\n    ',
        language_nav=language_nav, catalog=catalog,
        robots='  <meta name="robots" content="noindex, follow">' if preview else '',
    )


def render_pages(config, page, links):
    translations = config.get('translations', {})
    if not translations:
        return {page: render(config, page, links)}
    urls = {config['lang']: page}
    for locale in translations:
        if locale not in LANGUAGES or locale in urls:
            raise ValueError(f'Invalid translation language: {locale}')
        urls[locale] = page + locale.lower() + '/'
    pages = {page: render(config, page, links, urls)}
    for locale, values in translations.items():
        localized = {**config, 'lang': locale}
        for key in ('name', 'description', 'screenshots', 'privacy_hint', 'availability_note'):
            if key in values:
                localized[key] = values[key]
        if 'preview_alt' in values:
            localized['preview_image'] = {**config['preview_image'], 'alt': values['preview_alt']}
        pages[urls[locale]] = render(localized, page, links, urls)
    return pages


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('manifest', nargs='*', type=Path, help='App configuration files. Defaults to all download/ and top-level app folders.')
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--check', action='store_true', help='Check that generated pages match their configuration.')
    mode.add_argument('--links', action='store_true', help='Print the canonical share URL and privacy policy URL for one app.')
    args = parser.parse_args()
    manifests = args.manifest or sorted({*ROOT.glob('*/app-home.json'), *(ROOT / 'download').rglob('app-home.json')})
    if args.links and len(manifests) != 1:
        parser.error('--links needs exactly one app-home.json')
    for manifest in manifests:
        try:
            manifest = manifest.absolute()
            page = '/' + manifest.parent.relative_to(ROOT).as_posix() + '/'
            if manifest.name != 'app-home.json' or not PAGE.fullmatch(page) or manifest.resolve() != manifest:
                raise ValueError('Expected app-home.json in a regular site folder')
            config = json.loads(manifest.read_text(encoding='utf-8'))
            links = site_links(config, page)
            if args.links:
                print(json.dumps(links, ensure_ascii=False, indent=2))
                continue
            for url, content in render_pages(config, page, links).items():
                output = ROOT / url.lstrip('/') / 'index.html'
                if output.resolve() != output:
                    raise ValueError(f'Output is a symlink: {output}')
                existing = output.read_text(encoding='utf-8') if output.exists() else ''
                if existing == content:
                    print(f'Up to date: {url}')
                elif args.check:
                    raise ValueError(f'Regenerate {url}index.html')
                else:
                    output.parent.mkdir(exist_ok=True)
                    output.write_text(content, encoding='utf-8')
                    print(f'Generated: {url}')
        except (KeyError, ValueError, OSError) as error:
            parser.exit(1, f'{manifest}: {error}\n')


if __name__ == '__main__':
    main()
