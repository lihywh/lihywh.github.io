import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {Script} from 'node:vm';

const bytes = path => readFileSync(new URL('..' + path, import.meta.url));
const html = path => bytes(path.endsWith('/') ? path+'index.html' : path).toString('utf8');
const load = path => JSON.parse(html(path));
const apps = load('/download/apps.json');
const visuals = load('/_app-home/visuals.json');

function png(data, size) {
  assert.equal(data.subarray(0,8).toString('hex'), '89504e470d0a1a0a');
  assert.equal(data.readUInt32BE(16),size);
  assert.equal(data.readUInt32BE(20),size);
}

test('the reviewed site mark covers browser tabs and mobile launchers', () => {
  const manifest = load('/site.webmanifest');
  assert.deepEqual(manifest.icons.map(icon=>icon.sizes), ['192x192','512x512']);
  assert.equal(manifest.display,'browser');
  for (const {src,sizes,type} of manifest.icons) {
    assert.equal(type,'image/png');
    png(bytes(src),parseInt(sizes,10));
  }
  png(bytes('/apple-touch-icon.png'),180);
  const ico = bytes('/favicon.ico');
  assert.equal(ico.readUInt16LE(2),1);
  assert.equal(ico.readUInt16LE(4),3);
  [16,32,48].forEach((size,i)=>{
    const entry = 6 + 16*i;
    assert.equal(ico[entry],size);
    assert.equal(ico[entry+1],size);
    const pos = ico.readUInt32LE(entry+12), len = ico.readUInt32LE(entry+8);
    assert.ok(pos+len <= ico.length);
    png(ico.subarray(pos,pos+len),size);
  });
  const svg = html('/favicon.svg');
  assert.match(svg,/viewBox="0 0 64 64"/);
  assert.doesNotMatch(svg,/<(?:script|image|foreignObject)|href=|url\(|\bon\w+=/i);
  for (const path of ['/favicon.svg','/favicon.ico','/apple-touch-icon.png',...manifest.icons.map(i=>i.src)]) {
    assert.equal(visuals[path].language,'neutral');
    assert.equal(visuals[path].sha256,createHash('sha256').update(bytes(path)).digest('hex'),path);
  }
});

test('each directory uses the shared mark while product pages keep their own icons', () => {
  for (const path of ['/','/en/','/zh-hant/','/guides/','/guides/zh-hans/','/guides/zh-hant/']) {
    const page=html(path);
    assert.match(page,/<img src="\/favicon.svg" width="36" height="36" alt="">/);
    assert.match(page,/<link rel="icon" href="\/favicon\.svg" type="image\/svg\+xml" sizes="any">/);
    assert.match(page,/<link rel="apple-touch-icon" href="\/apple-touch-icon.png"/);
    assert.equal(page.includes('href="/site.webmanifest"'),!path.startsWith('/guides/'));
    assert.equal((page.match(/class="finder" hidden/g)||[]).length,1);
    assert.ok(page.indexOf('class="read-pilots"') < page.indexOf('data-slug='));
    assert.ok(page.includes('src="/guides/find.js" defer'));
    for(const app of apps) {
      if (path.startsWith('/guides/') && app.presentation==='profile') continue;
      const slug=app.page.split('/').at(-2);
      const aliases=page.split('data-slug="'+slug+'" data-alias="')[1].split('"')[0];
      for (const name of [app.hans,app.hant,app.en]) assert.ok(aliases.includes(name),path+name);
    }
  }
  for (const {page,presentation} of apps) {
    const config=load(page+'app-home.json');
    for (const path of [page,...Object.keys(config.translations).map(lang=>page+lang.toLowerCase()+'/')]) {
      assert.ok(html(path).includes('<link rel="icon" href="'+config.icon+'">'),path);
      assert.ok(!html(path).includes('/site.webmanifest'));
    }
    if(presentation==='profile') continue;
    const english=html('/guides/'+page.split('/').at(-2)+'/');
    assert.doesNotMatch(english,/<footer>(?:(?!<\/footer>)[\s\S])*<footer/);
    assert.equal((english.match(/data-analytics-settings/g)||[]).length,1);
  }
});

test('filtering stays local, supports composition, matches pilot names and restores links', () => {
  const input={value:'',focus(){},addEventListener(name,fn){this[name]=fn;}};
  const clear={addEventListener(name,fn){this[name]=fn;}},output={},shortcut={},pilots={};
  const pilot={dataset:{pilot:'gomoku'}};
  const card=(slug,alias)=>({textContent:slug,querySelector:sel=>sel==='[data-alias]'?{dataset:{slug,alias}}:null});
  const rows=[card('gomoku','五子連珠 Cờ Caro Tiếng Việt'),card('paperplanes','纸上猜飞机')];
  const group={id:'game',dataset:{},querySelector:()=>({textContent:'Games'}),querySelectorAll:()=>rows};
  const root={querySelector:()=>pilots,querySelectorAll:sel=>sel.includes('.app-group')?[group]:
    sel.includes('data-pilot')?[pilot]:[shortcut]};
  const finder={hidden:true,dataset:{count:'Matches: #',empty:'Nothing'},
    querySelector:key=>({input,button:clear,output})[key],closest:()=>root};
  // No network APIs, location, storage or analytics are available in this context.
  new Script(html('/guides/find.js')).runInNewContext({document:{querySelector:()=>finder},window:{addEventListener(){}}});
  assert.ok(!finder.hidden&&!group.hidden);
  input.value='ＴＩＥＮＧ Viet';input.input({isComposing:true});assert.equal(output.textContent,'');
  input.compositionend();assert.equal(output.textContent,'Matches: 1');
  assert.ok(!rows[0].hidden&&rows[1].hidden&&!pilot.hidden);
  input.value='猜飞机';input.input({});assert.ok(rows[0].hidden&&!rows[1].hidden&&pilots.hidden);
  input.value='missing';input.input({});assert.ok(group.hidden);assert.equal(output.textContent,'Nothing');
  input.keydown({key:'Escape'});assert.ok(!shortcut.hidden&&!group.hidden&&rows.every(x=>!x.hidden));
  input.value='五子';input.input({});clear.click();assert.equal(input.value,'');
});
