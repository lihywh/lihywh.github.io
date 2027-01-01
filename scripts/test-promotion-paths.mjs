import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Script } from 'node:vm';
const read=p=>readFileSync(new URL('..'+p,import.meta.url),'utf8');
const source=new Script(read('/download/site-analytics.js'));
const root='https://lihywh.github.io';
const guide='/guides/?utm_source=youtube&utm_medium=organic_social&utm_campaign=android_guides';
const reddit='/download/apkmanager/?lang=en&utm_source=reddit&utm_medium=organic_social&utm_campaign=apkmanager-en-bluetooth';
function visit(address,choice='allow'){
  const location=new URL(address,root);
  const html=read(location.pathname+'index.html');
  const pkg=html.match(/<main[^>]*data-analytics-app="([^"]+)"/)?.[1];
  const guideCode=html.match(/<main[^>]*data-guide-code="([^"]+)"/)?.[1];
  const links=[...html.matchAll(/<a [^>]*href="([^"]+)"[^>]*>/g)].map(([tag,url])=>({
    tag,href:new URL(url.replaceAll('&amp;','&'),location).href,dataset:{placement:tag.match(/data-placement="([^"]+)"/)?.[1]},
    closest:()=>({dataset:{analyticsApp:pkg}})
  }));
  const installs=links.filter(x=>x.tag.includes('class="install-link') || x.tag.includes('data-store='));
  const buttons={}, handlers={}, hits=[], storage=new Map();
  const settings={querySelector:()=>({querySelector:()=>({focus(){}})}),toggleAttribute(){},
    querySelectorAll:()=>['allow','decline'].map(v=>({setAttribute(){},dataset:{analyticsChoice:v},addEventListener:(_,f)=>buttons[v]=f}))};
  const app=pkg?{dataset:{analyticsApp:pkg},querySelectorAll:()=>installs}:null;
  const document={referrer:'',cookie:'',title:'Test',head:{append(){}},createElement:()=>({}),
    querySelector:s=>s==='[data-analytics-settings]'?settings:s==='main[data-analytics-app]'?app:
      s==='main[data-guide-code]'&&guideCode?{dataset:{guideCode}}:null,
    querySelectorAll:s=>s.includes('data-store')?installs:s.includes('data-guide-download')?links.filter(l=>l.tag.includes('data-guide-download')):
      s==='a.card'?links.filter(l=>l.tag.includes('class="card"')):s.includes('app-download')?[]:links,
    addEventListener:(n,cb)=>handlers[n]=cb};
  const window={addEventListener(){}};
  source.runInNewContext({document,location,window,URL,URLSearchParams,localStorage:{getItem:()=>choice,setItem(){}},
    sessionStorage:{setItem:(k,v)=>storage.set(k,v),getItem:k=>storage.get(k),removeItem:k=>storage.delete(k)},
    fetch:(_,opts)=>{hits.push(opts.body);return Promise.resolve()}});
  return {links,installs,pkg,hits,buttons,click:l=>handlers.click({type:'click',target:{closest:()=>l}}),
    snapshot:()=>({
      total:(window.dataLayer||[]).filter(e=>e[0]==='event').length,
      log:JSON.stringify([window.dataLayer||[],hits])
    }),
    event:n=>(window.dataLayer||[]).filter(e=>e[0]==='event'&&e[1]===n).map(e=>e[2])};
}
test('guides cannot inflate the anonymous homepage count',()=>{
  for (const page of ['/','/en/','/zh-hant/']) {
    assert.deepEqual(visit(page,null).hits,['site:home']);
  }
  for (const page of [guide, '/guides/apkmanager/', '/download/apkmanager/zh-hant/backup-apk/']) {
    for (const consent of ['allow','decline',null]) assert.deepEqual(visit(page,consent).hits,[]);
  }
});
const pocket='com.amao.returnpocket';
const retail='https://returnpocket-return-tracker.en.uptodown.com/android/download';
function untrackedLink({pkg,installs}){
  const extra=installs.filter(link=>!['https://github.com','https://play.google.com',
    'https://galaxystore.samsung.com'].includes(new URL(link.href).origin));
  assert.equal(extra.length,pkg===pocket?1:0,'unexpected number of untracked installs');
  if (extra.length) {
    assert.equal(extra[0].tag.match(/ href="([^"]+)"/)?.[1],retail,'unexpected raw install URL');
    assert.equal(extra[0].href,retail,'unexpected resolved install URL');
    return extra[0];
  }
}
function checkUntracked(page,link){
  assert.equal(page.pkg,pocket);
  assert.equal(link.href,retail);
  const snapshot=()=>({
    ...page.snapshot(),
    related:['google_play_click','apk_click','galaxy_store_click','uptodown_click',
      'promo_arrival','promo_landing','guide_click'].map(name=>page.event(name).length)
  });
  const before=snapshot();
  page.click(link);
  assert.equal(link.href,retail);
  assert.deepEqual(snapshot(),before,'untracked click changed analytics');
}
test('only the exact ReturnPocket retail install may be untracked',()=>{
  const anchor=href=>({href,tag:'<a href="'+href+'">'});
  const check=(pkg,...urls)=>untrackedLink({pkg,installs:urls.map(anchor)});
  assert.equal(check(pocket,retail).href,retail);
  assert.throws(()=>check(pocket),/number of untracked/);
  assert.throws(()=>check(pocket,retail,retail),/number of untracked/);
  assert.throws(()=>check('com.amao.gopad',retail),/number of untracked/);
  for (const wrong of ['https://unknown.invalid/android/download',retail+'?utm_source=qa',
    retail+'#ref',retail+'/',retail.replace('https:','http:'),retail.replace('.com/','.com.invalid/')])
    assert.throws(()=>check(pocket,wrong),/unexpected raw install URL/);
  let total=0;
  assert.throws(()=>checkUntracked({pkg:pocket,event:()=>[],snapshot:()=>({total}),
    click:()=>{total++;}},anchor(retail)),/untracked click changed analytics/);
});
const catalog = JSON.parse(read('/download/apps.json')).filter(a=>a.presentation!=='profile');
const listedPackages = new Set(catalog.map(({page}) => JSON.parse(read(page+'app-home.json')).package_id));
for (const qa of [true,false]) test('One YouTube hub linking every distinct package with a guide, QA='+qa,()=>{
  const hub=visit(guide+(qa?'&ga_test=1':''));
  const cards=hub.links.filter(l=>l.tag.includes('class="card"'));
  assert.equal(cards.length,catalog.length);assert.equal(hub.event('promo_arrival').length,1);
  const pkgs=new Set();
  for (const card of cards) {
    const article=visit(card.href);
    assert.equal(article.event('guide_open')[0].app_campaign,'android_guides');
    assert.equal(article.event('promo_arrival').length,0);
    const cta=article.links.find(l=>l.tag.includes('class="cta"'));
    article.click(cta);
    const target=visit(cta.href);
    const action=article.event('guide_click')[0];
    assert.equal(action.guide_id,article.event('guide_open')[0].guide_id);
    assert.match(action.guide_id,/^guide-[0-9]{4}$/);
    assert.equal(action.app_campaign,'android_guides');
    assert.equal(action.app_package,target.pkg);
    article.buttons.decline();article.click(cta);
    assert.equal(article.event('guide_click').length,1);
    pkgs.add(target.pkg);assert.ok(target.pkg);
    assert.equal(target.hits[0],(qa?'test:':'site:')+target.pkg);
    assert.equal(target.event('promo_landing').length,1);
    assert.equal(target.event('promo_arrival').length,0);
    const quiet=untrackedLink(target);
    for (const link of target.installs) {
      if (link===quiet) { checkUntracked(target,link); continue; }
      target.click(link);
      const u=new URL(link.href);
      const name=({'play.google.com':'google_play_click','github.com':'apk_click','galaxystore.samsung.com':'galaxy_store_click'})[u.hostname];
      const e=target.event(name)[0];
      assert.equal(e.app_campaign,'android_guides');assert.equal(e.app_package,target.pkg);
      if(name==='google_play_click'){
        const ref=new URLSearchParams(u.searchParams.get('referrer'));
        assert.equal(u.searchParams.get('id'),target.pkg);
        assert.equal(ref.get('utm_campaign'),(qa?'qa_':'')+'android_guides');
        assert.equal(u.searchParams.get('utm_campaign'),ref.get('utm_campaign'));
      } else assert.ok(!u.searchParams.has('referrer'));
    }
    if (quiet) {
      target.buttons.decline();
      checkUntracked(target,quiet);
    }
  }
  assert.equal(pkgs.size,catalog.length);
  assert.deepEqual(pkgs,listedPackages);
  for(const pkg of ['com.amao.chesstable','com.amao.xiangqi']) assert.ok(pkgs.has(pkg));
});
test('Reddit and revocation, duplicate tag, mismatched package, unpublished code',()=>{
  const page=visit(reddit,null);
  const play=page.installs.find(l=>l.href.includes('play.google'));
  const original=play.href;
  assert.equal(page.event('promo_landing').length,0);
  page.buttons.allow();assert.notEqual(play.href,original);page.buttons.decline();assert.equal(play.href,original);
  for(const path of [reddit+'&utm_source=reddit',reddit.replace('apkmanager/','gomoku/'),reddit.replace('apkmanager-en-bluetooth','am2612-p0040')]){
    assert.equal(visit(path).event('promo_landing').length,0);
  }
});
test('owned guides and 3 legacy pages keep working when consent is denied',()=>{
  for(const path of ['/guides/gomoku/','/download/gopad/galaxy/replay-a-go-game/','/download/gopad/replay-ja/','/download/apkmanager/zh-hant/backup-apk/']){
    const p=visit(path+'?ga_test=1','decline');
    const snapshot=()=>p.links.map(l=>l.href);
    const orig=snapshot();
    assert.ok(!orig.some(h=>h.includes('utm_campaign=')));
    p.buttons.allow();assert.equal(p.event('guide_open').length,1);
    assert.ok(snapshot().some(h=>h.includes('utm_campaign=')));
    p.buttons.decline();assert.deepEqual(snapshot(),orig);
  }
});

test('pilot reads stay on their own path and require consent, including QA',()=>{
  for (const path of ['/guides/gomoku/vi/', '/guides/gopad/ja/']) {
    for (const choice of [null,'decline','allow']) {
      const p=visit(path+'?ga_test=1',choice);
      assert.deepEqual(p.hits,[]);
      assert.equal(p.event('guide_open').length,0);
      assert.equal(p.event('page_view').length,choice==='allow' ? 1 : 0);
      if (choice==='allow') assert.equal(p.event('page_view')[0].page_location,root+path);
      assert.ok(p.installs.some(l=>l.href.endsWith('.apk')));
    }
  }
});
