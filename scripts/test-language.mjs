import {profileLocalePath} from './profile-locale-test.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {Script} from 'node:vm';

const read = path => readFileSync(new URL('..' + path, import.meta.url), 'utf8');
const script = new Script(read('/download/app-home.js'));
const origin = 'https://amaoapps.com';
const key = 'amao-website-language-v1';
const locales = ['zh-Hans', 'zh-Hant', 'en'];
const apps = JSON.parse(read('/download/apps.json'));

function button() {
  return {
    dataset: {}, setAttribute(name, value) { this[name] = value; },
    addEventListener(type, handle) { this[type] = handle; },
  };
}

// Exercise the shipped script against the actual generated language switches.
function visit(path, languages, storage = new Map(), language = languages?.[0]) {
  const location = new URL(path, origin);
  const html = read(location.pathname+'index.html');
  const [nav, detection] = html.match(/<nav class="(?:directory|app)-languages"[^>]*?( data-detect-language)?>(.*?)<\/nav>/);
  assert.ok(html.indexOf('/download/app-home.js') > 0);
  assert.ok(html.indexOf('/download/app-home.js') < html.indexOf('/download/site-analytics.js'));
  const [,lang, name] = nav.match(/<span lang="([^"]+)" aria-current="true">([^<]+)<\/span>/);
  const links = [...nav.matchAll(/<a lang="[^"]+" hreflang="([^"]+)" href="([^"]+)"/g)]
    .map(([,hreflang,path])=>({...button(),hreflang,href:origin+path}));
  const page = {lang, links, storage, redirects: []};
  const current = {lang, textContent:name, replaceWith(b) { page.current = b; }};
  const menu = {
    dataset: detection ? {detectLanguage:''} : {},
    querySelector: sel => sel === '[aria-current]' ? current : links.find(a=>sel.includes('"'+a.hreflang+'"')),
    querySelectorAll: sel => sel === 'a[hreflang]' ? links : [],
    append(b) { page.reset = b; },
  };
  const document = {
    createElement: button,
    querySelector: sel => sel === '[data-detect-language]' ? detection && menu
      : sel.includes('.directory-languages') ? menu : null,
  };
  const localStorage = storage && {
    getItem:k=>storage.get(k) ?? null, setItem:(k,v)=>storage.set(k,v), removeItem:k=>storage.delete(k),
  };
  location.replace = url => page.redirects.push(String(url));
  const history = {replaceState:(_state,_title,url)=>{page.replaced = String(url);}};
  script.runInNewContext({document, localStorage, location, history, navigator:{languages,language}, URL, URLSearchParams, Intl});
  page.redirecting = 'redirecting' in menu.dataset;
  page.choose = code => {
    const link = links.find(a=>a.hreflang === code);
    link.click({});
    return link.href.slice(origin.length);
  };
  return page;
}

test('browser order and script variants, then English, without persisting detection', () => {
  for (const [languages, path] of [
    [['zh-CN'],'/'], [['zh-SG'],'/'], [['zh-Hans-HK'],'/'], [['zh-HK'],'/zh-hant/'],
    [['zh-Hant-TW'],'/zh-hant/'], [['zh-MO'],'/zh-hant/'], [['yue-HK'],'/zh-hant/'],
    [['ja','zh-TW','en'],'/zh-hant/'], [['en-GB','zh'],'/en/'], [['ja','vi'],'/en/'],
    [['bad value','zh'],'/'], [[], '/en/'], [undefined, '/en/'],
  ]) {
    const p = visit('/', languages);
    assert.deepEqual(p.redirects, path==='/' ? [] : [origin+path], String(languages));
    assert.equal(p.redirecting, path!=='/');
    assert.equal(p.storage.size,0);
  }
  assert.deepEqual(visit('/', [], new Map(), 'zh-TW').redirects,[origin+'/zh-hant/']);
});

test('only a manual selection persists, including the current language, and reset is scoped', () => {
  const store = new Map([['amao-website-analytics-v1','declined']]);
  const a = visit('/en/', ['en'], store);
  assert.equal(a.reset.hidden, true);
  assert.equal(a.choose('zh-Hans'),'/?lang=zh-Hans');
  assert.equal(store.get(key),'zh-Hans');
  const b = visit('/', ['zh-HK'], store);
  assert.deepEqual(b.redirects, []);
  assert.equal(b.reset.hidden, false);
  assert.equal(b.choose('en'),'/en/');
  assert.deepEqual(visit('/', ['zh-HK'], store).redirects,[origin+'/en/']);
  const c = visit('/zh-hant/', ['en'], store);
  assert.equal(store.get(key),'en');
  c.current.click();
  assert.equal(store.get(key),'zh-Hant');
  assert.deepEqual(visit('/', ['en'], store).redirects,[origin+'/zh-hant/']);
  c.reset.click();
  assert.deepEqual([...store], [['amao-website-analytics-v1','declined']]);
  assert.deepEqual(c.redirects,[origin+'/en/']);
});

test('explicit pages and valid lang links are one-visit overrides, never a stored preference', () => {
  const store = new Map([[key,'zh-Hant']]);
  for (const path of ['/en/','/zh-hant/','/?lang=zh-Hans','/en/?lang=zh-Hans']) {
    assert.deepEqual(visit(path,['zh'],store).redirects, []);
  }
  assert.deepEqual(visit('/?lang=en',['zh'],store).redirects,[origin+'/en/?lang=en']);
  assert.deepEqual(visit('/?lang=unknown',['zh'],store).redirects,[origin+'/zh-hant/?lang=unknown']);
  assert.equal(store.get(key),'zh-Hant');
  const p = visit('/?lang=zh-Hans&ga_test=1#game',['zh'],store);
  p.reset.click();
  assert.equal(p.replaced,origin+'/?ga_test=1#game');
  assert.equal(p.reset.hidden,true);
});

test('returning to browser language removes a default-page pin in either direction', () => {
  const store = new Map([[key,'en']]);
  const p = visit('/en/?lang=en&ga_test=1#utility', ['zh-CN'], store);
  p.reset.click();
  assert.deepEqual(p.redirects,[origin+'/?ga_test=1#utility']);
  assert.deepEqual(visit('/?ga_test=1#utility',['zh-HK'],store).redirects,[origin+'/zh-hant/?ga_test=1#utility']);
  const app = visit('/download/gopad/zh-hant/', ['en'], new Map([[key,'zh-Hant']]));
  app.reset.click();
  assert.deepEqual(app.redirects,[origin+'/download/gopad/']);
});

test('redirect and language choices keep the query and anchor without reusing a stale lang', () => {
  const suffix = '?ga_test=1&utm_campaign=abc#game';
  assert.deepEqual(visit('/'+suffix,['en']).redirects,[origin+'/en/'+suffix]);
  const p = visit('/?lang=zh-Hans&'+suffix.slice(1),['en']);
  assert.equal(p.choose('zh-Hant'),'/zh-hant/'+suffix);
  const dest = new URL(visit('/en/'+suffix,['en']).choose('zh-Hans'), origin);
  assert.equal(dest.searchParams.get('lang'),'zh-Hans');
  assert.equal(dest.searchParams.get('ga_test'),'1');
  assert.equal(dest.searchParams.get('utm_campaign'),'abc');
  assert.equal(dest.hash,'#game');
});

test('unavailable storage and corrupt preferences still allow normal navigation', () => {
  assert.deepEqual(visit('/', ['zh-TW'],new Map([[key,'bogus']])).redirects,[origin+'/zh-hant/']);
  assert.deepEqual(visit('/', ['en'], null).redirects,[origin+'/en/']);
  const p = visit('/en/', ['en'],null);
  p.current.click();
  assert.equal(p.reset.hidden,true);
  assert.equal(p.choose('zh-Hans'),'/?lang=zh-Hans');
  assert.deepEqual(visit('/?lang=zh-Hans',['en'],null).redirects,[]);
});

test('every catalog app respects saved choices on its default page and keeps localized deep links', () => {
  for (const {page} of apps) {
    const config = JSON.parse(read(page+'app-home.json'));
    const {lang} = config;
    for (const locale of locales) {
      const store = new Map([[key,locale]]);
      const dest = locale === lang ? page : profileLocalePath(page, config, locale);
      const p = visit(page, ['en'], store);
      assert.deepEqual(p.redirects, dest === page ? [] : [origin+dest],page+locale);
      assert.deepEqual(visit(dest,['en'],store).redirects, []);
      const explicit = page+'?lang='+lang;
      assert.deepEqual(visit(explicit,['en'],store).redirects, []);
    }
  }
});
