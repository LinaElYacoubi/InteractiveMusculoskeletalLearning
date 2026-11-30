import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Object3D,Bone,Vector3,Quaternion} from '../public/vendor/three/three.module.js';
import {JOINTS,MovementTracker,measureJoint,limbPlane,partsForMovements,inLanguage} from '../public/src/motion/movement-insight.js';

async function loadRig(){
  const file=await readFile(new URL('../public/assets/INNOVA-Musculoskeletal-Rig.glb',import.meta.url));
  const data=JSON.parse(file.toString('utf8',20,20+file.readUInt32LE(12))),joints=new Set(data.skins[0].joints);
  const objects=data.nodes.map((node,index)=>{
    const object=joints.has(index)?new Bone():new Object3D();object.name=node.name||String(index);object.userData={...(node.extras||{})};
    if(node.translation)object.position.fromArray(node.translation);if(node.rotation)object.quaternion.fromArray(node.rotation);if(node.scale)object.scale.fromArray(node.scale);return object;
  });
  data.nodes.forEach((node,index)=>{for(const child of node.children||[])objects[index].add(objects[child]);});
  const model=new Object3D();for(const index of data.scenes[data.scene||0].nodes)model.add(objects[index]);model.updateMatrixWorld(true);
  const bones=new Map(),rest=new Map();for(const index of joints){const bone=objects[index];bones.set(bone.name,bone);rest.set(bone.name,{quaternion:bone.quaternion.clone(),position:bone.position.clone()});}
  const parts=data.nodes.map((node,index)=>node.mesh!==undefined&&['bones','muscles'].includes(node.extras?.tissue)?objects[index]:null).filter(Boolean);
  return {model,bones,parts,rest,data,objects,file};
}
const nameOf=part=>String(part.userData.anatomy_name||part.name).replace(/\| mirrored left/i,'').replace(/\.([rl])\.?$/i,'').trim().toLowerCase();

// Steps the tracker through a bone rotation and returns what it reports at the end.
function animate(tracker,rig,boneName,axis,totalRadians,seconds=.6,fps=60){
  const bone=rig.bones.get(boneName),step=new Quaternion().setFromAxisAngle(axis,totalRadians/(seconds*fps));let now=1000,result=[];
  tracker.update(rig.bones,1/fps,now);
  for(let i=0;i<seconds*fps;i++){bone.quaternion.multiply(step);rig.model.updateMatrixWorld(true);now+=1000/fps;result=tracker.update(rig.bones,1/fps,now);}
  return {result,now};
}

test('every joint the tracker measures exists in the rig, and the rest pose is close to neutral',async()=>{
  const rig=await loadRig();
  for(const joint of JOINTS){
    const m=measureJoint(joint,rig.bones,rig.rest);assert.ok(m,`${joint.id} could not be measured`);
    if(joint.kind!=='ball'&&joint.kind!=='local')assert.ok(m.angle<40,`${joint.id} rest angle ${m.angle.toFixed(1)} should be near straight`);
  }
});

test('a still rig reports no movement',async()=>{
  const rig=await loadRig(),tracker=new MovementTracker();let now=0,result;
  for(let i=0;i<60;i++){now+=16;result=tracker.update(rig.bones,1/60,now);}
  assert.deepEqual(result,[]);
});

test('bending the right elbow is reported as right elbow flexion with the elbow flexors and arm bones',async()=>{
  const rig=await loadRig(),tracker=new MovementTracker();
  const {result}=animate(tracker,rig,'forearm.R',new Vector3(1,0,0),Math.PI/2);
  assert.equal(result[0]?.id,'elbow.R');assert.equal(result[0].movement.en,'Elbow flexion');assert.equal(result[0].movement.fr,'Flexion du coude');assert.equal(result[0].label.fr,'Coude droit');
  assert.ok(!result.some(r=>r.side==='L'),'left side must not light up');
  const labels=result[0].muscles.map(m=>m.label);
  assert.ok(labels.includes('Biceps brachii')&&labels.includes('Brachialis'));
  const highlighted=partsForMovements([result[0]],rig.parts,nameOf),names=[...highlighted].map(([part,kind])=>`${kind}:${nameOf(part)}:${part.userData.anatomical_side}`);
  for(const expected of ['bone:humerus:R','bone:radius:R','bone:ulna:R','muscle:brachialis muscle:R','muscle:long head of biceps brachii:R','muscle:short head of biceps brachii:R','muscle:brachioradialis muscle:R'])
    assert.ok(names.includes(expected),`${expected} should be highlighted; got ${names.join(', ')}`);
  assert.ok(!names.some(n=>n.includes('coracobrachialis')),'coracobrachialis is a shoulder muscle and must not match brachialis');
  assert.ok(names.every(n=>n.endsWith(':R')));
});

test('straightening is reported as extension, and highlighting clears after the movement stops',async()=>{
  const rig=await loadRig(),tracker=new MovementTracker({hold:500});
  animate(tracker,rig,'forearm.R',new Vector3(1,0,0),Math.PI/2);
  const {result,now}=animate(tracker,rig,'forearm.R',new Vector3(1,0,0),-Math.PI/2);
  assert.equal(result[0]?.movement.en,'Elbow extension');
  assert.ok(result[0].muscles.some(m=>m.label==='Triceps brachii'));
  let later=now,after;for(let i=0;i<60;i++){later+=16;after=tracker.update(rig.bones,1/60,later);}
  assert.deepEqual(after,[]);
});

test('an instant pose jump, such as a clip restarting, is not reported as movement',async()=>{
  const rig=await loadRig(),tracker=new MovementTracker();let now=0;
  tracker.update(rig.bones,1/60,now);
  rig.bones.get('shin.R').quaternion.multiply(new Quaternion().setFromAxisAngle(new Vector3(1,0,0),1.4));rig.model.updateMatrixWorld(true);
  let result=[];for(let i=0;i<10;i++){now+=16;result=tracker.update(rig.bones,1/60,now);}
  assert.deepEqual(result,[]);
});

test('every listed muscle and bone matches at least one part of the model on each side',async()=>{
  const rig=await loadRig();
  for(const joint of JOINTS)for(const entry of [...joint.bones,...Object.values(joint.moves).flatMap(m=>m.muscles)]){
    const found=rig.parts.some(part=>(!joint.side||part.userData.anatomical_side===joint.side)&&entry.match.test(nameOf(part)));
    assert.ok(found,`${entry.label} has no matching part for ${joint.id}`);
  }
});

test('limb plane uses anatomical sides: right is toward -X, anterior is +Z',()=>{
  assert.equal(limbPlane(new Vector3(0,0,1),'R'),'forward');
  assert.equal(limbPlane(new Vector3(-1,0,0),'R'),'sideways');
  assert.equal(limbPlane(new Vector3(1,0,0),'L'),'sideways');
  assert.equal(limbPlane(new Vector3(0,0,-1),'L'),'backward');
});

test('every joint, movement, muscle and bone has English and French text',()=>{
  for(const joint of JOINTS){
    for(const lang of ['en','fr'])assert.ok(inLanguage(joint.label,lang).trim(),`${joint.id} label ${lang}`);
    for(const move of Object.values(joint.moves)){
      for(const lang of ['en','fr'])assert.ok(inLanguage(move.name,lang).trim(),`${joint.id} move ${lang}`);
      for(const entry of [...move.muscles,...joint.bones])assert.ok(entry.label&&entry.fr,`${entry.label} needs French`);
    }
  }
  assert.equal(inLanguage({label:'Femur',fr:'Fémur'},'fr'),'Fémur');
});

// Samples a glTF clip (linear keyframes) onto the rig at time t.
function readAccessor({data,file},index){
  const accessor=data.accessors[index],view=data.bufferViews[accessor.bufferView],size={SCALAR:1,VEC3:3,VEC4:4}[accessor.type];
  const start=20+file.readUInt32LE(12)+8+(view.byteOffset||0)+(accessor.byteOffset||0);
  return Array.from({length:accessor.count*size},(_,i)=>file.readFloatLE(start+i*4));
}
function clipPlayer(rig,name){
  const clip=rig.data.animations.find(a=>a.name===name);assert.ok(clip,`${name} missing`);
  const tracks=clip.channels.filter(c=>c.target.path==='rotation').map(c=>({bone:rig.objects[c.target.node],times:readAccessor(rig,clip.samplers[c.sampler].input),values:readAccessor(rig,clip.samplers[c.sampler].output)}));
  const duration=Math.max(...tracks.map(track=>track.times.at(-1)));
  const a=new Quaternion(),b=new Quaternion();
  return {duration,at(t){
    for(const {bone,times,values} of tracks){
      let k=times.findIndex(time=>time>=t);if(k<=0){bone.quaternion.fromArray(values,Math.max(0,k)*4);continue;}
      const f=(t-times[k-1])/(times[k]-times[k-1]);a.fromArray(values,(k-1)*4);b.fromArray(values,k*4);bone.quaternion.slerpQuaternions(a,b,f);
    }
    rig.model.updateMatrixWorld(true);
  }};
}
// Plays a clip at 60 fps and collects every movement reported along the way.
function playClip(rig,name){
  const tracker=new MovementTracker(),player=clipPlayer(rig,name),seen=new Map();
  for(let i=0,t=0;t<=player.duration;i++,t=i/60){player.at(t);for(const item of tracker.update(rig.bones,1/60,1000+i*1000/60,null,rig.rest))seen.set(`${item.label.en}: ${item.movement.en}`,item);}
  return seen;
}
const HAND_CLIPS={
  Wrist_Flexion_R:['Right wrist: Wrist flexion','Right wrist: Wrist extension'],
  Wrist_Deviation_R:['Right wrist: Ulnar deviation','Right wrist: Radial deviation'],
  Hand_OpenClose_R:['Right fingers: Finger flexion','Right fingers: Finger extension','Right thumb: Thumb opposition'],
  Finger_Spread_R:['Right fingers: Finger abduction','Right fingers: Finger adduction'],
  Thumb_Opposition_R:['Right thumb: Thumb opposition','Right thumb: Thumb reposition'],
  Index_Pointing_R:['Right fingers (middle, ring, little): Finger flexion'],
  Pinch_Grip_R:['Right fingers (index): Finger flexion','Right thumb: Thumb opposition'],
};
for(const [clip,expected] of Object.entries(HAND_CLIPS)){
  test(`hand clip ${clip} is explained: ${expected.join('; ')}`,async()=>{
    const rig=await loadRig();if(!rig.data.animations.some(a=>a.name===clip))return;
    const seen=playClip(rig,clip),names=[...seen.keys()];
    for(const name of expected)assert.ok(names.includes(name),`expected "${name}"; got ${names.join(' | ')}`);
    assert.ok(names.every(name=>!name.startsWith('Left')),'only the right hand moves');
  });
}
test('hand movements highlight the right forearm and hand structures',async()=>{
  const rig=await loadRig();if(!rig.data.animations.some(a=>a.name==='Hand_OpenClose_R'))return;
  const item=playClip(rig,'Hand_OpenClose_R').get('Right fingers: Finger flexion');
  const names=[...partsForMovements([item],rig.parts,nameOf)].map(([part,kind])=>`${kind}:${nameOf(part)}`);
  for(const expected of ['muscle:flexor digitorum profundus','muscle:flexor digitorum superficialis humeral head','bone:2nd metacarpal bone','bone:distal phalanx of 3d finger'])
    assert.ok(names.includes(expected),`${expected} missing; got ${names.slice(0,30).join(', ')}`);
  assert.ok(!names.some(n=>/foot|hallucis/.test(n)),'foot muscles must not match hand names');
});
