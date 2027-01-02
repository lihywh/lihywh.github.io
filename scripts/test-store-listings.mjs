import {profileLocalePath} from './profile-locale-test.mjs';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';

const root = new URL('../', import.meta.url);
const file = p => readFileSync(new URL('.' + p, root));
const read = p => file(p).toString();
const load = p => JSON.parse(read(p));
const apps = load('/download/apps.json');
const media = load('/_app-home/visuals.json');
const listings = apps.filter(a=>a.presentation==='profile');
const text = [['zh-Hans','/','hans'],['zh-Hant','/zh-hant/','hant'],['en','/en/','en']];
const html = p => read(p+'index.html');

test('Both directory profile types require matching public evidence on every localized surface',()=>{
  const packages = new Set();
  assert.ok(listings.some(a=>a.page==='/download/tidepost/' && !a.distribution));
  const tide=load('/download/tidepost/app-home.json');
  assert.equal(tide.apk.tag,'tidepost-android-1.2.0-v4');
  assert.equal(tide.apk.asset,'TidePost-1.2.0-4.apk');
  assert.equal(tide.apk.version,'1.2.0');
  assert.equal(tide.apk.size_bytes,7353215);
  assert.equal(tide.apk.sha256,'9b844565187a8b4f917c2e98495dfb1869f4d6704c1c6133afc3897491551420');
  assert.ok(listings.some(a=>a.page==='/download/docktheboats/' && !a.distribution));
  for(const row of apps) {
    const m=load(row.page+'app-home.json');
    assert.ok(!packages.has(m.package_id) && !m.preview);
    packages.add(m.package_id);
    assert.equal(Boolean(m.apk),row.distribution!=='store');
    if (row.distribution==='store') assert.equal(row.presentation,'profile');
  }
  for(const row of listings) {
    const m=load(row.page+'app-home.json'), slug=row.page.split('/').at(-2);
    const play='https://play.google.com/store/apps/details?id='+m.package_id;
    const direct=m.apk && 'https://github.com/'+m.apk.repo+'/releases/download/'+m.apk.tag+'/'+m.apk.asset;
    const primary=direct||play;
    assert.deepEqual(m.stores.filter(s=>s.status==='public').map(s=>s.url),[play]);
    assert.ok(!load('/download/promotions.json').android_guides.targets.includes(slug));
    for(const [locale,home,field] of text) {
      const dest=locale===m.lang?row.page+'?lang='+locale:profileLocalePath(row.page,m,locale);
      const cfg=locale===m.lang?m:m.translations[locale];
      const product=html(dest.split('?')[0]);
      const card=html(home).split('class="app-card" data-analytics-app="'+m.package_id+'">')[1].split('</li>')[0];
      assert.equal(cfg.name,row[field]);
      assert.ok(card.includes('href="'+dest+'"'));
      assert.equal(card.includes('class="store-note"'),!direct);
      assert.ok(card.includes(cfg.description.split(/(?<=。)|(?<=[.!?])\s+/)[0]));
      assert.ok(card.includes('class="app-download primary" href="'+primary+'"'));
      assert.ok(product.includes('class="install-link primary" href="'+primary+'"'));
      const preview=media[m.preview_image.path];
      const img=['neutral',locale].includes(preview.language)?m.preview_image.path:cfg.screenshots[0].path;
      assert.ok(product.includes('property="og:image" content="https://amaoapps.com'+img+'"'));
      assert.ok(product.includes('src="'+img+'"'));
      for(const part of [card,product]) {
        assert.ok(part.includes(cfg.name));
        if(direct) assert.equal(part.split(direct).length,2);
        else assert.doesNotMatch(part,/\.apk["?]/);
        assert.doesNotMatch(part,/class="read-guide"|data-youtube=|<video|galaxystore\.samsung\.com/);
        assert.equal(part.split(play).length,2);
      }
      assert.ok(product.includes(cfg.description) && cfg.screenshots.length>0);
      for(const shot of cfg.screenshots) {
        assert.ok(product.includes('src="'+shot.path+'"'));
        assert.equal(media[shot.path].language,locale);
        assert.equal(createHash('sha256').update(file(shot.path)).digest('hex'),media[shot.path].sha256);
      }
      const poster=html(home).split('id="poster-'+slug+'"')[1].split('</a>')[0];
      const shot=cfg.screenshots[1]||cfg.screenshots[0];
      assert.ok(poster.includes('<h2>'+cfg.name+'</h2>') && poster.includes('src="'+shot.path+'"'));
      assert.ok(poster.includes('<p>'+shot.caption+'</p>') && poster.includes('href="'+dest+'"'));
      const hub='/guides/'+(locale==='en'?'':locale.toLowerCase()+'/');
      assert.ok(!html(hub).includes('href="/guides/'+slug+'/'));
      for(const other of apps) {
        const c=load(other.page+'app-home.json');
        const p=c.lang===locale?other.page:profileLocalePath(other.page,c,locale);
        const more=html(p).split('<!-- app-catalog:start -->')[1].split('<!-- app-catalog:end -->')[0];
        assert.equal(more.split('href="'+dest+'"').length-1,other===row?0:1);
        if(other!==row)assert.ok(more.includes(row[field]+(direct?'':' · Google Play')));
      }
    }
  }
});

test('Public renderer rejects unauthorized shapes even if the catalog claims an entry',()=>{
  execFileSync('python3',['-B','-c',`
import sys,json
sys.path.insert(0,'scripts')
from app_channels import directory_channels
item=next(a for a in json.load(open('download/apps.json')) if a['page']=='/download/tidepost/')
m=json.load(open(item['page'][1:]+'app-home.json'))
# Keep the approved store-only fallback as a synthetic fixture when all real products have APKs.
item=dict(item,distribution='store')
m.pop('apk')
play=m['stores'][0]
apk, stores=directory_channels(item,m)
assert apk is None and stores==[play]
direct=json.load(open('download/docktheboats/app-home.json'))
valid=next(store for store in direct['stores'] if store['status']=='public')
for invalid in [[valid,valid],[dict(valid,name='Unknown')],[dict(valid,url='https://example.org')],
                [dict(valid,name='Samsung Galaxy Store')],[play]]:
    try:directory_channels({},dict(direct,stores=invalid))
    except ValueError:continue
    raise AssertionError(invalid)
for a,b in [(dict(item,distribution='apk'),m),(dict(item,distribution='draft'),m),
            (item,dict(m,preview=True)),(item,dict(m,status='draft')),(item,dict(m,apk={})),(item,dict(m,stores=[])),(item,dict(m,stores=[play,play])),
            (item,dict(m,stores=[dict(play,url=play['url']+'x')])),
            (item,dict(m,stores=[dict(play,url='https://example.org')])),
            *((item,dict(m,stores=[dict(play,status=s)])) for s in ('pending','unknown','draft','withdrawn'))]:
    try:directory_channels(a,b)
    except ValueError:continue
    raise AssertionError(a)
`],{cwd:root});
});

test('Mobile pages retain responsive navigation, touch targets and one active primary action',()=>{
  const grid=read('/download/directory.css'), styles=read('/download/app-home.css');
  assert.match(grid, /@media \(max-width: 38rem\)[\s\S]*?\.app-grid \{ grid-template-columns: 1fr;/);
  assert.match(grid, /\.app-download \{[^}]+min-height: 2\.75rem/);
  assert.match(styles, /\.install-link \{[^}]+flex-wrap: wrap;[^}]+max-width: 100%;[^}]+min-height: 3rem/);
  for (const [lang,home] of text) {
    const viewport='<meta name="viewport" content="width=device-width, initial-scale=1">';
    assert.ok(html(home).includes(viewport));
    for (const row of apps) {
      const m=load(row.page+'app-home.json');
      const body=html(m.lang===lang?row.page:profileLocalePath(row.page,m,lang));
      assert.ok(body.includes(viewport));
      const actions=body.match(/<a class="install-link primary"[^>]*>/g);
      assert.equal(actions.length,1);
      assert.doesNotMatch(actions[0],/hidden|disabled|display:\s*none/);
    }
  }
});

test('Directory-only profiles retain the public product surfaces without enrolling campaigns',()=>{
  const promoted=new Set(Object.values(load('/download/promotions.json')).flatMap(r=>r.targets));
  const routes=read('/download/site-analytics.js').split('const destinations = ')[1].split(';')[0];
  for(const {page} of listings) {
    const slug=page.split('/').at(-2);
    if(!promoted.has(slug))assert.ok(!Object.hasOwn(JSON.parse(routes),slug));
    for(const book of ['stories','lessons','practice'])assert.ok(!Object.hasOwn(load('/_app-home/'+book+'.json'),slug));
    const m=load(page+'app-home.json');
    for(const [lang] of text) {
      const dest=lang===m.lang?page+'?lang='+lang:profileLocalePath(page,m,lang);
      assert.ok(read('/sitemap.xml').includes('<loc>https://amaoapps.com'+dest+'</loc>'));
      assert.ok(!read('/sitemap.xml').includes('/guides/'+slug+'/'));
    }
  }
});

test('Uptodown is pinned to the reviewed public APK and package, not a domain wildcard',()=>{
  execFileSync('python3',['-B','-c',`
import json, sys
sys.path.insert(0, 'scripts')
from app_channels import directory_channels, install_channels

item, = [a for a in json.load(open('download/apps.json')) if a['page']=='/download/returnpocket/']
m = json.load(open('download/returnpocket/app-home.json'))
apk, stores = directory_channels(item, m)
play, galaxy, up = stores
url = 'https://returnpocket-return-tracker.en.uptodown.com/android/download'
assert up == dict(name='Uptodown', url=url, status='public', entry_id='1000961589', version_code=13)
assert apk['sha256'] == '86fcc49eea2dc52cb00cabe5ebd9484ca5b7bcea8210d25dc78e4304ecdcb5e5'
assert [s['name'] for s in stores[:2]] == ['Google Play', 'Samsung Galaxy Store']
assert directory_channels(item, dict(m, stores=stores[:2])) == (apk, stores[:2])

def reject(candidate, row=item):
    try:
        directory_channels(row, candidate)
    except ValueError:
        return
    raise AssertionError(candidate.get('stores'))

for other in ['http:'+url[6:], url+'?download=1', url+'#file', url+'/', url+'/../download',
              url.replace('.com/', '.com.evil.example/'), url.replace('.com/', '.com:443/'),
              url.replace('https://', 'https://user@'), url.replace('.en.', '.es.'),
              url.replace('returnpocket-return-tracker','gopad-go-game-and-ai-practice')]:
    reject(dict(m, stores=[play, galaxy, dict(up,url=other)]))
for status in ['pending','pending review','draft','unknown','withdrawn','rejected']:
    reject(dict(m, stores=[play, galaxy, dict(up,status=status)]))
for other in [dict(up, name='Mirror'),dict(up, entry_id='1000961568'),dict(up,version_code=20),
              dict(up, version_code=13.0),dict(up, url=play['url'])]:
    reject(dict(m, stores=[play,galaxy,other]))
reject(dict(m, stores=stores+[up]))
reject(dict(m, package_id='com.amao.gopad'))
reject(dict(m, apk=dict(m['apk'],sha256='0'*64)))
reject(dict(m, apk=dict(m['apk'],version='1.0.13')))
reject(dict(m, apk=None))
reject(m, dict(item,page='/download/gopad/'))
reject(m, dict(item,distribution='store'))
for original in [play,galaxy]:
    reject(dict(m, stores=[dict(original,url=original['url']+'x'), up]))
gopad=json.load(open('download/gopad/app-home.json'))
for status in ('pending','public'):
    reject(dict(gopad,stores=[dict(up,entry_id='1000961568',version_code=20,status=status,
        url='https://gopad-go-game-and-ai-practice.en.uptodown.com/android/download')]),
        dict(item,page='/download/gopad/'))
`],{cwd:root});
});

test('ReturnPocket keeps APK first, with the same four actions in every locale',()=>{
  const path='/download/returnpocket/', m=load(path+'app-home.json');
  const direct='https://github.com/'+m.apk.repo+'/releases/download/'+m.apk.tag+'/'+m.apk.asset;
  const expected=[direct,...m.stores.map(s=>s.url)];
  for(const [lang,home] of text) {
    const body=html(path+(lang===m.lang?'':lang.toLowerCase()+'/'));
    const note=(lang===m.lang?m:m.translations[lang]).availability_note;
    const card=html(home).split('data-analytics-app="com.amao.returnpocket"')[1].split('</li>')[0];
    assert.match(note,/Uptodown/);
    assert.ok(body.includes(note));
    for(const block of [body,card]){
      const actions=[...block.matchAll(/<a class="(?:install-link|app-download)( primary)?" href="([^"]+)"/g)];
      assert.deepEqual(actions.map(a=>a[2]),expected);
      assert.deepEqual(actions.map(a=>!!a[1]),[true,false,false,false]);
    }
  }
  assert.ok(!html(path+'galaxy/').includes('uptodown.com'));
});
