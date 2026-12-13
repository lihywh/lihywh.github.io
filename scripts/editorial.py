"""Reviewed product stories shared by downloads and the independent exercises."""
from html import escape as esc
import json
import re

from lessons import ROOT, VISUALS, matches

STORIES = json.loads((ROOT / '_app-home/stories.json').read_text(encoding='utf-8'))
LANGS = ('zh-Hans', 'zh-Hant', 'en')


def edition(slug, lang, manifest=None):
    book = STORIES[slug]
    if manifest and manifest.get('apk') and book['version'] != manifest['apk']['version']:
        raise ValueError(f'Review {slug} content for APK {manifest["apk"]["version"]}')
    return book['editions'][lang]


def example(config, story, role, lang):
    path = story.get(role)
    if not path:
        if (lang != 'zh-Hant' or not config.get('screenshots_pending') or
                config['screenshots'] or not story.get('diagram') or not story.get('interface')):
            raise ValueError(f'Missing {role}: {config["name"]} {lang}')
        return None
    shot = next((s for s in config['screenshots'] if s['path'] == path), None)
    if not shot or not matches(path, lang) or VISUALS[path]['language'] != lang:
        raise ValueError(f'Wrong {role} screenshot: {path} for {lang}')
    return shot


def diagram(story):
    parts = ''.join(f'<span>{esc(line)}</span>' for line in story['diagram'])
    return (f'<div class="worked-example"><strong>教學圖解</strong>{parts}'
            f'<small>目前官網版在繁中環境顯示{esc(story["interface"])}介面。圖解用繁體中文說明操作。</small></div>')


def lead(config, lang, story):
    shot = example(config, story, 'hero', lang)
    if not shot:
        return diagram(story)
    text = ('点图放大', '點圖放大', 'Enlarge')[LANGS.index(lang)]
    wide = ' wide' if shot['width'] > shot['height'] else ''
    path = esc(shot['path'])
    return (f'<a class="story-shot{wide}" href="{path}">'
            f'<img src="{path}" width="{shot["width"]}" height="{shot["height"]}" '
            f'alt="{esc(shot["caption"])}" fetchpriority="high"><small>{text} ↗</small></a>')


def comparison(lang):
    a, b, total, sample = [('第 1 天', '第 2 天', '合计', '练习数据 · 美元'),
                           ('第 1 天', '第 2 天', '合計', '練習資料 · 美元'),
                           ('Day 1', 'Day 2', 'Total', 'Practice figures · USD')][LANGS.index(lang)]
    return (f'<table class="day-totals"><caption>{sample}</caption>'
            f'<thead><tr><th>App</th><th>{a}</th><th>{b}</th><th>Δ</th></tr></thead>'
            '<tbody><tr><th>A</th><td>8</td><td>12</td><td>+4</td></tr>'
            '<tr><th>B</th><td>10</td><td>6</td><td>−4</td></tr></tbody>'
            f'<tfoot><tr><th>{total}</th><td>18</td><td>18</td><td>0</td></tr></tfoot></table>')


def walkthrough(slug, lang, story, config):
    accent = STORIES[slug]['accent']
    if not re.fullmatch(r'#[a-f0-9]{6}', accent):
        raise ValueError('Bad accent')
    items = []
    ride = slug == 'rideledger'
    for n, (title, text) in enumerate(story['panels']):
        # The three starting points each lead to the relevant control or inspection screen.
        visual = ''
        if ride:
            suffix = ('-simulation.png', '-analysis.png', '/indoor.png')[n]
            shot = next(s for s in config['screenshots'] if s['path'].endswith(suffix))
            path = esc(shot['path'])
            visual = (f'<a href="{path}"><img loading="lazy" width="{shot["width"]}" height="{shot["height"]}" '
                      f'src="{path}" alt="{esc(shot["caption"])}"></a>')
        items.append(f'<div>{visual}<h3>{esc(title)}</h3><p>{esc(text)}</p></div>')
    chart = comparison(lang) if slug == 'amaodash' else ''
    return (f'<section class="walkthrough" id="try" style="--topic:{accent}" aria-labelledby="try-title">'
            f'<h2 id="try-title">{esc(story["question"])}</h2>{chart}'
            f'<div class="examples">{"".join(items)}</div><p class="context-note">{esc(story["note"])}</p></section>')
