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
const apps = load('/download/apps.json').filter(a=>a.presentation!=='profile');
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

const pilots = load('/_app-home/pilots.json');
const listed = new Set([...read('/sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>new URL(m[1]).pathname));
const guideAddress = (slug,lang) => slug === 'apkmanager' && lang === 'zh-Hant'
  ? '/download/apkmanager/zh-hant/backup-apk/' : '/guides/'+slug+'/'+(lang==='en'?'':lang.toLowerCase()+'/');

function localMovie(html, movie, lang) {
  const videos = [...html.matchAll(/<video controls playsinline preload="none" poster="([^"]+)" src="([^"]+)"[^>]*>(.*?)<\/video>/gs)];
  assert.equal(videos.length,1,movie.file);
  const [,poster,source,track] = videos[0];
  assert.equal(source, movie.file);
  assert.equal(poster, movie.poster);
  assert.ok(track.includes('src="'+movie.captions+'" srclang="'+lang+'"'),source);
  for (const file of [poster,source,movie.captions]) validateMedia(file,lang);
  assert.match(read(movie.captions),/^WEBVTT\s+\d.*-->/);
  if (!movie.id) {
    assert.equal(visuals[source].youtube,undefined);
    assert.doesNotMatch(html,/data-youtube=|youtube\.com|youtube-nocookie|<iframe|autoplay/i);
    assert.equal((read(movie.captions).match(/ --> /g)||[]).length,3);
  }
}

test('Each general download page has a playable same-language lesson and an independent guide',()=>{
  const videos=new Set();
  for (const {page} of apps) {
    const slug=page.split('/').at(-2), manifest=load(page+'app-home.json');
    for(const [lang,lesson] of Object.entries(lessons[slug])) {
      const url=page+(manifest.lang===lang?'':lang.toLowerCase()+'/');
      const html=read(url+'index.html');
      assert.equal(new URL(html.match(/property="og:url" content="([^"]+)"/)[1]).pathname,url);
      const movie=lesson.youtube || lesson.illustration;
      assert.ok(!videos.has(movie.file)); videos.add(movie.file);
      const short = html.match(/<details class="app-demo" id="short-demo">.*?<\/details>/s)?.[0];
      const edition = lang === manifest.lang ? manifest : manifest.translations[lang];
      const clip = edition.video;
      assert.equal(Boolean(short), Boolean(clip?.disclosure), url);
      if (short) {
        assert.ok(short.includes(`poster="${clip.poster}" src="${clip.path}"`), url);
        assert.ok(short.includes(`href="${clip.path}"`), url);
        assert.match(short, /<video controls playsinline preload="none"/);
        assert.doesNotMatch(short, /autoplay/);
        validateMedia(clip.poster, lang);
        validateMedia(clip.path, lang);
      }
      localMovie(short ? html.replace(short, '') : html,movie,lang);
      const path=guideAddress(slug,lang);
      assert.ok(html.includes('href="'+path+'"'),path);
      assert.ok(listed.has(path),path);
      const article=read(path+'index.html');
      assert.ok(article.includes('<html lang="'+lang+'"'),path);
      if(lang!=='en') {
        localMovie(article,movie,lang);
        assert.match(article,/<summary>.+<\/summary>/);
        if(slug!=='apkmanager'||lang!=='zh-Hant') {
          const target = url+(lang===manifest.lang?'?lang='+lang:'');
          assert.ok(article.includes('href="'+target+'"'),target);
        }
      }
    }
    for(const [lang,clip] of Object.entries(pilots[slug]||{})) {
      const path=guideAddress(slug,lang);
      assert.ok(read(page+'index.html').includes('href="'+path+'"'));
      assert.ok(listed.has(path));
      const article=read(path+'index.html');
      assert.ok(article.includes('<html lang="'+lang+'"'));
      assert.match(article,/src="\/download\/site-analytics\.js(?:\?v=\d+)?"/);
      assert.doesNotMatch(article,/<script[^>]+src="https?:|<main[^>]*data-analytics-app|googletag/);
      assert.ok(article.includes('href="/privacy/#'+lang+'"'));
      assert.ok(article.includes('data-analytics-choice="decline"'));
      localMovie(article,clip.illustration,lang);
      for(const shot of clip.screenshots||[]) validateMedia(shot.path,lang);
    }
  }
  assert.equal(videos.size,apps.length*3);
});

test('Guides have reciprocal locale links and catalog covers match the requested language',()=>{
  for (const [lang,path] of Object.entries({'zh-Hans':'/','zh-Hant':'/zh-hant/',en:'/en/'})) {
    const html=read(path+'index.html');
    const hub=lang==='en'?'/guides/':'/guides/'+lang.toLowerCase()+'/';
    assert.ok(html.includes('href="'+hub+'"'));
    const body=read(hub+'index.html');
    for (const {page} of apps) assert.ok(body.includes('href="'+guideAddress(page.split('/').at(-2),lang)+'"'));
    validateMedia(new URL(html.match(/property="og:image" content="([^"]+)"/)[1]).pathname,lang);
  }
  const titles=new Set();
  for(const path of listed){
    const html=read(path+'index.html');
    const title=html.match(/<title>([^<]+)<\/title>/)[1];
    assert.ok(!titles.has(title),title);
    titles.add(title);
    const lang=html.match(/<html lang="([^"]+)"/)[1];
    for(const [,locale,ref] of html.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)"/g)){
      if(locale==='x-default') continue;
      const dest=new URL(ref);
      assert.ok(listed.has(dest.pathname),ref);
      const other=read(dest.pathname+'index.html');
      assert.ok(other.includes('<html lang="'+locale+'"'),ref);
      const source=html.match(/<link rel="canonical" href="([^"]+)"/)[1];
      assert.ok(other.includes('hreflang="'+lang+'" href="'+source+'"'),path+' from '+ref);
    }
  }
});

test('All indexed illustrations, screenshots, video posters and cards have matching review records',()=>{
  for(const path of listed) {
    const html=read(path+'index.html');
    const lang=html.match(/<html lang="([^"]+)"/)[1];
    for(const [,ref] of html.matchAll(/(?:<img [^>]*?src="|poster="|property="og:image" content=")([^"]+)"/g)){
      const file=new URL(ref,'https://lihywh.github.io'+path).pathname;
      if(!file.endsWith('/icon.png')) validateMedia(file,lang);
    }
  }
});
