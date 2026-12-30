import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';

const bytes = path => readFileSync(new URL('..'+path,import.meta.url));
const read = path => bytes(path).toString('utf8');
const json = path => JSON.parse(read(path));
const html = path => read(path+'index.html');
const apps = json('/download/apps.json').filter(a=>a.presentation!=='profile');
const stories = json('/_app-home/stories.json');
const blurbs = json('/_app-home/blurbs.json');
const lessons = json('/_app-home/lessons.json');
const media = json('/_app-home/visuals.json');
const languages = ['zh-Hans','zh-Hant','en'];
const pilots = json('/_app-home/pilots.json');
const digest = path => createHash('sha256').update(bytes(path)).digest('hex');
const guide = (slug,lang) => slug==='apkmanager' && lang==='zh-Hant'
  ? '/download/apkmanager/zh-hant/backup-apk/'
  : '/guides/'+slug+'/'+(lang==='en'?'':lang.toLowerCase()+'/');
const escape = text => text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#x27;');

function validate({book,app,story,lang,cfg,slug,article,product}) {
  const where = slug+' '+lang;
  assert.equal(book.version,app.apk.version,'stale version '+where);
  const texts = [blurbs[slug][lang],cfg.description,story.search,story.share];
  assert.ok(texts.every(s=>s.trim()) && new Set(texts.map(s=>s.trim())).size===4,'copy reuse '+where);
  for (const tag of ['name="description" content="'+escape(story.search)+'"',
    'property="og:description" content="'+escape(story.share)+'"',
    'class="story-title">'+escape(story.headline),escape(story.note),'id="try"']) {
    assert.ok(product.includes(tag),where+' missing '+tag);
  }
  assert.ok(product.match(/<title>([^<]+)<\/title>/)[1].includes(escape(story.title)), where);
  assert.ok(!product.match(/<title>([^<]+)<\/title>/)[1].includes(escape(lessons[slug][lang].title)),where);
  assert.ok(story.panels.length>=2 && story.panels.every(([k,s])=>product.includes(escape(k)) && product.includes(escape(s))),where);
  assert.ok(product.includes('property="og:image" content="https://amaoapps.com'+story.cover+'"'),where);
  const card=media[story.cover];
  assert.equal(card.language,lang,'cover '+where);
  assert.equal(card.version,book.version,where);
  assert.equal(card.sha256,digest(story.cover),where);
  const other = languages.filter(l=>l!==lang);
  for (const loc of other) assert.ok(article.includes('href="'+guide(slug,loc)+'"'),'guide switch '+where+' -> '+loc);
  if(lang!=='en' && !(slug==='apkmanager' && lang==='zh-Hant')){
    assert.equal(story.exercise.length,3,where);
    assert.ok(story.exercise.every(s=>!lessons[slug][lang].steps.includes(s) && article.includes(escape(s))),'guide repeats lesson '+where);
  }
  if(cfg.screenshots_pending){
    assert.equal(lang,'zh-Hant');assert.equal(cfg.screenshots.length,0);
    assert.ok(story.interface && story.diagram && !story.hero && !story.example);
    for(const body of [product,article])assert.ok(body.includes('教學圖解')&&body.includes('顯示'+story.interface+'介面'),where);
  }else{
    for(const path of [story.hero,story.example]){
      assert.ok(cfg.screenshots.some(s=>s.path===path),'not in reviewed gallery '+where);
      assert.equal(media[path].language,lang,'language mismatch '+where);
      if(media[path].version)assert.equal(media[path].version,book.version,'old screenshot '+where);
    }
    const image='src="'+story.hero+'"';
    assert.ok(product.includes(image) && product.indexOf(image)<product.indexOf('class="install"'),'hero placement '+where);
    if(lang!=='en')assert.ok(article.includes('src="'+story.example+'"'),'guide example '+where);
  }
  assert.equal(card.source,story.hero||'diagram','cover proof '+where);
}
function row(slug,lang) {
  const {page}=apps.find(a=>a.page.split('/').at(-2)===slug);
  const app=json(page+'app-home.json'), book=stories[slug];
  const cfg=app.lang===lang?app:app.translations[lang];
  return {slug,lang,app,book,cfg,story:book.editions[lang],article:html(guide(slug,lang)),
    product:html(page+(lang===app.lang?'':lang.toLowerCase()+'/'))};
}
test('editorial coverage follows public apps and all three editions',()=>{
  assert.deepEqual(Object.keys(stories).sort(),apps.map(a=>a.page.split('/').at(-2)).sort());
  const covers=new Set();
  for(const slug of Object.keys(stories)) for(const lang of languages) {
    const sample=row(slug,lang);
    validate(sample);
    covers.add(media[sample.story.cover].sha256);
  }
  assert.equal(covers.size,apps.length*languages.length);
});
test('regressions fail for old versions, repeated copy, wrong proof, and a guide with its own menu image',()=>{
  const good=row('rideledger','zh-Hans');
  const withStory = changes => ({...good,story:{...good.story,...changes}});
  assert.throws(()=>validate({...good,book:{...good.book,version:'0.0'}}),/stale version/);
  assert.throws(()=>validate(withStory({share:good.cfg.description})),/copy reuse/);
  assert.throws(()=>validate(withStory({hero:row('rideledger','en').story.hero})),/not in reviewed gallery/);
  assert.throws(()=>validate(withStory({example:good.cfg.screenshots[0].path})),/guide example/);
  assert.throws(()=>validate(withStory({exercise:lessons.rideledger['zh-Hans'].steps})),/guide repeats lesson/);
  assert.throws(()=>validate({...good,article:good.article.replace('/guides/rideledger/','/bad/').replaceAll('href="/guides/rideledger/"','href="/bad/"')}),/guide switch/);
});
test('specific claims remain backed by the right state and an explicit boundary',()=>{
  for(const lang of languages){
    const ride=row('rideledger',lang), apk=row('apkmanager',lang);
    assert.match(ride.story.hero,/wind-island/);assert.match(ride.story.example,/indoor/);
    assert.match(ride.story.note,/AI/);assert.match(ride.story.note,/外部|external/);
    assert.match(ride.product,/href="#try"/);assert.match(ride.product,/2\.96/);
    assert.match(ride.product,/-analysis\.png/);assert.match(ride.product,/-simulation\.png/);
    assert.match(apk.story.hero,/library/);
    for(const text of [apk.product,apk.article])assert.doesNotMatch(text,/4\.[67] (示例|保存)|APK Manager 4\.[67]|批次管理器 4\.[67]/);
    for(const s of apk.cfg.screenshots)assert.equal(media[s.path].version,apk.app.apk.version);
    assert.match(row('gopad',lang).story.example,/move-6/);
    assert.match(row('jungletable',lang).story.example,/crossing/);
    assert.match(row('gomoku',lang).story.hero,/daily/);
    assert.match(row('amaodash',lang).article,/<td>18<\/td><td>18<\/td>/);
    assert.doesNotMatch(blurbs.junqi[lang],/同机|一部手机轮流|一支手機走棋|turns on one phone/);
  }
  assert.match(row('paperfold-studio','zh-Hans').story.example,/03\.jpg$/);
  assert.match(row('paperplanes','zh-Hans').story.example,/clues/);
  assert.match(row('returnpocket','zh-Hans').story.hero,/refunded/);
  assert.match(row('picpuzzle','en').story.hero,/mixed/);
});
test('both pilot guides offer the current matching APK in their own language',()=>{
  for(const [slug,editions] of Object.entries(pilots)) for(const [lang,cfg] of Object.entries(editions)){
    const article=html(guide(slug,lang)), {apk}=row(slug,'en').app;
    const href='https://github.com/'+apk.repo+'/releases/download/'+apk.tag+'/'+apk.asset;
    assert.ok(article.includes('href="'+href+'"') && article.includes(apk.sha256));
    assert.ok(article.includes('href="/privacy/#'+lang+'"'));
    assert.match(article,lang==='vi'?/Tải Cờ Caro/:/GoPad をダウンロード/);
    assert.equal(media[cfg.screenshots[0].path].language,lang);
  }
});
