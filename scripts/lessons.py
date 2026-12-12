"""Render localized lessons. Media choices are based on a visual review of each file."""
from functools import lru_cache
from hashlib import sha256
from html import escape
import json
from pathlib import Path
import re
import struct

ROOT = Path(__file__).resolve().parents[1]
LESSONS = json.loads((ROOT / '_app-home/lessons.json').read_text(encoding='utf-8'))
VISUALS = json.loads((ROOT / '_app-home/visuals.json').read_text(encoding='utf-8'))
TEXT = {
    'en': ('Try it yourself', 'Load YouTube player', 'Watch on YouTube', 'Back to local video',
           'Only the YouTube options connect to YouTube.', 'Android download'),
    'zh-Hans': ('上手练习', '加载 YouTube 播放器', '在 YouTube 观看', '切回本站播放',
                '仅选择 YouTube 选项时连接到 YouTube。', 'Android 下载'),
    'zh-Hant': ('上手練習', '載入 YouTube 播放器', '前往 YouTube 觀看', '切回本站播放',
                '僅選擇 YouTube 選項時才會連線至 YouTube。', 'Android 下載'),
}


@lru_cache(maxsize=None)
def reviewed_language(url):
    path = ROOT / url.lstrip('/')
    review = VISUALS.get(url)
    if (not review or path.resolve() != path or not path.is_relative_to(ROOT)
            or sha256(path.read_bytes()).hexdigest() != review['sha256']):
        raise ValueError(f'Review new or changed media in _app-home/visuals.json: {url}')
    return review['language']


def matches(url, lang):
    return reviewed_language(url) in (lang, 'neutral')


def card_image(config, lesson):
    """Use a matching share card, local poster, neutral artwork or the actual app icon."""
    lang = config['lang']
    image = config['preview_image']
    if matches(image['path'], lang):
        return image
    if movie := lesson.get('youtube'):
        poster = movie['poster']
        if not matches(poster, lang):
            raise ValueError(f'Wrong poster language: {poster}')
        return dict(path=poster, alt=lesson['title'], width=movie['width'], height=movie['height'])
    if (hero := config.get('hero_image')) and matches(hero['path'], lang):
        return {**hero, 'alt': config['name']}
    icon = config['icon']
    with (ROOT / icon[1:]).open('rb') as stream:
        header = stream.read(24)
    if header[:8] != bytes.fromhex('89504e470d0a1a0a'):
        raise ValueError(f'Expected PNG icon: {icon}')
    width, height = struct.unpack('>II', header[16:24])
    return dict(path=icon, alt=config['name'], width=width, height=height)


def render_lesson(lesson, lang, channel=None):
    label, load, watch, direct, notice, _ = TEXT[lang]
    steps = lesson['steps']
    if len(steps) != 3 or any(not step.strip() for step in steps):
        raise ValueError(f'Expected three steps for {lesson["title"]}')
    title = escape(lesson['title'])
    lines = [f'<section class="lesson" id="demo" aria-labelledby="lesson-title">',
             f'  <p class="lesson-label">{label}</p>', f'  <h2 id="lesson-title">{title}</h2>']
    if not channel and (movie := lesson.get('youtube')):
        video_id, poster, seconds = movie['id'], movie['poster'], movie['seconds']
        if (not re.fullmatch(r'[A-Za-z0-9_-]{11}', video_id) or type(seconds) is not int or seconds < 1
                or not matches(poster, lang)):
            raise ValueError(f'Invalid local video entry for {lang} {title}')
        path = movie['file']
        if not matches(path, lang) or not path.endswith('.mp4') or VISUALS[path].get('youtube') != video_id:
            raise ValueError(f'Wrong movie for {lang}: {path}')
        track = ''
        if captions := movie.get('captions'):
            if not matches(captions, lang) or not captions.endswith('.vtt'):
                raise ValueError(f'Wrong captions for {lang}: {captions}')
            track = f'<track kind="captions" src="{escape(captions)}" srclang="{lang}">'
        lines.extend([
            f'  <p class="lesson-prompt">{escape(movie["prompt"])}</p>',
            '  <div class="lesson-player">',
            f'    <video controls playsinline preload="none" poster="{escape(poster)}" src="{escape(path)}" '
            f'width="800" height="450" aria-labelledby="lesson-title">{track}</video>',
            '    <div class="lesson-links">',
            f'      <button type="button" data-youtube="{video_id}" data-local="{direct}" '
            f'hidden aria-describedby="player-note">{load}</button>',
            f'      <a href="https://www.youtube.com/watch?v={video_id}" target="_blank" rel="noopener">{watch} ↗</a>',
            '    </div>',
            f'    <small id="player-note">{seconds//60}:{seconds%60:02d} · {notice}</small>',
            '  </div>',
        ])
    lines.append('  <ol>')
    lines.extend(f'    <li>{escape(step)}</li>' for step in steps)
    return '\n      '.join([*lines, '  </ol>', '</section>'])
