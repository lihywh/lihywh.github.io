#!/usr/bin/env python3
"""Generate a static app homepage with its public install and privacy links."""

import argparse
from html import escape
import json
from pathlib import Path
import re
import runpy
from string import Template
from urllib.parse import urlsplit
from xml.sax.saxutils import escape as xml_escape

from site_origins import BRAND, LEGACY, SITE, app_links, profile_locale_path, localized_paths
from app_channels import directory_channels, install_channels, https_link
from lessons import TEXT, LESSONS, matches, render_lesson
import editorial
import reading
import tutorials
import ride_notes


ROOT = Path(__file__).resolve().parents[1]
CATALOG = runpy.run_path(str(ROOT / 'scripts/update-app-catalog.py'))
PAGE = re.compile(r'/(?:[a-z0-9-]+/)+')
LANGUAGES = CATALOG['LANGUAGES']
STRINGS = {
    'home_label': ('App homepage', '应用官网', '應用程式官網'),
    'install_label': ('Install', '下载安装', '下載安裝'),
    'download_apk': ('Download APK', '下载 APK', '下載 APK'),
    'install_help': ('APK installation and release details', 'APK 安装与版本信息', 'APK 安裝與版本資訊'),
    'apk_instructions': (
        'On Android, open the downloaded APK. If prompted, allow this browser to install apps and return to the installer. '
        'To update an existing installation, use the same download source so the signing certificate matches.',
        '在 Android 上打开下载的 APK。若系统提示，请允许当前浏览器安装未知应用，再返回安装界面。'
        '已安装的应用请通过原下载渠道更新，以保持签名一致。',
        '在 Android 上開啟已下載的 APK。若系統提示，請允許目前的瀏覽器安裝未知的應用程式，再返回安裝畫面。'
        '已安裝的應用程式請透過原下載管道更新，以維持簽章一致。',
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
    'all_downloads_label': ('All download options', '查看官网的下载方式', '查看官網的下載方式'),
    'languages_label': ('Page language', '页面语言', '頁面語言'),
    'resources_label': ('App resources', '应用资源', '應用程式資源'),
}


def local_file(url):
    if not re.fullmatch(r'/(?:[a-zA-Z0-9_.-]+/)*[a-zA-Z0-9_.-]+', url) or any(
        part in ('.', '..') for part in url.split('/')
    ):
        raise ValueError(f'Expected a site asset path: {url}')
    if not CATALOG['site_file'](url).is_file():
        raise ValueError(f'Site file not found: {url}')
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
    apk, stores = install_channels(config)
    details = ''
    if apk:
        links.append(f'<a class="install-link primary" href="{escape(apk["url"])}">{labels["download_apk"]}</a>')
        checksum = ''
        if apk.get('tag'):
            size_mib = apk['size_bytes'] / (1024 * 1024)
            details = f'<p class="install-meta">{escape(apk["version"])} · Android {escape(apk["min_android"])} · {size_mib:.1f} MiB</p>\n'
            checksum = f'<p>SHA-256 <code>{apk["sha256"].lower()}</code></p>\n'
        details += (f'<details class="install-help"><summary>{labels["install_help"]}</summary>\n'
                    f'<p>{labels["apk_instructions"]}</p>\n{checksum}'
                    f'<a href="{escape(apk["notes"])}">{labels["release_label"]}</a></details>')

    for store in stores:
        primary = ' primary' if not links else ''
        name = escape(store['name'])
        label = f"{labels['install_label']} <small>{name}</small>" if primary else name
        links.append(f'<a class="install-link{primary}" href="{escape(store["url"])}">{label}</a>')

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


def resource_url(url):
    if PAGE.fullmatch(url):
        local_file(url + 'index.html')
        return url
    if url.startswith('/'):
        return local_file(url)
    if url == '#demo' or re.fullmatch(r'mailto:[A-Za-z0-9_.+@-]+', url):
        return url
    return https_link(url)


def render_resources(config, labels):
    links = ''.join(f'<li><a href="{escape(resource_url(item["url"]))}">{escape(item["label"])}</a></li>'
                    for item in config.get('resources', []))
    if config['package_id'] == 'com.amao.origami':
        items = config.get('resources', [])
        public, technical = [], []
        for item in items:
            part = technical if re.search(r'\.zip|sha256|checksum|校验|校驗|檢查碼|檢核碼|素材|press kit|checksums?', item['url']+' '+item['label'], re.I) else public
            part.append(f'<li><a href="{escape(resource_url(item["url"]))}">{escape(item["label"])}</a></li>')
        if technical:
            heading = ('发行素材与文件校验', '發行素材與檔案驗證', 'Press kit and file verification')[editorial.LANGS.index(config['lang'])]
            return (f'<nav class="app-resources" aria-label="{labels["resources_label"]}"><ul>{"".join(public)}</ul></nav>'
                    f'<details class="press-links"><summary>{heading}</summary><ul>{"".join(technical)}</ul></details>')
    return (f'<nav class="app-resources" aria-label="{labels["resources_label"]}"><ul>{links}</ul></nav>'
            if links else '')


def render_video(config):
    video = config.get('video')
    if not video:
        return ''
    path, width, height = image_info(video)
    poster = escape(local_file(video['poster']))
    title = escape(video['title'])
    if note := video.get('disclosure'):
        link = f'<a href="{escape(path)}">{escape(video["fallback_label"])}</a>'
        return (f'<details class="app-demo" id="short-demo">'
                f'<summary id="short-demo-title">{title}</summary>'
                f'<p id="short-demo-note">{escape(note)}</p>'
                f'<video controls playsinline preload="none" poster="{poster}" src="{escape(path)}" '
                f'width="{width}" height="{height}" style="max-width:17rem" '
                f'aria-labelledby="short-demo-title" aria-describedby="short-demo-note"></video>'
                f'<p>{link}</p></details>')
    return (f'<section class="app-demo" id="demo" aria-labelledby="demo-title">'
            f'<h2 id="demo-title">{title}</h2>'
            f'<video controls playsinline preload="none" poster="{poster}" src="{escape(path)}" '
            f'width="{width}" height="{height}" aria-labelledby="demo-title"></video></section>')


def render(config, page, links, language_urls=None, channel=None):
    lang = config['lang']
    index = tuple(LANGUAGES).index(lang)
    labels = {key: escape(values[index]) for key, values in STRINGS.items()}
    installs, downloadable = install_html(config, labels)
    apps = json.loads((ROOT / 'download/apps.json').read_text(encoding='utf-8'))
    listed = next((app for app in apps if app['page'] == page), None)
    preview = config.get('preview', False)
    if listed and not channel:
        directory_channels(listed, config)
    guided = listed and listed.get('presentation') != 'profile'
    if general_url := links.get('general_url'):
        installs += (f'\n          <p class="install-note"><a href="{escape(general_url)}">'
                     f'{labels["all_downloads_label"]}</a></p>')

    icon = local_file(config['icon'])
    if listed and icon != page + 'icon.png':
        raise ValueError('A listed page must use the same icon.png as the catalogue')
    slug = page.rstrip('/').split('/')[-1]
    lesson = LESSONS[slug][lang] if guided else None
    headline = lead = walkthrough = ''
    story = editorial.edition(slug, lang, config) if guided else None
    share_title = config['name']
    share_description = config['description']
    if story:
        share_title += ' · ' + story['title']
        share_description = story['share']
        if not matches(story['cover'], lang):
            raise ValueError('Wrong product cover ' + slug)
        image = dict(path=story['cover'], width=1200, height=630, alt=share_title)
        headline = f'<strong class="story-title">{escape(story["headline"])}</strong>'
        lead = editorial.lead(config, lang, story)
        walkthrough = editorial.walkthrough(slug, lang, story, config)
    else:
        image = config['preview_image']
        if listed and not matches(image['path'], lang):
            # Reuse an approved screenshot in this locale for the card and hero.
            shot = config['screenshots'][0]
            if not matches(shot['path'], lang):
                raise ValueError('Missing localized profile preview ' + slug)
            image = dict(shot, alt=shot['caption'])
    src, width, height = image_info(image)
    page_title = f'{config["name"]} · {labels["home_label"]}'
    search_description = config['description']
    lesson_assets = ''
    local_video = config.get('video')
    if lesson:
        page_title = share_title + ' · ' + TEXT[lang][-1]
        search_description = story['search']
        if channel:
            page_title = f'{config["name"]} for Android | Galaxy Store'
            search_description = 'For compatible Samsung devices. ' + search_description
        lesson_assets = '\n  <link rel="stylesheet" href="/download/lessons.css">\n  <link rel="stylesheet" href="/guides/examples.css">'
        if lesson.get('youtube') and not channel:
            lesson_assets += '\n  <script src="/download/lessons.js" defer></script>'
        feature = render_lesson(lesson, lang, channel)
        # A reviewed lesson replaces the legacy product reel on listed pages.
        local_video = None
    else:
        art = config.get('hero_image', image)
        path, w, h = image_info(art)
        style = 'app-art story-shot' if listed and h > w else 'app-art'
        feature = (f'<figure class="{style}">\n'
                   f'        <img src="{escape(path)}" alt="{escape(art["alt"])}" width="{w}" height="{h}" fetchpriority="high">\n'
                   '      </figure>')
    screens = []
    for shot in config.get('screenshots', []):
        path, shot_width, shot_height = image_info(shot)
        if listed and not matches(path, lang):
            raise ValueError(f"Wrong screenshot language for {lang}: {path}")
        caption = escape(shot['caption'])
        screens.append(
            f'<li><a href="{escape(path)}"><img src="{escape(path)}" width="{shot_width}" height="{shot_height}" '
            f'alt="{caption}" loading="lazy"><span aria-hidden="true">{caption}</span></a></li>'
        )
    if screens and config.get('screenshots_pending'):
        raise ValueError('Clear screenshots_pending when adding reviewed screenshots')
    if not screens and downloadable and not (lesson and config.get('screenshots_pending') is True):
        raise ValueError('Add at least one app screenshot')
    screenshots = ''
    if screens:
        screenshots = ('    <section class="screenshots" aria-labelledby="screens-title">\n'
                       f'      <h2 id="screens-title">{labels["screens_label"]}</h2>\n'
                       '      <ul>\n        ' + '\n        '.join(screens) + '\n      </ul>\n    </section>')

    hint = config.get('privacy_hint')
    official_url = escape(links['official_url'])
    notice = ''
    if preview:
        notice = (f'    <p class="preview-notice">{labels["preview_label"]} · '
                  f'<a href="{official_url}">{labels["official_label"]}</a></p>')
    catalog_entry = listed or {'page': config.get('catalog_page', page), 'group': config['group']}
    catalog = CATALOG['render_catalog'](apps, catalog_entry, lang, channel)
    language_nav = ('    ' + CATALOG['render_language_nav'](lang, language_urls, labels['languages_label'], 'app-languages')
                    if language_urls else '')
    canonical_url = links['official_url']
    alternates = ''
    if language_urls and not preview:
        default_path = next(iter(language_urls.values()))
        indexed = localized_paths(language_urls)
        if (page, config['package_id']) == ('/download/domino-chime/', 'com.amao.dominochime'):
            indexed.update({locale: page + locale + '/' for locale in ('ja', 'de', 'pt-BR')})
        canonical_url = SITE + indexed[lang]
        alternates = '\n' + '\n'.join(
            f'  <link rel="alternate" hreflang="{locale}" href="{escape(SITE + path)}">'
            for locale, path in (*indexed.items(), ('x-default', default_path))
        )
    after_hero = jump = guide = ''
    if guided and not channel:
        lesson_assets += '\n  <link rel="stylesheet" href="/guides/reading.css">'
        config = {**config, 'resources': tutorials.resources(slug, lang, config.get('resources', []))}
        guide = '\n        ' + reading.guide_link(slug, lang)
        if slug in reading.SERIES:
            copy = reading.COPY[lang]
            label = copy['explore'].format(name=config['name'])
            _, articles, _ = reading.edition(slug, lang)
            count = copy['count'].format(n=len(articles))
            jump = f'\n        <a class="read-jump" href="#explore">{escape(label)} · {count} ↓</a>'
            if slug == 'rideledger':
                start = ('户外记录、试骑与器械连接', '戶外記錄、試騎與器材連線',
                         'Outdoor GPS, simulation and trainer setup')[editorial.LANGS.index(lang)]
                jump = f'<a class="start-riding" href="#try">{start} ↓</a>' + jump
            after_hero = '\n    ' + feature
            feature = reading.shelf(slug, lang, on_app=True)
        config['resources'].append({'label': reading.COPY[lang]['hub'], 'url': reading.HUB[lang]})
        if (config.get('video') or {}).get('disclosure'):
            after_hero += '\n    ' + render_video(config)
            local_video = None
    template = Template((ROOT / '_app-home/index.html').read_text(encoding='utf-8'))
    return template.substitute(
        headline=headline, lead=lead, walkthrough=walkthrough,
        share_title=escape(share_title), share_description=escape(share_description),
        **labels, lang=lang, name=escape(config['name']), description=escape(config['description']),
        analytics_app='' if preview else f' data-analytics-app="{escape(config["package_id"])}"',
        analytics_assets='' if preview else '\n' + CATALOG['ANALYTICS_ASSETS'],
        analytics_settings='' if preview else '\n' + CATALOG['render_analytics_settings'](lang),
        icon=escape(icon), official_url=official_url, privacy_url=escape(links['privacy_url']),
        canonical_url=escape(canonical_url), alternates=alternates,
        preview_url=escape(SITE + src), preview_width=width, preview_height=height,
        preview_alt=escape(image['alt']), preview_notice=notice,
        install_actions='          ' + installs.strip() if installs else '',
        feature=feature, after_hero=after_hero, jump=jump, guide=guide,
        lesson_assets=lesson_assets, page_title=escape(page_title),
        search_description=escape(search_description),
        privacy_hint=f'      <p>{escape(hint)}</p>' if hint else '', screenshots=screenshots,
        resources=render_resources(config, labels), video=render_video(config) if local_video else '',
        language_nav=language_nav, catalog=catalog,
        robots='  <meta name="robots" content="noindex, follow">' if preview else '',
    )


def render_languages(config, page, links, official_path, channel=None):
    translations = config.get('translations', {})
    if not translations:
        return {official_path: render(config, page, links, channel=channel)}
    urls = {config['lang']: official_path}
    for locale in translations:
        if locale not in LANGUAGES or locale in urls:
            raise ValueError(f'Invalid translation language: {locale}')
        urls[locale] = profile_locale_path(official_path, config['package_id'], locale)
    pages = {official_path: render(config, page, links, urls, channel)}
    for locale, values in translations.items():
        localized = {**config, 'lang': locale, 'screenshots_pending': values.get('screenshots_pending', False)}
        for key in ('name', 'description', 'screenshots', 'privacy_hint', 'availability_note', 'resources', 'video'):
            if key in values:
                localized[key] = values[key]
        if 'preview_alt' in values:
            localized['preview_image'] = {**config['preview_image'], 'alt': values['preview_alt']}
        pages[urls[locale]] = render(localized, page, links, urls, channel)
    return pages


def render_pages(config, page, links):
    pages = render_languages(config, page, links, page)
    if galaxy := config.get('galaxy'):
        unknown = galaxy.keys() - {'stores', 'resources', 'availability_note'}
        if unknown:
            raise ValueError(f'Unsupported Galaxy fields: {", ".join(sorted(unknown))}')
        if any(urlsplit(item['url']).hostname != 'galaxystore.samsung.com' for item in galaxy.get('stores', [])):
            raise ValueError('Galaxy channel pages only accept Samsung Galaxy Store links')
        channel_page = page + 'galaxy/'
        channel_config = {**config, 'stores': [], 'apk': None, 'resources': [], 'video': None,
                          'translations': {}, 'availability_note': '', **galaxy}
        channel_links = {**links, 'official_url': SITE + channel_page}
        if config.get('apk'):
            channel_links['general_url'] = links['official_url']
        pages.update(render_languages(channel_config, page, channel_links, channel_page, 'galaxy'))
    return pages


def write_generated(output, content, check):
    if output.resolve() != output:
        raise ValueError(f'Output is a symlink: {output}')
    relative = output.relative_to(ROOT)
    if output.is_file() and output.read_text(encoding='utf-8') == content:
        print(f'Up to date: /{relative}')
    elif check:
        raise ValueError(f'Regenerate /{relative}')
    else:
        output.parent.mkdir(parents=True, exist_ok=True)
        output.write_text(content, encoding='utf-8')
        print(f'Generated: /{relative}')


def sitemap(paths):
    rows = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    rows.extend(f'  <url><loc>{xml_escape(SITE + path)}</loc></url>' for path in sorted(paths))
    return '\n'.join([*rows, '</urlset>', ''])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('manifest', nargs='*', type=Path, help='App configuration files. Defaults to all download/ and top-level app folders.')
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--check', action='store_true', help='Check that generated pages match their configuration.')
    mode.add_argument('--links', action='store_true', help='Print the canonical share URL and privacy policy URL for one app.')
    parser.add_argument('--target', choices=('legacy', 'brand'), help='Override origin for --links only')
    args = parser.parse_args()
    if args.target and not args.links:
        parser.error('--target requires --links')
    manifests = args.manifest or sorted({*ROOT.glob('*/app-home.json'), *(ROOT / 'download').rglob('app-home.json')})
    if args.links and len(manifests) != 1:
        parser.error('--links needs exactly one app-home.json')
    apps = json.loads((ROOT / 'download/apps.json').read_text(encoding='utf-8'))
    catalogue_paths = {item['page'] for item in apps}
    guided_apps = [item for item in apps if item.get('presentation') != 'profile']
    guided_paths = {item['page'] for item in guided_apps}
    if not args.links and not args.manifest:
        for path, content in ride_notes.generate(CATALOG):
            write_generated(path, content, args.check)
    sitemap_paths = {
        *('/' + guide.parent.relative_to(ROOT).as_posix() + '/'
          for guide in (ROOT / 'guides').rglob('index.html')),
        *localized_paths(CATALOG['DIRECTORY_URLS']).values(),
        '/download/apkmanager/zh-hant/backup-apk/',
        '/download/gopad/galaxy/replay-a-go-game/',
        '/download/gopad/replay-ja/',
    }
    if '/download/domino-chime/' in catalogue_paths:
        # The existing stand-alone localizations retain their published URL case.
        sitemap_paths.update('/download/domino-chime/' + lang + '/'
                             for lang in ('ja', 'de', 'pt-BR'))
    for manifest in manifests:
        try:
            manifest = manifest.absolute()
            page = '/' + manifest.parent.relative_to(ROOT).as_posix() + '/'
            if manifest.name != 'app-home.json' or not PAGE.fullmatch(page) or manifest.resolve() != manifest:
                raise ValueError('Expected app-home.json in a regular site folder')
            config = json.loads(manifest.read_text(encoding='utf-8'))
            links = site_links(config, page)
            if args.links:
                origin = {'legacy': LEGACY, 'brand': BRAND}.get(args.target, SITE)
                print(json.dumps(app_links(links, config, origin), ensure_ascii=False, indent=2))
                continue
            if page in guided_paths:
                for url, content in tutorials.generate(page, config, CATALOG):
                    write_generated(ROOT / url.lstrip('/') / 'index.html', content, args.check)
                    sitemap_paths.add(url)
            for url, content in render_pages(config, page, links).items():
                output = ROOT / url.lstrip('/') / 'index.html'
                write_generated(output, content, args.check)
                if page in catalogue_paths and not config.get('preview') and not url.startswith(page + 'galaxy/'):
                    if url == page and config.get('translations'):
                        url += '?lang=' + config['lang']
                    sitemap_paths.add(url)
        except (KeyError, ValueError, OSError) as error:
            parser.exit(1, f'{manifest}: {error}\n')
    if not args.manifest and not args.links:
        try:
            for url, content in tutorials.collections(guided_apps, CATALOG):
                write_generated(ROOT / url.lstrip('/') / 'index.html', content, args.check)
                sitemap_paths.add(url)
            physical_paths = {urlsplit(path).path for path in sitemap_paths}
            for path in physical_paths:
                if not CATALOG['site_file'](path + 'index.html').is_file():
                    raise ValueError(f'Missing sitemap page: {path}')
            if not catalogue_paths.issubset(physical_paths):
                raise ValueError('Sitemap is missing catalogued apps')
            write_generated(ROOT / 'sitemap.xml', sitemap(sitemap_paths), args.check)
        except (ValueError, OSError) as error:
            parser.exit(1, f'{error}\n')


if __name__ == '__main__':
    main()
