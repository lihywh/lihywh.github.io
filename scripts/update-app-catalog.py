#!/usr/bin/env python3
"""Regenerate the public app directory and More apps on registered download pages."""

import argparse
from html import escape
import json
from pathlib import Path
import re
from string import Template

ROOT = Path(__file__).resolve().parents[1]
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

def local_label(app):
    english, simplified, traditional = (escape(app[key], quote=True) for key in ('en', 'hans', 'hant'))
    return f'data-catalog-hans="{simplified}" data-catalog-hant="{traditional}">{english}'

def render_catalog(apps, current, channel=None):
    others = [app for app in apps if app['page'] != current['page'] and (not channel or app.get(channel) is True)]
    others.sort(key=lambda app: app['group'] != current['group'])
    title = local_label({'en': 'More apps', 'hans': '更多应用', 'hant': '更多應用程式'})
    lines = [START, '<section class="app-catalog" aria-labelledby="app-catalog-title">',
             f'  <h2 id="app-catalog-title" {title}</h2>', '  <ul>']
    for app in others:
        page = escape(app['page'], quote=True)
        link = page + f'{channel}/' if channel else page
        lines.extend([
            f'    <li><a href="{link}">',
            f'      <img src="{page}icon.png" width="28" height="28" alt="" loading="lazy">',
            f'      <span {local_label(app)}</span>',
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

def directory_card(app):
    page = app['page']
    config = json.loads(site_file(page + 'app-home.json').read_text(encoding='utf-8'))
    has_install = config.get('apk') or any(store.get('status', 'public') == 'public' for store in config.get('stores', []))
    if config.get('preview') or not has_install:
        raise ValueError(f'Catalogue entry has no public install action: {page}')
    localized = config.get('translations', {}).get('zh-Hans', {})
    description = localized.get('description') or config['description']
    lang = 'zh-Hans' if localized.get('description') else config['lang']
    return '\n'.join([
        '        <li>',
        f'          <a class="app-link" href="{escape(page)}">',
        f'            <img src="{escape(page)}icon.png" width="52" height="52" alt="" loading="lazy">',
        '            <div>',
        f'              <h3>{escape(app["hans"])}</h3>',
        f'              <p lang="{escape(lang)}">{escape(description)}</p>',
        '            </div>',
        '            <span class="app-arrow" aria-hidden="true">→</span>',
        '          </a>',
        '        </li>',
    ])

def render_directory(apps):
    labels = {'game': '游戏', 'utility': '工具'}
    groups = {key: [] for key in labels}
    for app in apps:
        if app['group'] not in groups:
            raise ValueError(f'Unknown app group: {app["group"]}')
        groups[app['group']].append(app)

    sections = []
    navigation = []
    shelf = []
    for group, label in labels.items():
        members = groups[group]
        if not members:
            continue
        navigation.append(f'          <a href="#{group}">{label} <span aria-hidden="true">↓</span></a>')
        shelf.extend(f'        <img src="{escape(app["page"])}icon.png" width="80" height="80" alt="">'
                     for app in members[:3])
        sections.append('\n'.join([
            f'    <section class="app-group" id="{group}" aria-labelledby="{group}-title">',
            f'      <h2 id="{group}-title">{label}</h2>',
            '      <ul class="app-grid">',
            *(directory_card(app) for app in members),
            '      </ul>',
            '    </section>',
        ]))

    template = Template(site_file('_app-home/directory.html').read_text(encoding='utf-8'))
    return template.substitute(
        navigation='\n'.join(['        <nav class="category-links" aria-label="应用分类">', *navigation, '        </nav>']) if navigation else '',
        shelf='\n'.join(['      <div class="icon-shelf" aria-hidden="true">', *shelf, '      </div>']) if shelf else '',
        sections='\n\n'.join(sections) if sections else '    <p>暂无可公开安装的应用。</p>',
    )

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true', help='report pages that need regeneration')
    options = parser.parse_args()
    apps = json.loads(site_file('download/apps.json').read_text(encoding='utf-8'))
    paths = [app['page'] for app in apps]
    if len(paths) != len(set(paths)):
        raise ValueError('Duplicate download page in catalogue')
    changes = []
    for app in apps:
        page = app['page']
        if not re.fullmatch(r'/(?:[a-z0-9-]+/)+', page):
            raise ValueError(f'Invalid download page: {page}')
        if not site_file(page + 'icon.png').is_file():
            raise ValueError(f'Missing app icon: {page}')
        path = site_file(page + 'index.html')
        before = path.read_text(encoding='utf-8')
        after = update_html(before, render_catalog(apps, app))
        if after != before:
            changes.append((path, after))
    homepage = site_file('index.html')
    if homepage != ROOT / 'index.html':
        raise ValueError('The directory homepage must be a regular site file')
    existing = homepage.read_text(encoding='utf-8') if homepage.exists() else ''
    directory = render_directory(apps)
    if directory != existing:
        changes.append((homepage, directory))
    if options.check and changes:
        parser.exit(1, '\n'.join(f'Needs regeneration: {path.relative_to(ROOT)}' for path, _ in changes) + '\n')
    for path, content in changes:
        path.write_text(content, encoding='utf-8')
    action = 'to regenerate' if options.check else 'updated'
    print(f'Homepage and {len(apps)} download pages, {len(changes)} {action}')

if __name__ == '__main__':
    main()
