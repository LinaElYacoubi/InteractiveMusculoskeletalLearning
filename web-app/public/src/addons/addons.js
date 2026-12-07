// Movement Atlas add-ons: exercise coach card and showcase (attract) mode.
// Self-contained: it only reads the page the app already renders and clicks the app's own controls.
// It does not import or change the viewer, tracker or lesson code. Loaded by one <script> in index.html.
import {getLanguage,onLanguageChange} from '../i18n/i18n.js';
import {parseAngle,referenceFor,RepCounter,REFERENCE_NOTE,attractStep} from './coach-logic.js';
import {MOVES,matchMovement,newCard,BingoCard,moveById,clock} from './bingo-logic.js';

const TEXT={
  title:{en:'EXERCISE COACH',fr:'ENTRAÎNEUR'},
  empty:{en:'Bend an elbow or knee, or raise an arm, to start counting.',fr:'Pliez un coude ou un genou, ou levez un bras, pour commencer le décompte.'},
  reps:{en:'Repetitions',fr:'Répétitions'},
  best:{en:'Best',fr:'Meilleur'},
  now:{en:'Now',fr:'Actuel'},
  typical:{en:'Typical {max}°',fr:'Typique {max}°'},
  reset:{en:'Reset',fr:'Réinitialiser'},
  resetLabel:{en:'Reset repetitions and best range',fr:'Réinitialiser les répétitions et la meilleure amplitude'},
  hide:{en:'Hide coach',fr:'Masquer l’entraîneur'},
  show:{en:'Coach',fr:'Entraîneur'},
  rep:{en:'Rep {n}!',fr:'Répétition {n} !'},
  tabCoach:{en:'Coach',fr:'Entraîneur'},
  tabBingo:{en:'Bingo',fr:'Bingo'},
  bingoTitle:{en:'MOVEMENT BINGO',fr:'BINGO DU MOUVEMENT'},
  bingoLive:{en:'Do these movements in front of the camera. Tap a square for a hint.',fr:'Faites ces mouvements devant la caméra. Touchez une case pour un indice.'},
  bingoOff:{en:'To play, start live anatomy in the Movement lab. Only your own movement counts, not demonstrations.',fr:'Pour jouer, lancez l’anatomie en direct dans le Laboratoire du mouvement. Seuls vos propres mouvements comptent, pas les démonstrations.'},
  found:{en:'{n} / 9 found',fr:'{n} / 9 trouvés'},
  newCard:{en:'New card',fr:'Nouvelle carte'},
  line:{en:'BINGO! A full line.',fr:'BINGO ! Une ligne complète.'},
  full:{en:'Card complete in {time}!',fr:'Carte complète en {time} !'},
  foundOne:{en:'Found: {name}',fr:'Trouvé : {name}'},
  attract:{en:'Showcase mode · touch the screen to explore',fr:'Mode vitrine · touchez l’écran pour explorer'},
  attractOn:{en:'Showcase mode on: demonstrations cycle after 90 s without input (Shift+A to turn off)',fr:'Mode vitrine activé : les démonstrations défilent après 90 s sans action (Maj+A pour désactiver)'},
  attractOff:{en:'Showcase mode off',fr:'Mode vitrine désactivé'},
};
const tr=(key,vars={})=>{const entry=TEXT[key],s=entry[getLanguage()]??entry.en;return s.replace(/\{(\w+)\}/g,(m,k)=>k in vars?String(vars[k]):m);};
const $=id=>document.getElementById(id);
const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;};

const CSS=`
.addon-coach{position:absolute;right:16px;top:64px;width:min(250px,calc(100% - 32px));background:#fffffff2;border:1px solid var(--line,#e7e8e9);border-radius:6px;box-shadow:0 4px 20px #31101c0f;padding:12px 14px;z-index:3;font-size:12px;color:var(--ink,#242629)}
.addon-coach[hidden]{display:none}
.addon-coach .ac-head{display:flex;justify-content:space-between;align-items:center;gap:8px}
.addon-coach .ac-eyebrow{font-size:9px;letter-spacing:1.5px;font-weight:700;color:var(--wine,#8f1538)}
.addon-coach .ac-x{border:0;background:none;color:var(--muted,#74787d);font-size:16px;line-height:1;cursor:pointer;min-width:28px;min-height:28px}
.addon-coach .ac-empty{color:var(--muted,#74787d);margin:8px 0 2px;line-height:1.4}
.addon-coach .ac-joint{border-top:1px solid #f0eeee;padding-top:9px;margin-top:9px}
.addon-coach .ac-joint:first-of-type{border-top:0;margin-top:6px;padding-top:2px}
.addon-coach .ac-name{display:flex;justify-content:space-between;align-items:baseline;gap:8px}
.addon-coach .ac-name strong{font-size:13px;font-weight:600}
.addon-coach .ac-reps{font-size:22px;font-weight:700;color:var(--wine,#8f1538);font-variant-numeric:tabular-nums;line-height:1}
.addon-coach .ac-reps small{display:block;font-size:9px;font-weight:600;color:var(--muted,#74787d);letter-spacing:.5px;text-align:right}
.addon-coach .ac-gauge{position:relative;height:10px;border-radius:5px;background:#f1eff0;margin:8px 0 4px;overflow:hidden}
.addon-coach .ac-best{position:absolute;inset:0 auto 0 0;background:#f3c7d2}
.addon-coach .ac-now{position:absolute;top:0;bottom:0;width:3px;margin-left:-1.5px;background:var(--wine,#8f1538);transition:left .12s linear}
.addon-coach .ac-scale{display:flex;justify-content:space-between;color:var(--muted,#74787d);font-size:10.5px;font-variant-numeric:tabular-nums}
.addon-coach .ac-foot{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:10px}
.addon-coach .ac-note{font-size:9.5px;color:var(--muted,#74787d);line-height:1.35;margin:8px 0 0}
.addon-coach .ac-reset{border:1px solid var(--line,#e7e8e9);background:#fff;border-radius:4px;padding:5px 10px;font:inherit;font-size:11px;cursor:pointer;min-height:30px}
.addon-coach .ac-reset:focus-visible,.addon-coach .ac-x:focus-visible,.addon-coach-open:focus-visible{outline:2px solid var(--wine,#8f1538);outline-offset:2px}
.addon-coach .ac-pop{animation:acpop .5s ease}
@keyframes acpop{0%{transform:scale(1)}40%{transform:scale(1.35)}100%{transform:scale(1)}}
.addon-coach-open{position:absolute;right:16px;top:64px;z-index:3;border:1px solid var(--line,#e7e8e9);background:#fff;border-radius:4px;padding:6px 10px;font-size:11px;letter-spacing:1px;font-weight:700;color:var(--wine,#8f1538);cursor:pointer;min-height:30px}
.addon-attract{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:50;background:var(--wine,#8f1538);color:#fff;border-radius:999px;padding:10px 18px;font-size:14px;font-weight:600;box-shadow:0 6px 24px #31101c40;pointer-events:none;animation:acbreath 2.4s ease-in-out infinite}
.addon-attract[hidden]{display:none}
@keyframes acbreath{50%{opacity:.75}}

.addon-coach.bingo{width:min(320px,calc(100% - 32px))}
.addon-coach .ac-tabs{display:flex;gap:2px;background:#f4f2f3;border-radius:5px;padding:2px}
.addon-coach .ac-tab{border:0;background:none;border-radius:4px;padding:4px 10px;font:inherit;font-size:11px;font-weight:600;color:var(--muted,#74787d);cursor:pointer;min-height:28px}
.addon-coach .ac-tab[aria-selected=true]{background:#fff;color:var(--wine,#8f1538);box-shadow:0 1px 3px #0001}
.addon-coach .ac-tab:focus-visible{outline:2px solid var(--wine,#8f1538);outline-offset:1px}
.addon-coach .bg-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px;margin:10px 0 8px}
.addon-coach .bg-tile{position:relative;border:1px solid #eadfe3;background:#fff;border-radius:5px;min-height:58px;padding:6px 4px;font:inherit;font-size:10.5px;line-height:1.2;font-weight:600;color:var(--ink,#242629);cursor:pointer;text-align:center;hyphens:auto;overflow-wrap:anywhere}
.addon-coach .bg-tile.hand::after{content:'✋';position:absolute;top:2px;right:4px;font-size:9px;opacity:.55}
.addon-coach .bg-tile.found{background:var(--wine,#8f1538);border-color:var(--wine,#8f1538);color:#fff}
.addon-coach .bg-tile.found::before{content:'✓';display:block;font-size:14px;line-height:1;margin-bottom:2px}
.addon-coach .bg-tile.fresh{animation:acpop .6s ease}
.addon-coach .bg-tile:focus-visible{outline:2px solid var(--wine,#8f1538);outline-offset:1px}
.addon-coach .bg-status{color:var(--muted,#74787d);line-height:1.4;margin:8px 0 0;min-height:2.8em}
.addon-coach .bg-status.go{color:var(--ink,#242629)}
.addon-coach .bg-hint{background:#fbf3f5;border-radius:4px;padding:6px 8px;line-height:1.35;margin:0 0 8px}
.addon-coach .bg-count{font-weight:700;color:var(--wine,#8f1538);font-variant-numeric:tabular-nums}
.addon-bingo-banner{position:fixed;left:50%;top:22%;transform:translateX(-50%);z-index:60;background:var(--wine,#8f1538);color:#fff;border-radius:10px;padding:16px 26px;font-size:clamp(20px,2.4vw,34px);font-weight:700;box-shadow:0 10px 40px #31101c55;pointer-events:none;animation:acbanner 2.6s ease forwards;text-align:center}
@keyframes acbanner{0%{opacity:0;transform:translate(-50%,10px) scale(.9)}12%{opacity:1;transform:translate(-50%,0) scale(1)}80%{opacity:1}100%{opacity:0}}
.addon-confetti{position:fixed;top:-12px;width:9px;height:14px;z-index:59;pointer-events:none;animation:acfall linear forwards}
@keyframes acfall{to{transform:translateY(105vh) rotate(720deg)}}
@media (prefers-reduced-motion:reduce){.addon-confetti{display:none}.addon-bingo-banner,.addon-coach .bg-tile.fresh{animation:none}}
@media (max-width:760px){.addon-coach,.addon-coach-open{display:none}}
@media (prefers-reduced-motion:reduce){.addon-coach .ac-pop,.addon-attract{animation:none}.addon-coach .ac-now{transition:none}}
`;

function start(){
  const insight=$('motionInsight'),list=$('insightList');
  if(!insight||!list)return; // app markup changed: do nothing rather than break the page
  const style=el('style');style.textContent=CSS;document.head.append(style);

  /* ---------- exercise coach ---------- */
  const card=el('section','addon-coach');card.setAttribute('aria-label','Exercise coach');
  const open=el('button','addon-coach-open');open.type='button';open.hidden=true;
  insight.parentElement.append(card,open);
  let dismissed=false;try{dismissed=localStorage.getItem('atlas-addon-coach-hidden')==='1';}catch{}
  const joints=new Map(); // id -> {counter, name, movement, ref, lastSeen}
  const lessonActive=()=>document.querySelector('[data-workspace="lesson"]')?.getAttribute('aria-pressed')==='true';
  const insightShown=()=>getComputedStyle(insight).display!=='none'&&!insight.hidden;

  function read(){
    const now=performance.now();
    for(const item of list.querySelectorAll('.insight-item[data-joint]')){
      bingoSee(item);
      const id=item.dataset.joint,angleText=item.querySelector('.insight-angle')?.textContent,movement=item.querySelector('.insight-move')?.textContent||'';
      const ref=referenceFor(id,movement),angle=parseAngle(angleText);
      if(!ref||angle===null)continue;
      let j=joints.get(id);
      if(!j){j={counter:new RepCounter({amplitude:30}),pop:false};joints.set(id,j);}
      j.name=item.querySelector('header strong')?.textContent||id;j.ref=ref;j.lastSeen=now;
      if(j.counter.push(angle))j.pop=true;
    }
    render();
  }
  // The card is built once; numbers update in place so focus and screen readers are not disturbed.
  const head=el('div','ac-head'),eyebrow=el('span','ac-eyebrow'),x=el('button','ac-x','×');x.type='button';
  const tabs=el('div','ac-tabs'),tabCoach=el('button','ac-tab'),tabBingo=el('button','ac-tab');tabs.setAttribute('role','tablist');
  for(const b of [tabCoach,tabBingo]){b.type='button';b.setAttribute('role','tab');tabs.append(b);}
  const headLeft=el('div');headLeft.style.cssText='display:flex;flex-direction:column;gap:6px';headLeft.append(eyebrow,tabs);head.append(headLeft,x);
  let view='coach';try{if(localStorage.getItem('atlas-addon-view')==='bingo')view='bingo';}catch{}
  const setView=v=>{view=v;try{localStorage.setItem('atlas-addon-view',v);}catch{}render();};
  tabCoach.addEventListener('click',()=>setView('coach'));tabBingo.addEventListener('click',()=>setView('bingo'));
  const empty=el('p','ac-empty'),body=el('div'),foot=el('div','ac-foot'),reset=el('button','ac-reset'),note=el('p','ac-note');reset.type='button';foot.append(reset);
  const coachPane=el('div');coachPane.append(empty,body,foot,note);
  // Movement Bingo pane
  const bingoPane=el('div'),bStatus=el('p','bg-status'),grid=el('div','bg-grid'),bHint=el('p','bg-hint'),bFoot=el('div','ac-foot'),bCount=el('span','bg-count'),bNew=el('button','ac-reset');
  bNew.type='button';bHint.hidden=true;bFoot.append(bCount,bNew);bingoPane.append(bStatus,grid,bHint,bFoot);
  grid.setAttribute('role','group');
  card.append(head,coachPane,bingoPane);
  let bingo=new BingoCard(newCard()),fresh=-1,hintId=null;
  const tiles=[];
  function buildGrid(){grid.replaceChildren();tiles.length=0;
    bingo.ids.forEach((id,i)=>{const m=moveById(id),b=el('button','bg-tile'+(m.group==='hand'?' hand':''));b.type='button';
      b.addEventListener('click',()=>{hintId=hintId===id?null:id;render();});tiles[i]=b;grid.append(b);});}
  buildGrid();
  bNew.addEventListener('click',()=>{bingo=new BingoCard(newCard());fresh=-1;hintId=null;buildGrid();render();});
  const isLive=()=>document.getElementById('modeBadge')?.classList.contains('live')||false;
  function banner(text,confetti){
    const b=el('div','addon-bingo-banner',text);b.setAttribute('role','status');document.body.append(b);setTimeout(()=>b.remove(),2700);
    if(!confetti||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    const colours=['#8f1538','#b62749','#f3c7d2','#ffb81c','#ffffff','#5b8def'];
    for(let i=0;i<90;i++){const c=el('div','addon-confetti');c.style.left=Math.random()*100+'vw';c.style.background=colours[i%colours.length];
      c.style.animationDuration=(2.2+Math.random()*1.8)+'s';c.style.animationDelay=(Math.random()*.6)+'s';c.style.borderRadius=Math.random()<.4?'50%':'2px';
      document.body.append(c);setTimeout(()=>c.remove(),4800);}
  }
  function bingoSee(item){
    if(!isLive())return;
    const id=matchMovement(item.querySelector('.insight-move')?.textContent);if(!id)return;
    const r=bingo.mark(id);if(!r.hit)return;
    fresh=r.index;const m=moveById(id),lang=getLanguage();
    if(r.complete)banner(tr('full',{time:clock(bingo.elapsed())}),true);
    else if(r.newLine)banner(tr('line'),false);
    else toastSmall(tr('foundOne',{name:m[lang]}));
  }
  function toastSmall(message){const t=el('div','addon-attract',message);t.style.animation='none';t.setAttribute('role','status');document.body.append(t);setTimeout(()=>t.remove(),1800);}
  x.addEventListener('click',()=>{dismissed=true;try{localStorage.setItem('atlas-addon-coach-hidden','1');}catch{}render();open.focus();});
  reset.addEventListener('click',()=>{joints.clear();body.replaceChildren();render();});
  function jointBox(j){
    if(j.dom)return j.dom;
    const box=el('div','ac-joint'),name=el('div','ac-name'),label=el('div'),strong=el('strong'),move=el('div','ac-scale'),reps=el('div','ac-reps'),count=el('span'),small=el('small');
    reps.append(count,small);label.append(strong,move);name.append(label,reps);
    const gauge=el('div','ac-gauge'),best=el('div','ac-best'),now=el('div','ac-now');gauge.setAttribute('role','img');gauge.append(best,now);
    const scale=el('div','ac-scale'),sNow=el('span'),sBest=el('span'),sTyp=el('span');scale.append(sNow,sBest,sTyp);
    box.append(name,gauge,scale);j.dom={box,strong,move,reps,count,small,gauge,best,now,sNow,sBest,sTyp};return j.dom;
  }
  function render(){
    const visible=!dismissed&&!lessonActive()&&insightShown();
    card.hidden=!visible;open.hidden=!(dismissed&&!lessonActive()&&insightShown());
    open.textContent=tr('show');
    if(!visible)return;
    const lang=getLanguage();
    tabCoach.textContent=tr('tabCoach');tabBingo.textContent=tr('tabBingo');
    tabCoach.setAttribute('aria-selected',String(view==='coach'));tabBingo.setAttribute('aria-selected',String(view==='bingo'));
    coachPane.hidden=view!=='coach';bingoPane.hidden=view!=='bingo';card.classList.toggle('bingo',view==='bingo');
    if(view==='bingo'){
      eyebrow.textContent=tr('bingoTitle');x.setAttribute('aria-label',tr('hide'));x.title=tr('hide');
      const live=isLive();bStatus.textContent=live?tr('bingoLive'):tr('bingoOff');bStatus.classList.toggle('go',live);
      bingo.ids.forEach((id,i)=>{const m=moveById(id),t=tiles[i],got=bingo.found.has(i);t.textContent=m[lang];t.classList.toggle('found',got);
        t.setAttribute('aria-pressed',String(got));t.setAttribute('aria-label',`${m[lang]}${got?' ✓':''}`);
        if(i===fresh){t.classList.remove('fresh');void t.offsetWidth;t.classList.add('fresh');}});
      fresh=-1;
      const hm=hintId&&moveById(hintId);bHint.hidden=!hm;if(hm)bHint.textContent=`${hm[lang]}${lang==='fr'?'\u00a0:':':'} ${hm.hint[lang]}`;
      bCount.textContent=tr('found',{n:bingo.count})+(bingo.startedAt!==null?` · ${clock(bingo.elapsed())}`:'');bNew.textContent=tr('newCard');
      grid.setAttribute('aria-label',tr('bingoTitle'));
      return;
    }
    eyebrow.textContent=tr('title');x.setAttribute('aria-label',tr('hide'));x.title=tr('hide');
    reset.textContent=tr('reset');reset.setAttribute('aria-label',tr('resetLabel'));note.textContent=REFERENCE_NOTE[lang];
    // most recently active joints first, at most two
    const shown=[...joints.values()].sort((a,b)=>b.lastSeen-a.lastSeen).slice(0,2);
    empty.textContent=tr('empty');empty.hidden=shown.length>0;foot.hidden=!shown.length;
    const boxes=shown.map(jointBox);
    if(boxes.some((d,i)=>body.children[i]!==d.box)||body.children.length!==boxes.length)body.replaceChildren(...boxes.map(d=>d.box));
    for(const j of shown){
      const c=j.counter,max=j.ref.max,d=j.dom,pct=v=>`${Math.max(0,Math.min(100,v/max*100))}%`,cur=Math.round(c.current??0),best=Math.round(c.best);
      d.strong.textContent=j.name;d.move.textContent=j.ref.movement[lang];d.count.textContent=String(c.reps);d.small.textContent=tr('reps');
      if(j.pop){d.reps.classList.remove('ac-pop');void d.reps.offsetWidth;d.reps.classList.add('ac-pop');j.pop=false;}
      d.best.style.width=pct(c.best);d.now.style.left=pct(c.current??0);
      d.sNow.textContent=`${tr('now')} ${cur}°`;d.sBest.textContent=`${tr('best')} ${best}°`;d.sTyp.textContent=tr('typical',{max});
      d.gauge.setAttribute('aria-label',`${tr('now')} ${cur}°, ${tr('best')} ${best}°, ${tr('typical',{max})}`);
    }
  }
  open.addEventListener('click',()=>{dismissed=false;try{localStorage.removeItem('atlas-addon-coach-hidden');}catch{}render();});
  let queued=false;
  new MutationObserver(()=>{if(!queued){queued=true;requestAnimationFrame(()=>{queued=false;read();});}}).observe(list,{childList:true,subtree:true,characterData:true});
  // the lesson tab, workspace and layout can change without the list changing
  new MutationObserver(()=>render()).observe(document.querySelector('nav.workspace-tabs')||document.body,{attributes:true,subtree:true,attributeFilter:['aria-pressed']});
  addEventListener('resize',render);onLanguageChange(()=>render());
  setInterval(()=>{if(view==='bingo'&&!card.hidden)render();},1000);
  render();

  /* ---------- showcase (attract) mode ---------- */
  let attract=new URLSearchParams(location.search).get('attract')==='1';
  try{if(localStorage.getItem('atlas-addon-attract')==='1')attract=true;}catch{}
  const badge=el('div','addon-attract');badge.hidden=true;badge.setAttribute('aria-hidden','true');document.body.append(badge);
  let lastInput=performance.now(),switchedAt=null,cycling=false;
  const wake=()=>{lastInput=performance.now();if(cycling){cycling=false;switchedAt=null;badge.hidden=true;}};
  for(const type of ['pointerdown','keydown','wheel','touchstart'])addEventListener(type,wake,{capture:true,passive:true});
  addEventListener('keydown',e=>{
    if(e.shiftKey&&(e.key==='A'||e.key==='a')&&!/^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName||'')){
      attract=!attract;try{localStorage.setItem('atlas-addon-attract',attract?'1':'0');}catch{}
      toast(attract?tr('attractOn'):tr('attractOff'));
    }});
  function toast(message){const t=el('div','addon-attract',message);t.style.animation='none';document.body.append(t);setTimeout(()=>t.remove(),3200);}
  setInterval(()=>{
    if(!attract){badge.hidden=true;return;}
    const clip=$('clipSelect'),play=$('playButton'),source=$('motionSource')?.textContent||'';
    const live=document.getElementById('modeBadge')?.classList.contains('live')||false;
    const clipsReady=Boolean(clip&&!clip.disabled&&clip.options.length>1&&play&&!play.disabled);
    const step=attractStep({idleMs:performance.now()-lastInput,live,lesson:lessonActive(),clipsReady,sinceSwitchMs:switchedAt===null?null:performance.now()-switchedAt});
    if(step==='none'){if(cycling){cycling=false;badge.hidden=true;}return;}
    cycling=true;badge.textContent=tr('attract');badge.hidden=false;
    if(step==='next'){
      // body demonstrations show the whole skeleton best; hand clips are used too, in order
      clip.selectedIndex=(clip.selectedIndex+1)%clip.options.length;
      clip.dispatchEvent(new Event('change',{bubbles:true}));
      if(play.textContent.trim()==='▶')play.click();
      switchedAt=performance.now();lastInput-=0; // stay idle
    }else if(play.textContent.trim()==='▶')play.click(); // keep the demonstration playing
    void source;
  },1000);
}

if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
