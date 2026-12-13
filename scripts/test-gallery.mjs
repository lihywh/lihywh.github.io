import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, existsSync} from 'node:fs';
const file = path => new URL('..' + path, import.meta.url);
const read = path => readFileSync(file(path), 'utf8');
const apps = JSON.parse(read('/download/apps.json'));
const pages = new Set([...apps.map(a => a.page), '/download/xiangqi/']);
for (const [lang, home] of [['zh-Hans','/'],['zh-Hant','/zh-hant/'],['en','/en/']]) {
  test('Gallery coverage and localized destinations ' + lang, () => {
    const html = read(home + 'index.html');
    const posters = [...html.matchAll(/<a id="poster-([^"]+)" class="poster [^"]+" href="([^"]+)"[^>]*><img class="art" src="([^"]+)"/g)];
    assert.deepEqual(posters.slice(0,4).map(m=>m[1]), ['rideledger','junqi','gomoku','xiangqi']);
    assert.equal(posters.length, pages.size);
    const seen = new Set();
    for (const [,slug,href,src] of posters) {
      const page = [...pages].find(path=>href.startsWith(path));
      assert.ok(page && !seen.has(page), href);
      seen.add(page);
      const config = JSON.parse(read(page + 'app-home.json'));
      assert.equal(href, page + (config.lang === lang ? '?lang=' + lang : lang.toLowerCase() + '/'));
      assert.ok(existsSync(file(href.split('?')[0] + 'index.html')));
      assert.ok(existsSync(file(src)));
      assert.ok(src === page + 'icon.png' || src.startsWith(page + 'screens/' + lang.toLowerCase() + '/'));
      assert.ok(html.includes('href="#poster-' + slug + '"'));
    }
  });
}
