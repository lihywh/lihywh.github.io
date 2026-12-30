import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';

const read = path => readFileSync(new URL('..' + path, import.meta.url), 'utf8');
const load = path => JSON.parse(read(path));
const html = path => read(path + 'index.html');
const apps = load('/download/apps.json').filter(a=>a.presentation!=='profile');
const blurbs = load('/_app-home/blurbs.json');
const locations = {'zh-Hans':'/', 'zh-Hant':'/zh-hant/', en:'/en/'};
const heading = page => page.match(/<h1\b[^>]*>([^<]+)<\/h1>/)[1];
const anchors = (page, style) => [...page.matchAll(/<a class="([^"]+)" href="([^"]+)">([\s\S]*?)<\/a>/g)]
  .filter(([,cls]) => cls.split(' ').includes(style)).map(([,cls,url,body]) => ({url,body}));
const slug = app => app.page.split('/').at(-2);

for (const [lang, directory] of Object.entries(locations)) {
  const suffix = lang === 'en' ? '' : lang.toLowerCase() + '/';
  const hub = '/guides/' + suffix;
  const home = html(directory), library = html(hub);
  const product = html('/download/rideledger/' + (lang === 'zh-Hans' ? '' : lang.toLowerCase() + '/'));
  const articles = load('/_app-home/ride-notes/' + lang + '.json').articles;
  const series = Object.keys(load('/_app-home/ride-notes/examples.json'));

  test(lang + ' has one library entry, direct pilot links and a named guide for every guided app', () => {
    const main = home.match(/<nav class="category-links".*?<\/nav>/s)[0];
    assert.equal(main.split('href="'+hub+'"').length, 2);
    assert.ok(main.includes('>'+heading(library)+'</a>'));
    for (const place of [home,library]) {
      for (const route of ['/guides/gopad/ja/', '/guides/gomoku/vi/']) {
        assert.equal(place.split('href="'+route+'"').length, 2);
      }
    }
    assert.equal(anchors(home,'read-guide').length, apps.length);
    assert.equal(anchors(library,'card').length, apps.length);
    for (const app of apps) {
      const key = slug(app);
      const guide = key === 'apkmanager' && lang === 'zh-Hant'
        ? '/download/apkmanager/zh-hant/backup-apk/' : '/guides/' + key + '/' + suffix;
      const config = load(app.page+'app-home.json');
      const localized = config.lang === lang ? config : config.translations[lang];
      const page = html(app.page + (config.lang === lang ? '' : lang.toLowerCase() + '/'));
      assert.ok(page.includes('href="'+hub+'"'), key);
      assert.notEqual(blurbs[key][lang],localized.description);
      const card = home.split('data-analytics-app="'+config.package_id+'"')[1].split('</li>')[0];
      assert.ok(card.includes(blurbs[key][lang]), key);
      const title = heading(html(guide));
      for (const [parent,style] of [[card,'read-guide'],[page,'read-guide'],[library,'card']]) {
        const found = anchors(parent,style).filter(link=>link.url===guide);
        assert.equal(found.length, 1, guide);
        assert.ok(found[0].body.includes(title), title);
      }
    }
  });

  test(lang + ' exposes every article before the video and keeps trainer setup separate', () => {
    const jump = hub+'#rideledger';
    const urls = series.map(key => '/guides/rideledger/' + key + '/' + suffix);
    const card = home.split('data-analytics-app="cycling.rideledger.app"')[1].split('</li>')[0];
    for (const parent of [card,home.match(/<aside class="read-spot".*?<\/aside>/s)[0]]) {
      assert.ok(parent.includes('href="'+urls[0]+'"'));
      assert.ok(parent.includes('href="'+jump+'"'));
    }
    assert.ok(product.includes('href="#explore"'));
    assert.ok(product.includes('id="explore"'));
    assert.ok(product.indexOf('id="explore"') < product.indexOf('id="demo"'));
    assert.ok(library.includes('id="rideledger"'));
    for (const parent of [product,library]) {
      const cards = anchors(parent,'read-story');
      assert.deepEqual(cards.map(c=>c.url), urls);
      cards.forEach((c,i) => assert.ok(c.body.includes(articles[series[i]].title)));
      for (const [,clock] of load('/_app-home/ride-notes/examples.json')[series[0]].bars) {
        assert.ok(cards[0].body.includes(clock));
      }
    }
    const setup = '/guides/rideledger/'+suffix;
    assert.ok(html(setup).includes('href="'+jump+'"'));
    assert.ok(html(setup).includes('/screens/'+lang.toLowerCase()+'/indoor.png'));
    for (const link of urls) {
      const body = html(link);
      assert.ok(body.includes('href="'+jump+'"'));
      assert.ok(body.includes('href="'+setup+'"'));
    }
  });
}
