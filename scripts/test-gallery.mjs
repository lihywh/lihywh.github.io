import {profileLocalePath} from './profile-locale-test.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, existsSync} from 'node:fs';
const file = path => new URL('..' + path, import.meta.url);
const read = path => readFileSync(file(path), 'utf8');
const launchPriority=JSON.parse(read('/_app-home/launch-priority.json'));
const directory=JSON.parse(read('/download/apps.json'));
assert.ok(Object.keys(launchPriority).every(page=>directory.some(a=>a.page===page)));
const apps=directory.map(a=>({...a,...launchPriority[a.page]}));
const pages = new Set([...apps.map(a => a.page), '/download/xiangqi/']);
for (const [lang, home] of [['zh-Hans','/'],['zh-Hant','/zh-hant/'],['en','/en/']]) {
  test('Gallery coverage and localized destinations ' + lang, () => {
    const html = read(home + 'index.html');
    const posters = [...html.matchAll(/<a id="poster-([^"]+)" class="poster [^"]+" href="([^"]+)"[^>]*><img class="art" src="([^"]+)"/g)];
    const latest = apps.filter(a=>a.first_public_install_verified_on)
      .sort((a,b)=>b.first_public_install_verified_on.localeCompare(a.first_public_install_verified_on)).slice(0,6);
    const latestSlugs = latest.map(a=>a.page.split('/').at(-2));
    assert.deepEqual(posters.slice(0,latest.length).map(m=>m[1]), latestSlugs);
    const oldFeatured=['rideledger','junqi','gomoku','xiangqi'].filter(s=>!latestSlugs.includes(s));
    assert.deepEqual(posters.slice(latest.length,latest.length+oldFeatured.length).map(m=>m[1]), oldFeatured);
    const cards=[...html.matchAll(/class="app-card" data-analytics-app="([^"]+)"/g)].map(m=>m[1]);
    const packages=apps.map(a=>JSON.parse(read(a.page+'app-home.json')).package_id);
    assert.equal(cards.length, apps.length);
    assert.deepEqual([...cards].sort(), [...packages].sort());
    if(latest.length) {
      const section=html.split('id="latest"')[1].split('</section>')[0];
      const newest=[...section.matchAll(/class="app-card" data-analytics-app="([^"]+)"/g)].map(m=>m[1]);
      assert.deepEqual(newest, latest.map(a=>JSON.parse(read(a.page+'app-home.json')).package_id));
      assert.deepEqual(cards.slice(0,latest.length),newest);
      assert.ok(html.includes('href="#latest"'));
      assert.ok(html.indexOf('id="latest"') < html.indexOf('id="game"'));
      assert.ok(html.indexOf('id="latest"') < html.indexOf('id="utility"'));
    }
    assert.equal(posters.length, pages.size);
    const seen = new Set();
    for (const [,slug,href,src] of posters) {
      const page = [...pages].find(path=>href.startsWith(path));
      assert.ok(page && !seen.has(page), href);
      seen.add(page);
      const config = JSON.parse(read(page + 'app-home.json'));
      assert.equal(href, (config.lang === lang ? page + '?lang=' + lang : profileLocalePath(page, config, lang)));
      assert.ok(existsSync(file(href.split('?')[0] + 'index.html')));
      assert.ok(existsSync(file(src)));
      assert.ok(src === page + 'icon.png' || src.startsWith(page + 'screens/' + lang.toLowerCase() + '/'));
      assert.ok(html.includes('href="#poster-' + slug + '"'));
    }
  });
}
