import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const script = await readFile(new URL('../download/site-analytics.js', import.meta.url), 'utf8');

function loadPage({
  search = '?utm_source=x&utm_medium=organic_social&utm_campaign=gopad-jp-review',
  packageId = 'com.amao.gopad', preference, existingReferrer,
} = {}) {
  const clickHandlers = {};
  let tag, clock = 100;
  const choices = {};
  const fetches = [];
  const preferenceStore = new Map(preference ? [['amao-website-analytics-v1', preference]] : []);
  const sessionStore = new Map();
  const direct = { href: 'https://play.google.com/store/apps/details?id=' + packageId };
  if (existingReferrer) direct.href += '&referrer=' + encodeURIComponent(existingReferrer);
  const apk = { href: 'https://github.com/lihywh/lihywh.github.io/releases/download/v1/app.apk' };
  const app = { dataset: { analyticsApp: packageId }, querySelectorAll: () => [direct, apk] };
  for (const link of [direct, apk]) link.closest = () => app;
  const buttons = ['allow', 'decline'].map(value => ({
    dataset: { analyticsChoice: value }, setAttribute() {},
    addEventListener(_, handle) { choices[value] = handle; },
  }));
  const element = {
    querySelector: () => ({ querySelector: () => ({ focus() {} }) }),
    querySelectorAll: () => buttons, toggleAttribute() {},
  };
  const document = {
    querySelector(selector) {
      if (selector === 'main[data-analytics-app]') return app;
      if (selector === '[data-analytics-settings]') return element;
      return null;
    },
    title: 'Pilot app', referrer: '', cookie: '',
    createElement: () => ({}), head: { append(el) { tag = el; } },
    addEventListener(event, handler) { clickHandlers[event] = handler; },
  };
  const location = new URL('https://lihywh.github.io/download/example/' + search);
  const window = { addEventListener() {} };
  runInNewContext(script, {
    URL, URLSearchParams, setTimeout, Date: class extends Date { static now() { return clock; } }, window, document, location,
    fetch(url, options) { fetches.push({ url, ...options }); return Promise.resolve(); },
    localStorage: {
      getItem: key => preferenceStore.get(key), setItem: (key, value) => preferenceStore.set(key, value),
    },
    sessionStorage: {
      getItem: key => sessionStore.get(key), setItem: (key, value) => sessionStore.set(key, value),
      removeItem: key => sessionStore.delete(key),
    },
  });
  return {
    direct, apk, choices, fetches,
    tick: ms => { clock += ms; },
    settle: name => tag[name](),
    press: (link, extra) => clickHandlers.click({ type: 'click', isTrusted: true, button: 0, detail: 1,
      target: { closest: () => link }, ...extra }),
    commands: () => (window.dataLayer ?? []).map(args => Array.from(args)),
    click: link => clickHandlers.click({ type: 'click', target: { closest: () => link } }),
  };
}

function referrer(link) {
  return new URLSearchParams(new URL(link.href).searchParams.get('referrer') ?? '');
}

test('campaign stays out of consent-free counts and follows an accepted Play link', () => {
  const page = loadPage();
  assert.equal(page.fetches[0].body, 'site:com.amao.gopad');
  assert.equal(page.commands().length, 0);
  assert.equal(referrer(page.direct).size, 0);

  page.choices.allow();
  assert.equal(referrer(page.direct).get('utm_campaign'), 'gopad-jp-review');
  assert.equal(referrer(page.direct).get('utm_source'), 'x');
  assert.equal(referrer(page.apk).size, 0);
  page.click(page.direct);
  page.click(page.apk);
  assert.equal(page.commands().find(([kind]) => kind === 'config')[2].campaign_source, 'x');
  for (const name of ['page_view', 'google_play_click', 'apk_click']) {
    const event = page.commands().find(([kind, value]) => kind === 'event' && value === name);
    assert.equal(event[2].app_campaign, 'gopad-jp-review');
    assert.equal(event[2].app_campaign_source, 'x');
    assert.equal(new URL(event[2].page_location).search, '');
  }

  page.choices.decline();
  assert.equal(referrer(page.direct).size, 0);
  const count = page.commands().length;
  page.click(page.direct);
  assert.equal(page.commands().length, count);
});

test('QA isolates both events and the Play referrer', () => {
  const page = loadPage({
    packageId: 'aMao.apkManager', preference: 'allow',
    search: '?ga_test=1&utm_source=youtube&utm_medium=organic_social&utm_campaign=apkmanager-tw-backup',
  });
  assert.equal(page.fetches[0].body, 'test:aMao.apkManager');
  assert.equal(page.commands().find(([kind]) => kind === 'config')[1], 'G-SSJB2NWSM2');
  assert.equal(referrer(page.direct).get('analytics_traffic'), 'test');
  assert.equal(page.commands().find(([kind]) => kind === 'event')[2].analytics_traffic, 'test');
});

test('GoPad Japanese guide visits keep their website referral attribution', () => {
  const search = '?utm_source=website&utm_medium=referral&utm_campaign=gopad-jp-review';
  const page = loadPage({ search, preference: 'allow' });
  assert.equal(referrer(page.direct).get('utm_source'), 'website');
  assert.equal(referrer(page.direct).get('utm_medium'), 'referral');
  const invalid = loadPage({ search: search.replace('referral', 'organic_social'), preference: 'allow' });
  assert.equal(referrer(invalid.direct).size, 0);
});

test('the English Bluetooth showcase is attributed separately from the Taiwan pilot', () => {
  const search = '?utm_source=reddit&utm_medium=organic_social&utm_campaign=apkmanager-en-bluetooth';
  const page = loadPage({ search, packageId: 'aMao.apkManager' });
  assert.equal(referrer(page.direct).size, 0);
  page.choices.allow();
  page.click(page.direct);
  assert.equal(referrer(page.direct).get('utm_campaign'), 'apkmanager-en-bluetooth');
  const click = page.commands().find(([kind, event]) => kind === 'event' && event === 'google_play_click');
  assert.equal(click[2].app_campaign_source, 'reddit');
  const taiwan = loadPage({ search: search.replace('apkmanager-en-bluetooth', 'apkmanager-tw-backup'),
    packageId: 'aMao.apkManager', preference: 'allow' });
  assert.equal(referrer(taiwan.direct).size, 0);
});

test('other packages, arbitrary query values, and an existing Play referrer stay untouched', () => {
  const mismatch = loadPage({ packageId: 'com.amao.reversi', preference: 'allow' });
  assert.equal(referrer(mismatch.direct).size, 0);
  const unknown = loadPage({ search: '?utm_source=user@example.test&utm_medium=organic_social&utm_campaign=gopad-jp-review',
    preference: 'allow' });
  assert.equal(referrer(unknown.direct).size, 0);
  assert.equal(unknown.commands().find(([kind]) => kind === 'event')[2].app_campaign, undefined);
  const existing = loadPage({ preference: 'allow', existingReferrer: 'utm_source=original' });
  assert.equal(referrer(existing.direct).get('utm_source'), 'original');
});

test('keep the queue alive only for eligible activations during consented tag loading', async () => {
  for (const kind of ['apk', 'play', 'galaxy']) {
    const page = loadPage({ search: '' });
    const a = kind === 'apk' ? page.apk : page.direct;
    if (kind === 'galaxy') a.href = 'https://galaxystore.samsung.com/detail/com.amao.gopad';
    const href = a.href;
    Object.assign(a, {
      rel: 'nofollow', getAttribute: key => a[key] ?? null, hasAttribute: key => key in a,
      relList: { add: token => { a.rel += ' ' + token; } },
      setAttribute: (key, val) => { a[key] = val; }, removeAttribute: key => { delete a[key]; },
    });
    page.press(a);
    assert.equal(a.target, undefined);
    page.choices.allow();
    for (const extra of [{isTrusted:false},{ctrlKey:true},{shiftKey:true},{detail:0},{button:1},{defaultPrevented:true}]) {
      page.press(a, extra);
      assert.equal(a.target, undefined);
    }
    a.download = '';
    page.press(a);
    assert.equal(a.target, undefined);
    delete a.download;
    const count = page.commands().length;
    page.press(a, {pointerType:'touch'});
    assert.equal(page.commands().length, count + 1);
    assert.equal(a.target, '_blank');
    assert.equal(a.rel, 'nofollow noopener');
    assert.equal(a.href, href);
    await new Promise(resolve => setTimeout(resolve, 5));
    assert.equal(a.target, undefined);
    assert.equal(a.rel, 'nofollow');
    page.choices.decline();
    page.press(a);
    assert.equal(a.target, undefined);
    page.choices.allow();
    if (kind === 'galaxy') page.tick(5100);
    else page.settle(kind === 'apk' ? 'onerror' : 'onload');
    page.press(a);
    assert.equal(a.target, undefined);
  }
});
