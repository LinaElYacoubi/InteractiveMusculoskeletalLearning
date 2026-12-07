import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {parseAngle,referenceFor,RepCounter,attractStep,REFERENCE,REFERENCE_NOTE} from '../public/src/addons/coach-logic.js';
import {STRINGS} from '../public/src/i18n/strings.js';
import {format} from '../public/src/i18n/i18n.js';

test('reads the angle from the What\'s moving text in both languages',()=>{
  for(const key of ['insight.angleBend','insight.angleLean','insight.angleSide'])
    for(const lang of ['en','fr'])assert.equal(parseAngle(format(STRINGS[key][lang],{n:95})),95,`${key} ${lang}`);
  assert.equal(parseAngle(''),null);assert.equal(parseAngle(undefined),null);
});

test('picks a reference range only for joints with one comparable angle',()=>{
  assert.equal(referenceFor('elbow.R').max,150);assert.equal(referenceFor('knee.L').max,135);
  assert.equal(referenceFor('shoulder.R').max,180);
  assert.equal(referenceFor('hip.R','Lifting forward · Hip flexion').max,120);
  assert.equal(referenceFor('hip.R','Lifting sideways · Hip abduction').max,45);
  for(const id of ['wrist.R','finger2.L','thumb.R','trunk'])assert.equal(referenceFor(id),null,id);
  for(const r of Object.values(REFERENCE))assert.ok(r.movement.en&&r.movement.fr);
  assert.match(REFERENCE_NOTE.en,/review/);assert.match(REFERENCE_NOTE.fr,/révision/);
});

test('counts a repetition only after a full rise and return',()=>{
  const c=new RepCounter({amplitude:30});
  for(const a of [5,20,60,110,130])c.push(a);assert.equal(c.reps,0,'rising only');
  for(const a of [90,40,10])c.push(a);assert.equal(c.reps,1);
  for(const a of [15,30,25,12])c.push(a);assert.equal(c.reps,1,'small wiggles are ignored');
  for(const a of [70,120,60,8])c.push(a);assert.equal(c.reps,2);
  assert.equal(c.best,130);
  c.push(NaN);assert.equal(c.reps,2);
  c.reset();assert.equal(c.reps,0);assert.equal(c.best,0);
});

test('counts with gaps in the samples (the panel hides still joints)',()=>{
  const c=new RepCounter();for(const a of [10,140,10,135,12,150,5])c.push(a);assert.equal(c.reps,3);
});

test('showcase mode waits for idle time and never runs during live tracking or a lesson',()=>{
  const base={idleMs:120000,live:false,lesson:false,clipsReady:true,sinceSwitchMs:null};
  assert.equal(attractStep(base),'next');
  assert.equal(attractStep({...base,sinceSwitchMs:5000}),'keep');
  assert.equal(attractStep({...base,sinceSwitchMs:15000}),'next');
  assert.equal(attractStep({...base,idleMs:30000}),'none');
  assert.equal(attractStep({...base,live:true}),'none');
  assert.equal(attractStep({...base,lesson:true}),'none');
  assert.equal(attractStep({...base,clipsReady:false}),'none');
});

test('the add-on is loaded after the app and never starts the camera',async()=>{
  const html=await readFile(new URL('../public/index.html',import.meta.url),'utf8');
  assert.ok(html.indexOf('src/app.js')<html.indexOf('src/addons/addons.js'));
  const source=await readFile(new URL('../public/src/addons/addons.js',import.meta.url),'utf8');
  assert.doesNotMatch(source,/getUserMedia|startCamera|prepareTracking|calibrateTracking|startTracking/);
});

import {MOVES,matchMovement,newCard,BingoCard,clock} from '../public/src/addons/bingo-logic.js';
import {JOINTS} from '../public/src/motion/movement-insight.js';

test('every bingo square is a movement the tracker can actually report, in English and French',()=>{
  const names={en:new Set(),fr:new Set()};
  const collect=moves=>{for(const m of Object.values(moves)){if(m?.name){names.en.add(m.name.en);names.fr.add(m.name.fr);}}};
  for(const joint of JOINTS)collect(joint.moves);
  for(const m of MOVES){
    assert.ok(names.en.has(m.en),`tracker has no movement called "${m.en}"`);
    assert.ok(names.fr.has(m.fr),`tracker has no movement called "${m.fr}"`);
    assert.ok(m.hint.en&&m.hint.fr,`${m.id} needs a hint in both languages`);
    assert.equal(matchMovement(`Doing it · ${m.en}`),m.id);assert.equal(matchMovement(`Le faire · ${m.fr}`),m.id);
  }
  assert.equal(matchMovement('Leaning · Something else'),null);assert.equal(matchMovement(undefined),null);
});

test('a new card has nine different movements, mostly big joints with a few hand movements',()=>{
  let seed=1;const random=()=>(seed=(seed*16807)%2147483647)/2147483647;
  for(let k=0;k<50;k++){
    const card=newCard(random);assert.equal(card.length,9);assert.equal(new Set(card).size,9);
    const hands=card.filter(id=>MOVES.find(m=>m.id===id).group==='hand').length;assert.ok(hands===3||hands===4,`${hands} hand squares`);
  }
});

test('bingo marks squares once, spots lines and a full card',()=>{
  const ids=MOVES.slice(0,9).map(m=>m.id),card=new BingoCard(ids);
  assert.deepEqual(card.mark('not-on-card'),{hit:false});
  let r=card.mark(ids[0],1000);assert.ok(r.hit&&!r.newLine);
  assert.equal(card.mark(ids[0],1100).hit,false,'already found');
  card.mark(ids[1],2000);r=card.mark(ids[2],3000);assert.ok(r.newLine,'top row');
  for(const i of [3,4,5,6,7])r=card.mark(ids[i],4000);assert.ok(!r.complete);
  r=card.mark(ids[8],61000);assert.ok(r.complete);assert.equal(card.count,9);assert.equal(clock(card.elapsed()),'1:00');
});
