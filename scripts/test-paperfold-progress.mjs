import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const app = readFileSync(new URL('../paperfold-studio/app/app.js', import.meta.url),'utf8');

// Run the shipped route, selection, persistence and completion handlers without WebGL.
function playback(saved) {
  const elements = {}, writes = [];
  const state = {
    saved, location:{hash:''}, window:{scrollTo(){}}, performance:{now:()=>500},
    $:id=>elements[id]??={}, writeLocal:(key,value)=>writes.push([key,structuredClone(value)]),
    hasCourse:id=>id==='bookmark', modelFor:()=>({model:{angles:Array(6).fill(['side',0,0])},objects:[]}),
    paperViews:['xray','solid','cutaway'], lessons:Array(6), paperObjects:[], previewSeconds:1,
    isTuck:()=>state.step===3||state.step===5, clamp:(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),
    activeId:null, paper:null, inDemo:false, lastSave:-1, renderLibrary(){}, rebuildLessons(){},
    updateUI(){}, setView(){}
  };
  function part(start,end) {
    const i=app.indexOf(start), j=app.indexOf(end,i);
    assert.ok(i>=0&&j>i,start);
    return app.slice(i,j);
  }
  runInNewContext([
    part('function currentPose()', 'function localize()'),
    part('function showRoute()', "$('language').onclick"),
    part("$('mark-done').onclick", "addEventListener('hashchange'"),
    part('function select(', 'function setView(')
  ].join('\n'),state);
  return {state,writes,go(hash){state.location.hash=hash;state.showRoute();}};
}

for (const demo of ['#cutaway','#pocket']) {
  test('PaperFold '+demo+' leaves progress, completion and recent intact',()=>{
    const seed={bookmark:{step:5,progress:.79,view:'cutaway',done:false},recent:'dart'};
    const {state,writes,go}=playback(structuredClone(seed));
    go(demo);
    assert.equal(state.progress,.52);
    state.select(5,1);
    state.$('mark-done').onclick();
    state.saveProgress(true);
    go('#library');
    assert.deepEqual(state.saved,seed);
    assert.equal(writes.length,0);
    go('#bookmark');
    assert.equal(state.step,5);
    assert.equal(state.progress,.79);
    assert.equal(state.paperView,'cutaway');
    state.setProgress(.83);
    go(demo);
    state.setProgress(.37);
    go('#bookmark');
    assert.equal(state.progress,.83);
    state.setProgress(1);
    state.$('mark-done').onclick();
    assert.equal(writes.at(-1)[1].bookmark.done,true);
    assert.equal(writes.at(-1)[1].recent,'bookmark');
  });
}
