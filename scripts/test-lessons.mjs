import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {test} from 'node:test';
import {fileURLToPath} from 'node:url';
import {Script} from 'node:vm';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = path => readFileSync(join(root, path), 'utf8');
const load = path => JSON.parse(read(path));
const apps = load('/download/apps.json');
const lessons = load('/_app-home/lessons.json');
const visuals = load('/_app-home/visuals.json');
const player = new Script(read('/download/lessons.js'));
const validateMedia = (path, lang) => {
  const item = visuals[path];
  assert.ok(item && [lang,'neutral'].includes(item.language), path + ' in ' + lang);
  const bytes = readFileSync(join(root,path));
  assert.equal(createHash('sha256').update(bytes).digest('hex'), item.sha256, path);
};

test('Every listed locale has a three-step exercise and only reviewed, same-language media', () => {
  const titles = new Set();
  for (const {page} of apps) {
    const manifest = load(page + 'app-home.json');
    const slug = page.split('/').at(-2);
    for (const [lang, config] of [[manifest.lang,manifest],...Object.entries(manifest.translations)]) {
      const path = page + (lang === manifest.lang ? '' : lang.toLowerCase() + '/');
      const html = read(path + 'index.html');
      const lesson = lessons[slug][lang];
      const content = html.match(/<section class="lesson".*?<\/section>/s)?.[0];
      assert.ok(content, path);
      assert.equal((content.match(/<li>/g)||[]).length, 3);
      assert.equal(html.match(/<html lang="([^"]+)"/)[1], lang);
      const title = html.match(/<title>([^<]+)<\/title>/)[1];
      assert.ok(!titles.has(title), path);
      titles.add(title);
      assert.ok(config.screenshots.length || config.screenshots_pending === true, path);
      const gallery = html.match(/<section class="screenshots".*?<\/section>/s)?.[0] || '';
      assert.equal((gallery.match(/<img /g)||[]).length, config.screenshots.length);
      for (const shot of config.screenshots) {
        validateMedia(shot.path, lang);
        assert.ok(gallery.includes('src="' + shot.path + '"'));
      }
      const image = new URL(html.match(/property="og:image" content="([^"]+)"/)[1]).pathname;
      if (image !== manifest.icon) validateMedia(image,lang);
      assert.equal(content.includes('data-youtube='), Boolean(lesson.youtube), path);
      if (lesson.youtube) assert.ok(content.includes('data-youtube="' + lesson.youtube.id + '"'));
    }
    if (manifest.galaxy) {
      const html = read(page+'galaxy/index.html');
      assert.doesNotMatch(html,/data-youtube=|<iframe|<video/);
      assert.match(html,/<title>[^<]+Galaxy Store/);
    }
  }
});

test('A video has a local source, a reviewed poster, an exact public watch link and no embedded network request', () => {
  const seen = new Set();
  for(const match of read('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)) {
    const address = new URL(match[1]).pathname;
    const html = read(address + 'index.html');
    if (!html.includes('data-youtube=')) continue;
    const lang = html.match(/<html lang="([^"]+)"/)[1];
    const id = html.match(/data-youtube="([a-zA-Z0-9_-]{11})"/)[1];
    const [,poster,movie] = html.match(/<video controls playsinline preload="none" poster="([^"]+)" src="([^"]+)"/);
    assert.ok(!seen.has(id));
    seen.add(id);
    assert.ok(html.includes('href="https://www.youtube.com/watch?v=' + id + '"'));
    assert.doesNotMatch(html,/<iframe|autoplay|src="https?:.*(?:youtu|ytimg)/i);
    validateMedia(poster,lang);
    validateMedia(movie,lang);
    assert.equal(visuals[movie].youtube, id);
    for (const [,caption,tag] of html.matchAll(/<track kind="captions" src="([^"]+)" srclang="([^"]+)"/g)) {
      assert.equal(tag,lang);
      validateMedia(caption,lang);
      assert.ok(read(caption).startsWith('WEBVTT'));
    }
  }
  assert.deepEqual([...seen].sort(), Object.values(visuals).filter(v=>v.youtube).map(v=>v.youtube).sort());
});

function simulate(lang='zh-Hant', protocol='https:', id='gpJkx1YtgtM') {
  let click;
  const frames = [];
  const button = {hidden:true, textContent:'Load', dataset:{youtube:id,local:'Back'},
    addEventListener(type, action){assert.equal(type,'click');click=action;}};
  const video = {hidden:false, pause(){this.paused=true;}, focus(){this.focused=true;}, after(frame){frames.push(frame);}};
  const box = {clientWidth:320,querySelector:sel=>sel==='video'?video:button};
  const document = {title:'Page',documentElement:{lang},querySelectorAll:()=>[box],
    createElement(type){assert.equal(type,'iframe');return {focus(){},remove(){frames.pop();}};}};
  player.runInNewContext({document, location:{protocol}});
  return {button,video,frames,box,click};
}

test('YouTube is opt-in and reversible, with the matching interface language and no autoplay',()=>{
  for (const [lang,hl] of [['en','en'],['zh-Hans','zh-CN'],['zh-Hant','zh-TW']]) {
    const {click,frames,button,video,box} = simulate(lang);
    assert.equal(frames.length,0);
    box.clientWidth=199;
    click();
    assert.equal(frames.length,0);
    box.clientWidth=320;
    click();
    assert.ok(video.paused && video.hidden);
    assert.equal(frames[0].src,'https://www.youtube-nocookie.com/embed/gpJkx1YtgtM?playsinline=1&hl='+hl);
    assert.equal(frames[0].referrerPolicy,'strict-origin-when-cross-origin');
    assert.equal(button.textContent,'Back');
    click();
    assert.ok(!video.hidden && video.focused);
    assert.equal(button.textContent,'Load');
    assert.equal(frames.length,0);
  }
});

test('Offline, unsupported language or malformed id leaves native playback enabled', ()=>{
  for(const {button,click,video} of [simulate('en','file:'),simulate('fr'),simulate('en','https:','other/url')]) {
    assert.ok(button.hidden);
    assert.equal(click,undefined);
    assert.ok(!video.hidden);
  }
});
