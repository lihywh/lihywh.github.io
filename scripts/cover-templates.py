"""Output standalone HTML for local 1200×630 product card captures. Serve assets from the site root."""
from html import escape
import json
from string import Template
from editorial import ROOT, STORIES, LANGS, edition, example


def templates():
    template = Template((ROOT / '_app-home/cover.html').read_text(encoding='utf-8'))
    for app in json.loads((ROOT / 'download/apps.json').read_text(encoding='utf-8')):
        if app.get('presentation') == 'profile':
            continue
        page = app['page']
        slug = page.split('/')[-2]
        manifest = json.loads((ROOT / page[1:] / 'app-home.json').read_text(encoding='utf-8'))
        for lang in LANGS:
            cfg = manifest if manifest['lang'] == lang else manifest['translations'][lang]
            story = edition(slug, lang, manifest)
            shot = example(cfg, story, 'hero', lang)
            if not story['cover'].startswith(page + 'screens/' + lang.lower() + '/'):
                raise ValueError('Unexpected product card destination')
            if shot:
                art = f'<img src="{escape(shot["path"])}" alt="">'
            else:
                lines = ''.join(f'<div>{escape(row)}</div>' for row in story['diagram'])
                art = f'<section><small>教學圖解</small>{lines}</section>'
            yield story['cover'], template.substitute(
                layout='wide' if shot and shot['width'] > shot['height'] else 'tall',
                lang=lang, name=escape(cfg['name']), accent=STORIES[slug]['accent'],
                icon=escape(manifest['icon']), headline=escape(story.get('heroTitle', story['title'])).replace('，','，<br>'), illustration=art)


if __name__ == '__main__':
    print(json.dumps(dict(templates()), ensure_ascii=False))
