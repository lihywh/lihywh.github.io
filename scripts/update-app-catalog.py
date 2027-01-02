#!/usr/bin/env python3
"""Regenerate the public app directory and More apps on registered download pages."""

import argparse
from datetime import date
from functools import lru_cache
from html import escape
import json
from pathlib import Path
import re
from string import Template

from site_origins import SITE, localized_paths, profile_locale_path
from app_channels import directory_channels
from lessons import matches
import reading
import site_brand

ROOT = Path(__file__).resolve().parents[1]
LANGUAGES = {'en': 'English', 'zh-Hans': '简体中文', 'zh-Hant': '繁體中文'}
DIRECTORY_URLS = {'zh-Hans': '/', 'en': '/en/', 'zh-Hant': '/zh-hant/'}
NAME_FIELDS = {'zh-Hans': 'hans', 'en': 'en', 'zh-Hant': 'hant'}
DIRECTORY_TEXT = {
    'zh-Hans': {
        'heading': '应用目录', 'description': '挑选一款游戏或实用工具，先读一篇文章、试一道练习，或直接下载 Android 应用。',
        'language': '页面语言', 'categories': '应用分类', 'latest': '最新上架', 'game': '游戏', 'utility': '工具',
        'empty': '暂无可公开安装的应用。', 'apk': '下载 APK', 'downloads': '{name}的下载渠道',
    },
    'en': {
        'heading': 'App directory', 'description': 'Explore Android games and tools by amao. Read a featured article, try a guide or download an app.',
        'language': 'Page language', 'categories': 'App categories', 'latest': 'Latest releases', 'game': 'Games', 'utility': 'Tools',
        'empty': 'No apps are currently available for public install.', 'apk': 'Download APK',
        'downloads': 'Download options for {name}',
    },
    'zh-Hant': {
        'heading': '應用程式目錄', 'description': '選一款遊戲或實用工具，先讀一篇文章、試做一道練習，或直接下載 Android 應用程式。',
        'language': '頁面語言', 'categories': '應用程式分類', 'latest': '最新上架', 'game': '遊戲', 'utility': '工具',
        'empty': '目前沒有可公開安裝的應用程式。', 'apk': '下載 APK', 'downloads': '{name}的下載管道',
    },
}
ANALYTICS_ASSETS = ('  <link rel="stylesheet" href="/download/site-analytics.css">\n'
                    '  <script src="/download/site-analytics.js?v=5" defer></script>')
ANALYTICS_TEXT = {
    'ja': ('Google アナリティクスの設定', 'このサイトでページの閲覧とダウンロードリンクのクリックを Google アナリティクスで集計してもよいですか？',
           'プライバシーについて', '許可する', '許可しない'),
    'vi': ('Cài đặt Google Analytics', 'Cho phép Google Analytics đếm lượt xem trang và lượt nhấp vào liên kết tải ứng dụng trên trang web này?',
           'Quyền riêng tư', 'Cho phép', 'Từ chối'),
    'en': ('Google Analytics settings', 'Allow Google Analytics to count visits and install-link clicks? Basic page-open totals are counted separately.',
           'Analytics privacy notice', 'Allow Google Analytics', 'Decline Google Analytics'),
    'zh-Hans': ('Google Analytics 设置', '是否允许 Google Analytics 统计访问和安装入口点击？页面打开总次数另行汇总。',
                '网站统计隐私说明', '允许 Google Analytics', '拒绝 Google Analytics'),
    'zh-Hant': ('Google Analytics 設定', '是否允許 Google Analytics 統計瀏覽和安裝入口點擊？網頁開啟總次數另行彙整。',
                '網站統計隱私說明', '允許 Google Analytics', '拒絕 Google Analytics'),
}
START = '<!-- app-catalog:start -->'
END = '<!-- app-catalog:end -->'
ASSETS = (
    '<link rel="stylesheet" href="/download/more-apps.css">\n'
    '<script src="/download/more-apps.js" defer></script>\n'
)

def site_file(path):
    resolved = (ROOT / path.lstrip('/')).resolve()
    if not resolved.is_relative_to(ROOT):
        raise ValueError(f'Path is outside the site: {path}')
    return resolved

@lru_cache(maxsize=None)
def manifest_for(page):
    return json.loads(site_file(page + 'app-home.json').read_text(encoding='utf-8'))


def localized_href(page, lang, config):
    translations = config.get('translations', {})
    if lang in translations:
        return profile_locale_path(page, config['package_id'], lang)
    if lang == config['lang'] and translations:
        return page + '?lang=' + lang
    return page


def local_label(app, lang):
    localized = escape(app[NAME_FIELDS[lang]])
    simplified, traditional = escape(app['hans']), escape(app['hant'])
    return f'data-catalog-hans="{simplified}" data-catalog-hant="{traditional}">{localized}'

def render_language_nav(lang, urls, label, css_class):
    default = next(iter(urls))
    detect = ' data-detect-language' if lang == default else ''
    choices = []
    for locale, url in localized_paths(urls).items():
        name = LANGUAGES[locale]
        if locale == lang:
            choices.append(f'<span lang="{locale}" aria-current="true">{name}</span>')
        else:
            choices.append(f'<a lang="{locale}" hreflang="{locale}" href="{escape(url)}">{name}</a>')
    return f'<nav class="{css_class}" aria-label="{escape(label)}"{detect}>{"".join(choices)}</nav>'

def render_analytics_settings(lang):
    title, prompt, privacy, allow, decline = (escape(text) for text in ANALYTICS_TEXT[lang])
    return '\n'.join([
        '  <footer class="analytics-settings" data-analytics-settings hidden>',
        '    <details>',
        f'      <summary>{title}</summary>',
        f'      <p>{prompt} <a href="/privacy/#{lang.lower()}">{privacy}</a></p>',
        '      <div class="analytics-choices">',
        f'        <button type="button" data-analytics-choice="allow" aria-pressed="false">{allow}</button>',
        f'        <button type="button" data-analytics-choice="decline" aria-pressed="false">{decline}</button>',
        '      </div>',
        '    </details>',
        '  </footer>',
    ])

def render_catalog(apps, current, lang, channel=None):
    others = [app for app in apps if app['page'] != current['page'] and (not channel or app.get(channel) is True)]
    others.sort(key=lambda app: app['group'] != current['group'])
    title = local_label({'en': 'More apps', 'hans': '更多应用', 'hant': '更多應用程式'}, lang)
    lines = [START, '<section class="app-catalog" aria-labelledby="app-catalog-title">',
             f'  <h2 id="app-catalog-title" {title}</h2>', '  <ul>']
    for app in others:
        page = escape(app['page'], quote=True)
        link = page + f'{channel}/' if channel else localized_href(page, lang, manifest_for(page))
        label = app
        if app.get('distribution') == 'store':
            label = {k: app[k] + ' · Google Play' for k in NAME_FIELDS.values()}
        lines.extend([
            f'    <li><a href="{link}">',
            f'      <img src="{page}icon.png" width="28" height="28" alt="" loading="lazy">',
            f'      <span {local_label(label, lang)}</span>',
            '      <span class="catalog-arrow" aria-hidden="true">›</span>',
            '    </a></li>',
        ])
    return '\n'.join([*lines, '  </ul>', '</section>', END])

def update_html(html, section):
    if ASSETS not in html:
        head_end = re.search(r'</head>|<body\b|<main\b', html)
        if not head_end:
            raise ValueError('Expected a head or body to insert catalogue assets')
        html = html[:head_end.start()] + ASSETS + html[head_end.start():]
    if START in html or END in html:
        if html.count(START) != 1 or html.count(END) != 1 or html.index(START) > html.index(END):
            raise ValueError('Invalid catalogue markers')
        start = html.index(START)
        end = html.index(END, start) + len(END)
        return html[:start] + section + html[end:]
    if html.count('</main>') != 1:
        raise ValueError('Expected one main element to insert catalogue')
    return html.replace('</main>', section + '\n</main>')

def profile_excerpt(app, lang):
    # Use the already published locale, without introducing editorial copy or guide data.
    m = app['config']
    cfg = m if m['lang'] == lang else m['translations'][lang]
    summary = re.split(r'(?<=。)|(?<=[.!?])\s+', cfg['description'], maxsplit=1)[0]
    shots = cfg['screenshots']
    shot = shots[min(1, len(shots) - 1)]
    prefix = app['page'] + 'screens/' + lang.lower() + '/'
    if not summary.strip() or not shot['caption'].strip() or not shot['path'].startswith(prefix):
        raise ValueError('Missing localized profile material: ' + app['page'])
    return summary, shot


def directory_card(app, lang, labels):
    page = app['page']
    config = app['config']
    apk, stores = app['channels']
    slug = page.rstrip('/').split('/')[-1]
    profile = app.get('presentation') == 'profile'
    description = profile_excerpt(app, lang)[0] if profile else reading.BLURBS[slug][lang]
    official = localized_href(page, lang, config)
    name = app[NAME_FIELDS[lang]]
    channels = [(labels['apk'], apk['url'])] if apk else []
    related = '' if profile else reading.directory_links(slug, lang)
    if profile and not apk:
        related = (
            '<p class="store-note">' + {'zh-Hans': '仅商店安装 · 无官网直装包',
            'zh-Hant': '僅限商店安裝 · 無官網安裝包', 'en': 'Store only · No direct download'}[lang] + '</p>')
    channels.extend((store['name'], store['url']) for store in stores)
    downloads = []
    for index, (label, url) in enumerate(channels):
        primary = ' primary' if index == 0 else ''
        downloads.append(f'            <a class="app-download{primary}" href="{escape(url)}">{escape(label)}</a>')
    return '\n'.join([
        f'        <li class="app-card" data-analytics-app="{escape(config["package_id"])}">',
        f'          <a class="app-link" href="{escape(official)}">',
        f'            <img src="{escape(page)}icon.png" width="52" height="52" alt="" loading="lazy">',
        '            <div>',
        f'              <h3 data-slug="{slug}" data-alias="{reading.aliases(app, lang)}">{escape(name)}</h3>',
        f'              <p lang="{escape(lang)}">{escape(description)}</p>',
        '            </div>',
        '            <span class="app-arrow" aria-hidden="true">→</span>',
        '          </a>',
        *(['          ' + related] if related else []),
        f'          <div class="app-downloads" role="group" aria-label="{escape(labels["downloads"].format(name=name))}">',
        *downloads,
        '          </div>',
        '        </li>',
    ])

# Record the first verified public installation entry once, not the most
# recent version date. The release workflow retains this field on updates.
# Older entries without historical evidence keep their existing relative order.
LATEST_LIMIT = 6

def latest_public_apps(apps):
    dated = []
    for app in apps:
        value = app.get('first_public_install_verified_on')
        if value is None:
            continue
        if not isinstance(value, str) or not re.fullmatch(r'[0-9]{4}-[0-9]{2}-[0-9]{2}', value):
            raise ValueError(f'Invalid first public install date for {app["page"]}')
        parsed = date.fromisoformat(value)
        if not app.get('first_public_install_evidence'):
            raise ValueError(f'Missing first public install evidence for {app["page"]}')
        dated.append((parsed, app))
    # Python sort is stable; same-day entries retain catalog editorial order.
    dated.sort(key=lambda item: item[0], reverse=True)
    return [app for _, app in dated[:LATEST_LIMIT]]


def render_gallery(apps, lang):
    featured = json.loads(site_file('_app-home/gallery.json').read_text(encoding='utf-8'))
    index = ['zh-Hans', 'zh-Hant', 'en'].index(lang)
    title, prev, nxt, action = [
        ('应用画廊', '上一张', '下一张', '查看介绍'),
        ('應用畫廊', '上一張', '下一張', '查看介紹'),
        ('App gallery', 'Previous poster', 'Next poster', 'Explore app'),
    ][index]
    items = {a['page'].rstrip('/').split('/')[-1]: a for a in apps}
    # An introduction is public before the installable app joins the directory.
    if 'xiangqi' not in items:
        page = '/download/xiangqi/'
        config = manifest_for(page)
        items['xiangqi'] = {'page': page, 'config': config, NAME_FIELDS[lang]:
                            config['translations'].get(lang, config)['name']}
    slides, icons = [], []
    order = [key for key in featured if key in items]
    order[4:4] = [slug for slug, app in items.items() if app.get('presentation') == 'profile']
    order = [app['page'].rstrip('/').split('/')[-1] for app in latest_public_apps(apps)] + order
    for i, slug in enumerate(dict.fromkeys([*order, *items])):
        app = items[slug]
        name = escape(app[NAME_FIELDS[lang]])
        page = app['page']
        href = escape(localized_href(page, lang, app['config']))
        icon = page + 'icon.png'
        folder = page + 'screens/' + lang.lower() + '/'
        image = folder + 'cover.jpg'
        caption = ''
        kind = 'print'
        if app.get('presentation') == 'profile':
            _, shot = profile_excerpt(app, lang)
            kind = 'profile-art'
            image = shot['path']
            caption = (f'<div class="pitch"><h2>{name}</h2><p>{escape(shot["caption"])}</p>'
                       f'<strong>{action} →</strong></div>')
        elif slug in featured:
            asset = featured[slug][0]
            kind = 'framed ' + slug if asset == 'cover.jpg' else slug
            image = icon if asset == 'icon.png' else folder + asset
            heading, body = map(escape, featured[slug][index + 1])
            caption = (f'<div class="pitch"><b><img src="{icon}" alt="">{name}</b>'
                       f'<h2>{heading}</h2><p>{body}</p><strong>{action} →</strong></div>')
        if not site_file(image).is_file():
            raise ValueError('Missing gallery image: ' + image)
        load = 'loading="lazy"' if i else 'fetchpriority="high"'
        slides.append(f'<a id="poster-{slug}" class="poster {kind}" href="{href}" '
                      f'aria-label="{action} · {name}"><img class="art" src="{image}" {load} alt="">'
                      f'{caption}</a>')
        icons.append(f'<a href="#poster-{slug}" title="{name}"><img src="{icon}" alt="{name}"></a>')
    return f"""<section class="gallery" aria-label="{title}">
      <div class="posters">{''.join(slides)}</div>
      <div class="strip"><button type="button" aria-label="{prev}" hidden>←</button>
        <div class="picks">{''.join(icons)}</div>
        <output>01 / {len(slides)}</output>
        <button type="button" aria-label="{nxt}" hidden>→</button>
      </div>
    </section>"""


def entry_script():
    # Run before styles, gallery images and deferred analytics. Keep the deferred
    # check for existing pages and deployments that disallow inline scripts.
    source = site_file('download/app-home.js').read_text(encoding='utf-8')
    policy, marker, _ = source.partition('// End of shared entry policy.')
    if not marker or '</script' in policy.lower():
        raise ValueError('Invalid shared language policy')
    return """  <script id="home-language">
(() => {
""" + policy + """
  const paths = """ + json.dumps(DIRECTORY_URLS) + """;
  const page = new URL(location.href);
  let saved;
  try { saved = localStorage.getItem('amao-website-language-v1'); } catch {}
  const lang = preferredLanguage(page, saved, code => Object.keys(paths).includes(code));
  if (paths[lang] !== '/') {
    page.pathname = paths[lang];
    location.replace(page.href);
  }
})();
  </script>
"""


def render_directory(apps, lang):
    cover = '/download/learn/directory-' + lang.lower() + '.jpg'
    if not matches(cover, lang):
        raise ValueError('Wrong directory cover language: ' + cover)
    labels = DIRECTORY_TEXT[lang]
    latest = latest_public_apps(apps)
    latest_pages = {app['page'] for app in latest}
    groups = {'latest': latest, 'game': [], 'utility': []}
    for app in apps:
        if app['group'] not in ('game', 'utility'):
            raise ValueError(f'Unknown app group: {app["group"]}')
        if app['page'] not in latest_pages:
            groups[app['group']].append(app)

    sections = []
    navigation = []
    for group, members in groups.items():
        if not members:
            continue
        label = labels[group]
        navigation.append(f'          <a href="#{group}">{label} <span aria-hidden="true">↓</span></a>')
        sections.append('\n'.join([
            f'    <section class="app-group" id="{group}" aria-labelledby="{group}-title">',
            f'      <h2 id="{group}-title">{label}</h2>',
            '      <ul class="app-grid">',
            *(directory_card(app, lang, labels) for app in members),
            '      </ul>',
            '    </section>',
        ]))

    template = Template(site_file('_app-home/directory.html').read_text(encoding='utf-8'))
    indexed = localized_paths(DIRECTORY_URLS)
    alternates = [f'  <link rel="alternate" hreflang="{locale}" href="{SITE}{url}">'
                  for locale, url in indexed.items()]
    alternates.append(f'  <link rel="alternate" hreflang="x-default" href="{SITE}/">')
    categories = f'        <nav class="category-links" aria-label="{escape(labels["categories"])}">'
    navigation.append(f'          <a href="{reading.HUB[lang]}">{escape(reading.COPY[lang]["hub"])}</a>')
    listed = {app['page'].rstrip('/').split('/')[-1] for app in apps}
    featured = next((slug for slug in reading.SERIES if slug in listed), None)
    return template.substitute(
        entry_script=entry_script() if lang == 'zh-Hans' else '',
        brand_head=site_brand.HEAD, brand_mark=site_brand.MARK, find=reading.finder(lang),
        share_image=SITE + cover, pilots=reading.pilot_nav(lang),
        spotlight=reading.spotlight(featured, lang) if featured else '',
        lang=lang, heading=escape(labels['heading']), description=escape(labels['description']),
        canonical=SITE + indexed[lang], alternates='\n'.join(alternates),
        analytics_assets=ANALYTICS_ASSETS, analytics_settings=render_analytics_settings(lang),
        languages='        ' + render_language_nav(lang, DIRECTORY_URLS, labels['language'], 'directory-languages'),
        navigation='\n'.join([categories, *navigation, '        </nav>']) if navigation else '',
        gallery=render_gallery(apps, lang),
        sections='\n\n'.join(sections) if sections else f'    <p>{escape(labels["empty"])}</p>',
    )

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true', help='report pages that need regeneration')
    options = parser.parse_args()
    apps = json.loads(site_file('download/apps.json').read_text(encoding='utf-8'))
    paths = [app['page'] for app in apps]
    priority = json.loads(site_file('_app-home/launch-priority.json').read_text(encoding='utf-8'))
    allowed = {'first_public_install_verified_on', 'first_public_install_evidence'}
    if not isinstance(priority, dict) or set(priority) - set(paths):
        raise ValueError('Launch priority must target registered public directory entries')
    for row in priority.values():
        if not isinstance(row, dict) or set(row) != allowed:
            raise ValueError('Invalid launch priority record')
    if len(paths) != len(set(paths)):
        raise ValueError('Duplicate download page in catalogue')
    changes = []
    directory_apps = []
    for app in apps:
        page = app['page']
        if not re.fullmatch(r'/(?:[a-z0-9-]+/)+', page):
            raise ValueError(f'Invalid download page: {page}')
        if not site_file(page + 'icon.png').is_file():
            raise ValueError(f'Missing app icon: {page}')
        config = manifest_for(page)
        apk, stores = directory_channels(app, config)
        directory_apps.append({**app, **priority.get(page, {}), 'config': config, 'channels': (apk, stores)})
        path = site_file(page + 'index.html')
        before = path.read_text(encoding='utf-8')
        after = update_html(before, render_catalog(apps, app, config['lang']))
        if after != before:
            changes.append((path, after))
    for lang, url in DIRECTORY_URLS.items():
        homepage = ROOT / url.lstrip('/') / 'index.html'
        if homepage.resolve() != homepage:
            raise ValueError(f'The directory homepage must be a regular site file: {homepage}')
        existing = homepage.read_text(encoding='utf-8') if homepage.exists() else ''
        directory = render_directory(directory_apps, lang)
        if directory != existing:
            changes.append((homepage, directory))
    if options.check and changes:
        parser.exit(1, '\n'.join(f'Needs regeneration: {path.relative_to(ROOT)}' for path, _ in changes) + '\n')
    for path, content in changes:
        path.parent.mkdir(exist_ok=True)
        path.write_text(content, encoding='utf-8')
    action = 'to regenerate' if options.check else 'updated'
    print(f'{len(DIRECTORY_URLS)} directory locales and {len(apps)} download pages, {len(changes)} {action}')

if __name__ == '__main__':
    main()
