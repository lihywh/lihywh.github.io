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
