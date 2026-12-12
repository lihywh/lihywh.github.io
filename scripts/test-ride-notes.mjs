import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {Script} from 'node:vm';

const read = path => readFileSync(new URL('..' + path, import.meta.url), 'utf8');
const load = name => JSON.parse(read('/_app-home/ride-notes/' + name + '.json'));
const samples = load('examples');
const slugs = ['ai-review', 'lap-times', 'power-coverage', 'indoor-distance', 'private-export'];
const locales = ['zh-Hans', 'zh-Hant', 'en'];
const url = (slug, lang) => '/guides/rideledger/' + slug + '/' + (lang === 'en' ? '' : lang.toLowerCase() + '/');
const sitemap = read('/sitemap.xml');
const origin = new URL(sitemap.match(/<loc>([^<]+)/)[1]).origin;

test('Only intentionally shared sample fields and fictional values can be copied', () => {
  assert.deepEqual(Object.keys(samples), slugs);
  for (const sample of Object.values(samples)) {
    const [header, ...lines] = sample.csv.split('\n');
    const keys = header.split(',');
    assert.ok(lines.length);
    for (const key of keys) assert.ok(['ride','metric','source','active_ms','value'].includes(key));
    for (const line of lines) {
      assert.equal(line.split(',').length, keys.length);
      for (const cell of line.split(',')) {
        assert.match(cell, /^(?:A|B|summary|lap|lap_count|(?:indoor|outdoor|scene)_distance_m|power_meter_work_kj|power_coverage_s|\d+)$/);
      }
    }
  }
});

test('Answers agree with time, coverage and distance in the downloadable data', () => {
  function rows(slug) {
    const [fields, ...lines] = samples[slug].csv.split('\n').map(line => line.split(','));
    return lines.map(line => Object.fromEntries(fields.map((key, i) => [key, line[i]])));
  }
  const [a,b] = rows('ai-review');
  assert.equal(a.value, b.value);
  const saved = (a.active_ms - b.active_ms) / 1000;
  const gain = (100 * (a.active_ms / b.active_ms - 1)).toFixed(2);
  const laps = rows('lap-times').map(row => row.active_ms / 1000);
  assert.deepEqual(laps.map((n, i) => n - (laps[i - 1] || 0)), [480,456,504,120]);
  const [work,coverage] = rows('power-coverage');
  assert.equal(work.active_ms, coverage.active_ms);
  const power = work.value * 1000 / coverage.value;
  const percent = coverage.value * 100000 / work.active_ms;
  const distances = rows('indoor-distance').map(row => row.value / 1000);
  const [minimal] = rows('private-export');
  const speed = minimal.value * 3600 / minimal.active_ms;
  for (const lang of locales) {
    const articles = load(lang).articles;
    const answers = [[saved, gain+'%'], [7,36,2], [percent+'%',power+' W'], distances, [speed]];
    slugs.forEach((slug, i) => {
      for (const value of answers[i]) assert.ok(articles[slug].summary.includes(value), lang+' '+slug+' '+value);
    });
  }
});

for (const lang of locales) test('Localized app entry, complete series and canonical pages in '+lang, () => {
  const {articles,labels} = load(lang);
  assert.deepEqual(Object.keys(articles), slugs);
  const home = '/download/rideledger/' + (lang === 'zh-Hans' ? '' : lang.toLowerCase()+'/');
  assert.ok(read(home+'index.html').includes('href="'+url(slugs[0],lang)+'"'));
  for (const slug of slugs) {
    const path = url(slug,lang);
    const html = read(path+'index.html');
    assert.ok(html.includes('<html lang="'+lang+'">'));
    assert.ok(html.includes('<link rel="canonical" href="'+origin+path+'">'));
    assert.ok(sitemap.includes('<loc>'+origin+path+'</loc>'));
    for (const alt of locales) {
      assert.ok(html.includes('hreflang="'+alt+'" href="'+origin+url(slug,alt)+'"'));
    }
    for (const key of slugs) assert.ok(html.includes('href="'+url(key,lang)+'"'));
    assert.ok(html.includes('href="'+path+'" aria-current="page"'));
    assert.ok(html.includes('class="cta" href="'+home+(lang==='zh-Hans'?'?lang=zh-Hans':'')+'"'));
    assert.ok(html.includes('<code id="rows">'+samples[slug].csv+'</code>'));
    assert.ok(html.includes(labels.panel));
    assert.ok(html.includes(labels.ai));
    assert.ok(html.includes('screens/'+lang.toLowerCase()+'/'+samples[slug].image+'.png'));
    assert.doesNotMatch(html, /<(?:input|form|textarea)\b/i);
  }
});

test('Copy uses only the example, with a manual fallback. Download matches the printed rows.', async () => {
  const slug = slugs[0];
  const question = load('en').articles[slug].prompt;
  const text = samples[slug].csv;
  const events = {};
  const button = name => ({addEventListener: (type,fn) => { events[name] = fn; }});
  const result = {dataset: {ok:'OK', fail:'Select'}};
  const nodes = {'#rows':{textContent:text}, '#question':{textContent:question}, '#result':result,
    '#copy':button('copy'), '#download':button('download'), '.prompt':{}, '.actions':{hidden:true}};
  const area = {dataset:{example:slug},querySelector: key => nodes[key]};
  let copied, selected, file, name;
  const clipboard = {writeText: async data => {copied=data;}};
  const document = {
    querySelector: () => area, body:{append(){}},
    createRange: () => ({selectNodeContents(node){selected=node;}}),
    createElement: () => ({click(){name=this.download;},remove(){}})
  };
  new Script(read('/guides/rideledger/notes.js')).runInNewContext({
    document, navigator:{clipboard}, window:{getSelection:()=>({removeAllRanges(){},addRange(){}})},
    Blob, URL:{createObjectURL(blob){file=blob;},revokeObjectURL(){}},setTimeout: fn=>fn()
  });
  assert.equal(nodes['.actions'].hidden,false);
  await events.copy();
  assert.equal(copied,question+'\n\n'+text);
  assert.equal(result.textContent,'OK');
  clipboard.writeText = async () => {throw new Error('Denied');};
  await events.copy();
  assert.equal(selected,nodes['.prompt']);
  assert.equal(result.textContent,'Select');
  events.download();
  assert.equal(name,'workout-trace-sample-'+slug+'.csv');
  assert.equal(await file.text(),text.replaceAll('\n','\r\n')+'\r\n');
});
