import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Script} from 'node:vm';

const html = path => readFileSync(new URL('../' + path + 'index.html', import.meta.url), 'utf8');
const home = html('');
const [tag, source] = home.match(/<script id="home-language">([\s\S]*?)<\/script>/);
const policy = new Script(source);

test('home detection runs before external assets only on the neutral entry', () => {
  assert.ok(home.indexOf(tag) < home.indexOf('<link'));
  for (const path of ['en/', 'zh-hant/']) assert.ok(!html(path).includes('id="home-language"'));
});

test('the entry needs no external scripts and never writes a preference', () => {
  for (const [languages, saved, query, path] of [
    [['en'], 'zh-Hans', '', '/'],
    [['zh-CN'], 'en', '', '/en/'],
    [['en'], 'zh-Hant', '', '/zh-hant/'],
    [['en'], 'zh-Hant', '&lang=zh-Hans', '/'],
    [['zh'], 'zh-Hans', '&lang=en', '/en/'],
    [['fr', 'zh-HK'], 'unknown', '&lang=constructor', '/zh-hant/'],
    [['fr', 'ja'], null, '', '/en/'],
    [['bad tag', 'zh-SG'], null, '', '/'],
    [[], null, '', '/en/'],
  ]) {
    const suffix = '?ga_test=1' + query + '#game';
    const origin = 'https://amaoapps.com';
    const redirects = [];
    const location = {href:origin + '/' + suffix, replace:url=>redirects.push(url)};
    const localStorage = {getItem(key) {
      assert.equal(key, 'amao-website-language-v1');
      if (saved === null) throw Error('Storage blocked');
      return saved;
    }};
    policy.runInNewContext({location, navigator:{languages}, URL, Intl, localStorage});
    assert.deepEqual(redirects, path === '/' ? [] : [origin + path + suffix]);
  }
});
