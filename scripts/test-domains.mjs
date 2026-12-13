import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync, readFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {test} from 'node:test';
import {fileURLToPath} from 'node:url';
import {Script} from 'node:vm';

const root = fileURLToPath(new URL('../', import.meta.url));
const old = 'https://lihywh.github.io', brand = 'https://amaoapps.com';
const python = (...args) => execFileSync('python3', ['-B', ...args], {cwd:root, encoding:'utf8'});
const read = (dir, file) => readFileSync(join(dir,file),'utf8');

function counter(dir, base, search='') {
  const js = new Script(read(dir,'download/site-analytics.js'));
  const posts = [], actions = {};
  const prefs = {
    querySelector:()=>({querySelector:()=>({focus(){}})}), toggleAttribute(){},
    querySelectorAll:()=>['allow','decline'].map(value=>({
      dataset:{analyticsChoice:value},setAttribute(){},addEventListener:(_,f)=>actions[value]=f,
    })),
  };
  const elements = {
    '[data-analytics-settings]':prefs,
    'main[data-analytics-app]':{dataset:{analyticsApp:'com.amao.gopad'},querySelectorAll:()=>[]},
  };
  const window = {addEventListener(){}};
  const document = {title:'Test',cookie:'',referrer:'',head:{append(){}},createElement:()=>({}),
    querySelector:s=>elements[s]??null,querySelectorAll:()=>[],addEventListener(){}};
  const session = new Map();
  js.runInNewContext({URL, URLSearchParams, window, document, location:new URL('/download/gopad/'+search,base),
    sessionStorage:{getItem:k=>session.get(k),setItem:(k,v)=>session.set(k,v),removeItem:k=>session.delete(k)},
    localStorage:{getItem:()=>null,setItem(){}},fetch:(_,req)=>{posts.push(req.body);return Promise.resolve();}});
  assert.equal(window.gtag,undefined);
  actions.allow?.();
  const tracker = (window.dataLayer??[]).find(x=>x[0]==='config')?.[1];
  return {posts,tracker};
}

test('link selection preserves each external policy and all app paths',()=>{
  for (const {page} of JSON.parse(read(root,'download/apps.json'))) {
    const path = page.slice(1)+'app-home.json';
    const policy = JSON.parse(read(root,path)).privacy_policy;
    for(const [id,origin] of [['legacy', old],['brand',brand]]) {
      const links = JSON.parse(python('scripts/render-app-home.py','--links','--target',id,path));
      assert.deepEqual(links,{official_url:origin+page, privacy_url:new URL(policy,origin).href});
    }
  }
});

test('candidate and live builds isolate hosts, counters and consented events', t=>{
  const dir = mkdtempSync(join(tmpdir(),'amao-pages-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const none = {posts:[],tracker:undefined};
  const qa = {posts:['test:com.amao.gopad'],tracker:'G-SSJB2NWSM2'};
  const prod = {posts:['site:com.amao.gopad'],tracker:'G-R1W5GKRBRT'};
  assert.deepEqual(counter(root,old),prod);
  assert.deepEqual(counter(root,old,'?ga_test=1'),qa);
  assert.deepEqual(counter(root,brand),none);
  for (const live of [false,true]) {
    const out = join(dir,live?'production':'candidate');
    const flags = live?['--live']:[];
    python('scripts/build-pages.py','--out',out,...flags);
    python('scripts/check-pages.py',out,...flags);
    for (const origin of [old,'https://amaoapps.pages.dev','https://amaoapps.com.invalid','http://amaoapps.com']) {
      assert.deepEqual(counter(out,origin,'?ga_test=1'),none);
      assert.deepEqual(counter(out,origin),none);
    }
    assert.deepEqual(counter(out,brand),live?prod:none);
    assert.deepEqual(counter(out,brand,'?ga_test=1'),qa);
    assert.deepEqual(counter(out,brand,'?ga_test=0'),none);
    assert.equal(read(out,'app-ads.txt'),read(root,'app-ads.txt'));
    assert.equal(read(out,'download/apps.json'),read(root,'download/apps.json'));
    assert.ok(read(out,'paperfold-studio/index.html').includes('href="'+old+'/paperfold-studio/app/"'));
  }
});

test('official defaults, historical pages, and sitemap share a single canonical origin', () => {
  const map = [...read(root,'sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => new URL(m[1]));
  assert.ok(map.length > 0);
  assert.ok(map.some(u=>u.pathname==='/'));
  assert.ok(read(root,'robots.txt').includes('Sitemap: '+brand+'/sitemap.xml'));
  const links = new Set(map.map(u=>u.href));
  assert.equal(new Set(map.map(u=>u.pathname)).size,map.length);
  for (const {origin,pathname,search,href} of map) {
    assert.equal(origin,brand);
    const page = read(root,pathname.slice(1)+'index.html');
    const language = page.match(/<html [^>]*lang="([^"]+)"/)[1];
    assert.equal(search, page.includes('data-detect-language') ? '?lang='+language : '', pathname);
    assert.ok(page.includes('rel="canonical" href="'+href+'"'),pathname);
    assert.doesNotMatch(page, /<meta[^>]+noindex/i,pathname);
    for (const [,locale,url] of page.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)"/g)) {
      const u=new URL(url);
      assert.equal(u.origin,brand);
      if (locale === 'x-default') {
        assert.equal(u.search,'');
        assert.ok(map.some(item=>item.pathname===u.pathname),url);
      } else {
        assert.ok(links.has(u.href),url);
        if (locale === language) assert.equal(url,href);
      }
    }
    for (const [,url] of page.matchAll(/<meta property="og:(?:url|image)" content="([^"]+)"/g)) {
      assert.equal(new URL(url).origin,brand);
    }
  }
  for (const {page} of JSON.parse(read(root,'download/apps.json'))) {
    const path = page.slice(1)+'app-home.json';
    const policy = JSON.parse(read(root,path)).privacy_policy;
    const links = JSON.parse(python('scripts/render-app-home.py','--links',path));
    assert.deepEqual(links,{official_url:brand+page,privacy_url:new URL(policy,brand).href});
    assert.ok(read(root,page.slice(1)+'index.html').includes('value="'+brand+page+'"'));
  }
  // The installed offline web app and its persisted progress remain on GitHub Pages.
  assert.ok(read(root,'paperfold-studio/index.html').includes('href="/paperfold-studio/app/"'));
  assert.ok(read(root,'paperfold-studio/app/index.html').includes('app.js'));
});

test('only the production Pages branch selects live defaults for both build and verification', () => {
  const probe = 'import sys;sys.path.insert(0,"scripts");import site_origins;print(site_origins.production_build())';
  for (const [pages,branch,expected] of [['1','main','True'],['1','preview','False'],['1','','False'],['','main','False']]) {
    const env={...process.env,CF_PAGES:pages,CF_PAGES_BRANCH:branch};
    assert.equal(execFileSync('python3',['-B','-c',probe],{cwd:root,env,encoding:'utf8'}).trim(),expected);
  }
  const [base,header] = [read(root,'download/site-analytics.js'),read(root,'scripts/build-pages.py')];
  assert.ok(base.includes("const siteOrigin = '"+old+"'"));
  assert.ok(header.includes('https://:project.pages.dev/*'));
});
