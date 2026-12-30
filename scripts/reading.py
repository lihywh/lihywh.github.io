"""One set of article and tutorial links for the home, app pages and reading index."""
from functools import lru_cache
from html import escape as e, unescape
import json
import re

from lessons import LESSONS, ROOT
from editorial import edition as product

LANGS = ('zh-Hans', 'zh-Hant', 'en')
HUB = {lang: '/guides/' + ('' if lang == 'en' else lang.lower() + '/') for lang in LANGS}
BACKUP = '/download/apkmanager/zh-hant/backup-apk/'
PILOTS = json.loads((ROOT / '_app-home/pilots.json').read_text(encoding='utf-8'))
BLURBS = json.loads((ROOT / '_app-home/blurbs.json').read_text(encoding='utf-8'))
# App slugs point to the very same editions and ordered examples as the article generator.
SERIES = {'rideledger': ROOT / '_app-home/ride-notes'}
COPY = {
    'zh-Hans': dict(hub='文章与教程', explore='探索{name}', count='{n} 篇文章', guide='操作教程',
                    intro='用两次骑行的数据做一次复盘，或挑一款应用，跟着教程动手试试。',
                    games='游戏教程', tools='工具教程', pilots='其他语言的教程', sample='模拟数据',
                    featured='推荐阅读', lessons='跳到操作教程'),
    'zh-Hant': dict(hub='文章與教學', explore='探索{name}', count='{n} 篇文章', guide='操作教學',
                    intro='用兩次騎乘的資料回顧表現，或選一款應用程式，跟著教學動手試試。',
                    games='遊戲教學', tools='工具教學', pilots='其他語言的教學', sample='模擬資料',
                    featured='推薦閱讀', lessons='跳到操作教學'),
    'en': dict(hub='Articles & guides', explore='Explore {name}', count='{n} articles', guide='Guide',
               intro='Compare two rides using sample data, or pick an app and try a hands-on guide.',
               games='Game guides', tools='Tool guides', pilots='Guides in other languages', sample='Sample data',
               featured='Featured', lessons='Jump to guides'),
}


def address(slug, lang):
    if slug == 'apkmanager' and lang == 'zh-Hant':
        return BACKUP
    return f'/guides/{slug}/' + ('' if lang == 'en' else lang.lower() + '/')


def story_url(app, key, lang):
    return address(f'{app}/{key}', lang)


@lru_cache(maxsize=None)
def edition(app, lang):
    source = SERIES[app]
    examples = json.loads((source / 'examples.json').read_text(encoding='utf-8'))
    data = json.loads((source / (lang + '.json')).read_text(encoding='utf-8'))
    if not examples or set(examples) != set(data['articles']):
        raise ValueError(f'Incomplete series: {app}/{lang}')
    return data['labels'], {key: data['articles'][key] for key in examples}, examples


@lru_cache(maxsize=None)
def topic(app, lang):
    url = address(app, lang)
    if lang != 'en' and url != BACKUP:
        return LESSONS[app][lang]['title']
    # These guides are authored independently of the short video lessons.
    page = (ROOT / url[1:] / 'index.html').read_text(encoding='utf-8')
    titles = re.findall(r'<h1\b[^>]*>([^<]+)</h1>', page)
    if len(titles) != 1:
        raise ValueError('Expected one tutorial heading: ' + url)
    return unescape(titles[0].strip())


PILOT_NAMES = {'ja': '日本語 日语 日文 日語 Japanese', 'vi': 'Tiếng Việt 越南语 越南語 越南文 Vietnamese'}


def pilot_nav(lang):
    names = {'ja': '日本語', 'vi': 'Tiếng Việt'}
    links = ' '.join(f'<a lang="{loc}" hreflang="{loc}" data-pilot="{app}" href="{address(app, loc)}">'
                     f'{e(item["name"])} · {names[loc]}</a>'
                     for app, items in PILOTS.items() for loc, item in items.items())
    return f'<nav class="read-pilots"><span>{COPY[lang]["pilots"]}</span>{links}</nav>'


def guide_link(app, lang):
    return (f'<a class="read-guide" href="{address(app, lang)}">'
            f'<small>{COPY[lang]["guide"]}</small>{e(topic(app, lang))}'
            '<span aria-hidden="true">→</span></a>')


def collection_link(app, lang):
    labels, articles, _ = edition(app, lang)
    return (f'<a class="read-more" href="{HUB[lang]}#{app}">'
            f'{e(labels["series"])} · {COPY[lang]["count"].format(n=len(articles))} →</a>')


def directory_links(app, lang):
    links = [guide_link(app, lang)]
    if app in SERIES:
        labels, articles, _ = edition(app, lang)
        key = next(iter(articles))
        links.insert(0, f'<a class="read-lead" href="{story_url(app, key, lang)}">'
                        f'<small>{e(labels["series"])}</small>{e(articles[key]["title"])} →</a>')
        links.insert(1, collection_link(app, lang))
    return '<div class="read-links">' + ''.join(links) + '</div>'


def spotlight(app, lang):
    labels, articles, _ = edition(app, lang)
    key = next(iter(articles))
    return (f'<aside class="read-spot"><a href="{story_url(app, key, lang)}">'
            f'<small>{COPY[lang]["featured"]} · {e(labels["name"])}</small>'
            f'<strong>{e(articles[key]["title"])}</strong></a>'
            f'{collection_link(app, lang)}</aside>')


def comparison(sample, lang):
    rows = ''.join(f'<span>{e(label)}<i aria-hidden="true"><i style="width:{width}%"></i></i>{e(value)}</span>'
                   for label, value, width in sample['bars'] if 0 < width <= 100)
    return f'<span class="read-graph"><small>{COPY[lang]["sample"]}</small>{rows}</span>'


def shelf(app, lang, *, on_app=False, names=()):
    copy = COPY[lang]
    labels, articles, examples = edition(app, lang)
    heading = copy['explore'].format(name=labels['name']) if on_app else labels['name']
    anchor = 'explore' if on_app else app
    count = copy['count'].format(n=len(articles))
    tags = f' data-names="{e(" ".join(names))}"' if names else ''
    title = (f'<div class="read-heading"><h2 id="{anchor}-title">{e(heading)}</h2>'
             f'<span>{e(labels["series"])} · {count}</span></div>')
    cards = []
    for index, (key, item) in enumerate(articles.items(), 1):
        graph = comparison(examples[key], lang) if (app, key) == ('rideledger', 'ai-review') else ''
        cards.append(f'<a class="read-story" href="{story_url(app, key, lang)}">'
                     f'<span class="read-text"><small>{index:02d}　{e(item["short"])}</small>'
                     f'<strong>{e(item["title"])}</strong></span>{graph}'
                     '<span class="read-arrow" aria-hidden="true">↗</span></a>')
    return (f'<section class="read-shelf" id="{anchor}" aria-labelledby="{anchor}-title"{tags}>{title}'
            f'<div class="read-stories">{"".join(cards)}</div></section>')


def aliases(app, lang):
    """Match the same app across languages, plus the current edition's use cases."""
    slug = app['page'].rstrip('/').split('/')[-1]
    names = [slug, app['hans'], app['hant'], app['en']]
    for locale, row in PILOTS.get(slug, {}).items():
        names.extend((row['name'], PILOT_NAMES[locale]))
    if app.get('presentation') == 'profile':
        return e(' '.join(dict.fromkeys(names)))
    return e(' '.join([*dict.fromkeys(names), product(slug, lang)['search']]))


def finder(lang, *, articles=False):
    apps, titles, clear, count, empty = {
        'zh-Hans': ('按名称或用途找应用', '搜索文章、教程或应用', '清除', '找到 # 项', '没有匹配项。试试应用名称或更短的关键词。'),
        'zh-Hant': ('依名稱或用途找應用程式', '搜尋文章、教學或應用程式', '清除', '找到 # 項', '找不到相符項目。試試應用程式名稱或更短的關鍵字。'),
        'en': ('Find an app by name or use', 'Find articles, guides or apps', 'Clear', 'Matches: #',
               'No matches. Try an app name or a shorter keyword.'),
    }[lang]
    label = titles if articles else apps
    return (f'<search class="finder" hidden data-count="{count}" data-empty="{empty}">'
            '<div class="finder-field">'
            '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" '
            'stroke-width="2" stroke-linecap="round" aria-hidden="true">'
            '<circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5"/></svg>'
            f'<input type="search" aria-label="{label}" placeholder="{label}" autocomplete="off" '
            'autocapitalize="off" spellcheck="false" enterkeyhint="search">'
            f'<button type="button" hidden>{clear}</button></div><output aria-live="polite"></output></search>')
