import {Quaternion,Vector3} from '../../vendor/three/three.module.js';

// Teaching associations between a joint movement and the structures involved.
// Labels are in English and Canadian French ({en,fr}); like the rest of the French, they have not yet been reviewed.
// Muscle lists are the main movers textbooks associate with each movement direction.
// They are NOT measured activity: lowering against gravity is often controlled by the opposite group.
const M={
  biceps:{label:'Biceps brachii',fr:'Biceps brachial',match:/biceps brachii/},
  brachialis:{label:'Brachialis',fr:'Muscle brachial',match:/\bbrachialis/},
  brachioradialis:{label:'Brachioradialis',fr:'Muscle brachio-radial',match:/brachioradialis/},
  triceps:{label:'Triceps brachii',fr:'Triceps brachial',match:/triceps brachii/},
  anconeus:{label:'Anconeus',fr:'Anconé',match:/anconeus/},
  deltoid:{label:'Deltoid',fr:'Deltoïde',match:/deltoid/},
  supraspinatus:{label:'Supraspinatus',fr:'Supra-épineux',match:/supraspinatus/},
  pecMajor:{label:'Pectoralis major',fr:'Grand pectoral',match:/pectoralis major/},
  coracobrachialis:{label:'Coracobrachialis',fr:'Coraco-brachial',match:/coracobrachialis/},
  latissimus:{label:'Latissimus dorsi',fr:'Grand dorsal',match:/latissimus/},
  teresMajor:{label:'Teres major',fr:'Grand rond',match:/teres major/},
  trapezius:{label:'Trapezius',fr:'Trapèze',match:/trapezius/},
  serratus:{label:'Serratus anterior',fr:'Dentelé antérieur',match:/serratus anterior/},
  iliopsoas:{label:'Iliopsoas (iliacus, psoas major)',fr:'Iliopsoas (iliaque, grand psoas)',match:/iliacus|psoas major/},
  rectusFemoris:{label:'Rectus femoris',fr:'Droit fémoral',match:/rectus femoris/},
  vasti:{label:'Vastus lateralis, medialis, intermedius',fr:'Vastes latéral, médial et intermédiaire',match:/vastus/},
  sartorius:{label:'Sartorius',fr:'Sartorius',match:/sartorius/},
  pectineus:{label:'Pectineus',fr:'Pectiné',match:/pectineus/},
  gluteusMax:{label:'Gluteus maximus',fr:'Grand fessier',match:/gluteus maximus/},
  gluteusMedMin:{label:'Gluteus medius & minimus',fr:'Moyen et petit fessiers',match:/gluteus medius|gluteus minimus/},
  adductors:{label:'Adductor longus, brevis, magnus',fr:'Long, court et grand adducteurs',match:/adductor (longus|brevis|magnus)/},
  gracilis:{label:'Gracilis',fr:'Gracile',match:/gracilis/},
  hamstrings:{label:'Hamstrings (biceps femoris, semitendinosus, semimembranosus)',fr:'Ischio-jambiers (biceps fémoral, semi-tendineux, semi-membraneux)',match:/biceps femoris|semitendinosus|semimembranosus/},
  gastrocnemius:{label:'Gastrocnemius',fr:'Gastrocnémien',match:/gastrocnemius/},
  popliteus:{label:'Popliteus',fr:'Poplité',match:/popliteus/},
};
const B={
  humerus:{label:'Humerus',fr:'Humérus',match:/humerus/},radius:{label:'Radius',fr:'Radius',match:/^radius/},ulna:{label:'Ulna',fr:'Ulna',match:/^ulna/},
  scapula:{label:'Scapula',fr:'Scapula',match:/scapula/},clavicle:{label:'Clavicle',fr:'Clavicule',match:/clavicle/},
  hipBone:{label:'Hip bone',fr:'Os coxal',match:/hip bone/},femur:{label:'Femur',fr:'Fémur',match:/femur/},tibia:{label:'Tibia',fr:'Tibia',match:/tibia(?!lis)/},patella:{label:'Patella',fr:'Patella',match:/patella/},
  lumbar:{label:'Lumbar vertebrae',fr:'Vertèbres lombaires',match:/lumbar vertebra/},thoracic:{label:'Thoracic vertebrae',fr:'Vertèbres thoraciques',match:/thoracic vertebra/},sacrum:{label:'Sacrum',fr:'Sacrum',match:/sacrum/},
};

const SHOULDER_MOVES={
  flexion:{name:{en:'Shoulder flexion',fr:'Flexion de l’épaule'},muscles:[M.deltoid,M.pecMajor,M.coracobrachialis,M.biceps]},
  extension:{name:{en:'Shoulder extension',fr:'Extension de l’épaule'},muscles:[M.latissimus,M.teresMajor,M.deltoid,M.triceps]},
  abduction:{name:{en:'Shoulder abduction',fr:'Abduction de l’épaule'},muscles:[M.deltoid,M.supraspinatus,M.trapezius,M.serratus]},
  adduction:{name:{en:'Shoulder adduction',fr:'Adduction de l’épaule'},muscles:[M.pecMajor,M.latissimus,M.teresMajor]},
};
const HIP_MOVES={
  flexion:{name:{en:'Hip flexion',fr:'Flexion de la hanche'},muscles:[M.iliopsoas,M.rectusFemoris,M.sartorius,M.pectineus]},
  extension:{name:{en:'Hip extension',fr:'Extension de la hanche'},muscles:[M.gluteusMax,M.hamstrings]},
  abduction:{name:{en:'Hip abduction',fr:'Abduction de la hanche'},muscles:[M.gluteusMedMin]},
  adduction:{name:{en:'Hip adduction',fr:'Adduction de la hanche'},muscles:[M.adductors,M.gracilis,M.pectineus]},
};
// Raising the limb in a plane, and lowering it back from that plane.
const RAISE={forward:'flexion',sideways:'abduction',backward:'extension'};
const LOWER={forward:'extension',sideways:'adduction',backward:'flexion'};
const RAISE_VERB={forward:{en:'Raising forward',fr:'Lever vers l’avant'},sideways:{en:'Raising sideways',fr:'Lever sur le côté'},backward:{en:'Raising backward',fr:'Lever vers l’arrière'}};

function side(def,s){return {...def,side:s,id:`${def.id}.${s}`,label:{en:`${s==='R'?'Right':'Left'} ${def.label}`,fr:`${def.fr} ${s==='R'?'droit':'gauch'}${s==='R'&&def.feminine?'e':s==='L'?'e':''}`},parent:def.parent&&`${def.parent}.${s}`,child:`${def.child}.${s}`};}
const ELBOW={id:'elbow',label:'elbow',fr:'Coude',feminine:false,kind:'hinge',parent:'upper_arm',child:'forearm',bones:[B.humerus,B.radius,B.ulna],
  moves:{increase:{name:{en:'Elbow flexion',fr:'Flexion du coude'},verb:{en:'Bending',fr:'Fléchir'},muscles:[M.biceps,M.brachialis,M.brachioradialis]},decrease:{name:{en:'Elbow extension',fr:'Extension du coude'},verb:{en:'Straightening',fr:'Tendre'},muscles:[M.triceps,M.anconeus]}}};
const KNEE={id:'knee',label:'knee',fr:'Genou',feminine:false,kind:'hinge',parent:'thigh',child:'shin',bones:[B.femur,B.tibia,B.patella],
  moves:{increase:{name:{en:'Knee flexion',fr:'Flexion du genou'},verb:{en:'Bending',fr:'Fléchir'},muscles:[M.hamstrings,M.gastrocnemius,M.popliteus]},decrease:{name:{en:'Knee extension',fr:'Extension du genou'},verb:{en:'Straightening',fr:'Tendre'},muscles:[M.rectusFemoris,M.vasti]}}};
const SHOULDER={id:'shoulder',label:'shoulder',fr:'Épaule',feminine:true,kind:'ball',child:'upper_arm',bones:[B.humerus,B.scapula,B.clavicle],moves:SHOULDER_MOVES};
const HIP={id:'hip',label:'hip',fr:'Hanche',feminine:true,kind:'ball',child:'thigh',bones:[B.hipBone,B.femur],moves:HIP_MOVES};

// ---- Wrist and hand -------------------------------------------------------------------------
// Hand bones are measured from their local rotation relative to the rest pose. In this rig, local +X bends
// the wrist and every finger joint toward the palm on both hands, and local Z tilts the hand or a finger
// sideways; which way Z points depends on the side the thumb is on, read from the rest pose.
const HM={
  fcr:{label:'Flexor carpi radialis',fr:'Fléchisseur radial du carpe',match:/flexor carpi radialis/},
  fcu:{label:'Flexor carpi ulnaris',fr:'Fléchisseur ulnaire du carpe',match:/flexor carpi ulnaris/},
  palmaris:{label:'Palmaris longus',fr:'Long palmaire',match:/palmaris longus/},
  ecr:{label:'Extensor carpi radialis longus & brevis',fr:'Long et court extenseurs radiaux du carpe',match:/extensor carpi radialis/},
  ecu:{label:'Extensor carpi ulnaris',fr:'Extenseur ulnaire du carpe',match:/extensor carpi ulnaris/},
  fds:{label:'Flexor digitorum superficialis',fr:'Fléchisseur superficiel des doigts',match:/flexor digitorum superficialis/},
  fdp:{label:'Flexor digitorum profundus',fr:'Fléchisseur profond des doigts',match:/flexor digitorum profundus/},
  lumbricals:{label:'Lumbricals',fr:'Lombricaux',match:/lumbrical of hand/},
  ed:{label:'Extensor digitorum',fr:'Extenseur des doigts',match:/^extensor digitorum\s*$/},
  ei:{label:'Extensor indicis',fr:'Extenseur de l’index',match:/extensor indicis/},
  edm:{label:'Extensor digiti minimi',fr:'Extenseur du petit doigt',match:/extensor digiti minimi/},
  dorsalInterossei:{label:'Dorsal interossei',fr:'Interosseux dorsaux',match:/dorsal interosseus of hand/},
  palmarInterossei:{label:'Palmar interossei',fr:'Interosseux palmaires',match:/palmar interosseus of hand/},
  adm:{label:'Abductor digiti minimi',fr:'Abducteur du petit doigt',match:/^abductor digiti minimi\s*$/},
  opponens:{label:'Opponens pollicis',fr:'Opposant du pouce',match:/opponens pollicis/},
  apb:{label:'Abductor pollicis brevis',fr:'Court abducteur du pouce',match:/abductor pollicis brevis/},
  fpb:{label:'Flexor pollicis brevis',fr:'Court fléchisseur du pouce',match:/flexor pollicis brevis/},
  fpl:{label:'Flexor pollicis longus',fr:'Long fléchisseur du pouce',match:/flexor pollicis longus/},
  adductorPollicis:{label:'Adductor pollicis',fr:'Adducteur du pouce',match:/adductor pollicis/},
  epl:{label:'Extensor pollicis longus & brevis',fr:'Long et court extenseurs du pouce',match:/extensor pollicis (longus|brevis)/},
  apl:{label:'Abductor pollicis longus',fr:'Long abducteur du pouce',match:/abductor pollicis longus/},
};
const HB={
  carpals:{label:'Carpal bones',fr:'Os du carpe',match:/scaphoid|lunate|triquetr|pisiform|capitate|hamate|trapezium|trapezoid/},
  radius:B.radius,
  metacarpals:{label:'Metacarpals',fr:'Métacarpiens',match:/(1st|2nd|3rd|4th|5th) metacarpal/},
  thumb:{label:'Thumb: 1st metacarpal, trapezium and phalanges',fr:'Pouce : 1er métacarpien, trapèze et phalanges',match:/1st metacarpal|trapezium|phalanx of 1st finger/},
  proximalPhalanges:{label:'Proximal phalanges',fr:'Phalanges proximales',match:/proximal phalanx of (2d|3rd|3d|4th|5th) finger/},
};
const FINGERS=[
  {n:2,en:'index',fr:'index',bones:{label:'Index finger phalanges',fr:'Phalanges de l’index',match:/phalanx of 2d finger/},extensor:HM.ei},
  {n:3,en:'middle',fr:'majeur',bones:{label:'Middle finger phalanges',fr:'Phalanges du majeur',match:/phalanx of (3d|3rd) finger/}},
  {n:4,en:'ring',fr:'annulaire',bones:{label:'Ring finger phalanges',fr:'Phalanges de l’annulaire',match:/phalanx of 4th finger/}},
  {n:5,en:'little',fr:'auriculaire',bones:{label:'Little finger phalanges',fr:'Phalanges de l’auriculaire',match:/phalanx of 5th finger/},extensor:HM.edm},
];
const sideWord=(s,fem,plural)=>s==='R'?(fem?'droite':'droit')+(plural?'s':''):'gauche'+(plural?'s':'');
const handJoints=s=>{
  const right=s==='R',en=right?'Right':'Left';
  return [
    {id:`wrist.${s}`,side:s,kind:'local',measure:'wristFlex',label:{en:`${en} wrist`,fr:`Poignet ${sideWord(s,false)}`},angle:'bend',threshold:18,bones:[HB.radius,HB.carpals],
      moves:{increase:{name:{en:'Wrist flexion',fr:'Flexion du poignet'},verb:{en:'Bending toward the palm',fr:'Fléchir vers la paume'},muscles:[HM.fcr,HM.fcu,HM.palmaris]},
             decrease:{name:{en:'Wrist extension',fr:'Extension du poignet'},verb:{en:'Bending back',fr:'Étendre vers l’arrière'},muscles:[HM.ecr,HM.ecu]}}},
    {id:`wristTilt.${s}`,side:s,kind:'local',measure:'wristTilt',label:{en:`${en} wrist`,fr:`Poignet ${sideWord(s,false)}`},angle:'bend',threshold:12,bones:[HB.radius,HB.carpals],
      moves:{increase:{name:{en:'Ulnar deviation',fr:'Inclinaison ulnaire'},verb:{en:'Tilting toward the little finger',fr:'Incliner vers l’auriculaire'},muscles:[HM.fcu,HM.ecu]},
             decrease:{name:{en:'Radial deviation',fr:'Inclinaison radiale'},verb:{en:'Tilting toward the thumb',fr:'Incliner vers le pouce'},muscles:[HM.fcr,HM.ecr,HM.apl]}}},
    ...FINGERS.map(f=>({id:`finger${f.n}.${s}`,side:s,kind:'local',measure:'fingerCurl',finger:f,group:'fingers',label:{en:`${en} fingers`,fr:`Doigts ${sideWord(s,false,true)}`},angle:null,threshold:40,
      bones:[HB.metacarpals,f.bones],
      moves:{increase:{name:{en:'Finger flexion',fr:'Flexion des doigts'},verb:{en:'Closing',fr:'Fermer'},muscles:[HM.fds,HM.fdp,HM.lumbricals]},
             decrease:{name:{en:'Finger extension',fr:'Extension des doigts'},verb:{en:'Opening',fr:'Ouvrir'},muscles:[HM.ed]}}})),
    {id:`spread.${s}`,side:s,kind:'local',measure:'spread',label:{en:`${en} fingers`,fr:`Doigts ${sideWord(s,false,true)}`},angle:null,threshold:8,bones:[HB.metacarpals,HB.proximalPhalanges],
      moves:{increase:{name:{en:'Finger abduction',fr:'Abduction des doigts'},verb:{en:'Spreading',fr:'Écarter'},muscles:[HM.dorsalInterossei,HM.adm]},
             decrease:{name:{en:'Finger adduction',fr:'Adduction des doigts'},verb:{en:'Bringing together',fr:'Rapprocher'},muscles:[HM.palmarInterossei]}}},
    {id:`thumb.${s}`,side:s,kind:'local',measure:'thumb',label:{en:`${en} thumb`,fr:`Pouce ${sideWord(s,false)}`},angle:null,threshold:25,bones:[HB.thumb],
      moves:{increase:{name:{en:'Thumb opposition',fr:'Opposition du pouce'},verb:{en:'Moving across the palm',fr:'Traverser la paume'},muscles:[HM.opponens,HM.apb,HM.fpb,HM.fpl,HM.adductorPollicis]},
             decrease:{name:{en:'Thumb reposition',fr:'Retour du pouce'},verb:{en:'Moving back out',fr:'Revenir'},muscles:[HM.epl,HM.apl]}}},
  ];
};

export const JOINTS=[
  ...['R','L'].flatMap(s=>[side(SHOULDER,s),side(ELBOW,s),side(HIP,s),side(KNEE,s)]),
  ...['R','L'].flatMap(handJoints),
  {id:'trunk',label:{en:'Trunk',fr:'Tronc'},side:null,kind:'trunk',child:'spine.upper',bones:[B.lumbar,B.thoracic,B.sacrum],
    moves:{increase:{name:{en:'Trunk lean',fr:'Inclinaison du tronc'},verb:{en:'Leaning',fr:'Pencher'},muscles:[]},decrease:{name:{en:'Trunk returning upright',fr:'Retour du tronc à la verticale'},verb:{en:'Returning upright',fr:'Revenir à la verticale'},muscles:[]}},
    gap:{en:'Abdominal and back muscles are not in this model yet.',fr:'Les muscles de l’abdomen et du dos ne sont pas encore dans ce modèle.'}},
];

const DOWN=new Vector3(0,-1,0),UP=new Vector3(0,1,0);
const q=new Quaternion(),modelInverse=new Quaternion();
// A bone's long axis (local +Y) expressed in model space: +Y up, anterior +Z, anatomical right toward -X.
function axis(bone){return new Vector3(0,1,0).applyQuaternion(bone.getWorldQuaternion(q)).applyQuaternion(modelInverse).normalize();}
const degrees=(a,b)=>a.angleTo(b)*180/Math.PI;

// Classifies the plane of a limb raised away from the body.
export function limbPlane(direction,limbSide){
  const forward=direction.z,backward=-direction.z,sideways=limbSide==='R'?-direction.x:direction.x;
  return forward>=sideways&&forward>=backward?'forward':sideways>=backward?'sideways':'backward';
}


// Local rotation of a bone away from its rest pose.
const relQ=new Quaternion();
function relative(name,bones,rest){
  const bone=bones.get(name),base=rest?.get(name);if(!bone||!base)return null;
  relQ.copy(base.quaternion).invert().multiply(bone.quaternion);
  if(relQ.w<0)relQ.set(-relQ.x,-relQ.y,-relQ.z,-relQ.w);
  return relQ;
}
const signedAbout=(q,axis)=>q?2*Math.atan2(q.x*axis.x+q.y*axis.y+q.z*axis.z,q.w)*180/Math.PI:null;
const totalAngle=q=>q?2*Math.acos(Math.min(1,Math.abs(q.w)))*180/Math.PI:null;
const LX=new Vector3(1,0,0),LZ=new Vector3(0,0,1);
// +1 when the thumb sits on the local +X side of the hand, so that +Z tilts the hand toward the little finger.
function thumbSign(s,rest){const thumb=rest?.get(`finger1.proximal.${s}`);return thumb?Math.sign(thumb.position.x)||1:1;}
function measureLocal(joint,bones,rest){
  const s=joint.side;
  if(joint.measure==='wristFlex')return signedAbout(relative(`hand.${s}`,bones,rest),LX);
  if(joint.measure==='wristTilt'){const z=signedAbout(relative(`hand.${s}`,bones,rest),LZ);return z==null?null:z*thumbSign(s,rest);}
  if(joint.measure==='fingerCurl'){
    let sum=0;for(const part of ['proximal','middle','distal']){const a=signedAbout(relative(`finger${joint.finger.n}.${part}.${s}`,bones,rest),LX);if(a==null)return null;sum+=a;}
    return sum;
  }
  if(joint.measure==='spread'){
    const index=signedAbout(relative(`finger2.proximal.${s}`,bones,rest),LZ),little=signedAbout(relative(`finger5.proximal.${s}`,bones,rest),LZ);
    return index==null||little==null?null:(little-index)*thumbSign(s,rest);
  }
  if(joint.measure==='thumb'){
    const base=totalAngle(relative(`finger1.proximal.${s}`,bones,rest)),tip=totalAngle(relative(`finger1.distal.${s}`,bones,rest));
    return base==null||tip==null?null:base+tip;
  }
  return null;
}

// Returns {angle, plane} for a joint, or null when its bones are missing.
export function measureJoint(joint,bones,rest){
  if(joint.kind==='local'){const angle=measureLocal(joint,bones,rest);return angle==null?null:{angle,plane:null};}
  const child=bones.get(joint.child);if(!child)return null;
  const d=axis(child);
  if(joint.kind==='hinge'){const parent=bones.get(joint.parent);return parent?{angle:degrees(axis(parent),d),plane:null}:null;}
  if(joint.kind==='trunk')return {angle:degrees(d,UP),plane:null};
  return {angle:degrees(d,DOWN),plane:limbPlane(d,joint.side)};
}

export class MovementTracker {
  constructor({threshold=28,hold=700,smoothing=.12,maxRate=1500}={}){this.threshold=threshold;this.hold=hold;this.smoothing=smoothing;this.maxRate=maxRate;this.state=new Map();}
  reset(){this.state.clear();}
  // dt in seconds, now in milliseconds. Returns the joints currently moving, fastest first.
  // rest: bone name -> {quaternion, position} in the rest pose (viewer.rest); needed for the wrist and hand.
  update(bones,dt,now,modelQuaternion,rest){
    modelInverse.copy(modelQuaternion||new Quaternion()).invert();
    const active=[];
    for(const joint of JOINTS){
      const m=measureJoint(joint,bones,rest);if(!m)continue;
      let s=this.state.get(joint.id);
      if(!s){s={angle:m.angle,velocity:0,activeUntil:0,direction:null,plane:m.plane};this.state.set(joint.id,s);continue;}
      if(dt>0){
        const raw=(m.angle-s.angle)/dt,alpha=1-Math.exp(-dt/this.smoothing);
        // A jump faster than any human joint (a clip restarting, a pose reset) is not a movement.
        if(Math.abs(raw)>this.maxRate){s.velocity=0;s.activeUntil=0;}
        else s.velocity+=(raw-s.velocity)*alpha;
      }
      s.angle=m.angle;
      if(Math.abs(s.velocity)>=(joint.threshold??this.threshold)){
        s.activeUntil=now+this.hold;s.direction=s.velocity>0?'increase':'decrease';
        // Only re-classify the plane while the limb is clearly away from the side of the body.
        if(m.plane&&m.angle>20)s.plane=m.plane;
      }
      if(now<s.activeUntil&&s.direction)active.push(describeMovement(joint,s));
    }
    return mergeFingers(active).sort((a,b)=>Math.abs(b.velocity)-Math.abs(a.velocity));
  }
}

export function describeMovement(joint,s){
  let move,verb;
  if(joint.kind==='ball'){
    const plane=s.plane||'sideways',type=(s.direction==='increase'?RAISE:LOWER)[plane];
    move=joint.moves[type];
    verb=s.direction==='increase'?RAISE_VERB[plane]:{en:'Lowering',fr:'Abaisser'};
  }else{move=joint.moves[s.direction];verb=move.verb;}
  return {id:joint.id,joint,side:joint.side,label:joint.label,movement:move.name,verb,angle:s.angle,velocity:s.velocity,
    muscles:move.muscles,bones:joint.bones,gap:joint.gap||null,key:`${joint.id}:${move.name.en}`};
}

// Finds the model meshes for a list of movements. nameOf(part) returns a lower-case display name.
export function partsForMovements(movements,parts,nameOf){
  const result=new Map();
  for(const movement of movements){
    for(const part of parts){
      const partSide=part.userData.anatomical_side;
      if(movement.side&&partSide!==movement.side)continue;
      const name=nameOf(part);
      const tissue=part.userData.tissue;
      const list=tissue==='muscles'?movement.muscles:tissue==='bones'?movement.bones:[];
      if(list.some(entry=>entry.match.test(name)))result.set(part,tissue==='muscles'?'muscle':'bone');
    }
  }
  return result;
}

// Picks the text for a language from an {en,fr} label, or from a muscle/bone entry ({label, fr}).
export function inLanguage(value,lang='en'){
  if(value==null)return '';
  if(typeof value==='string')return value;
  if('label' in value)return lang==='fr'?value.fr:value.label;
  return value[lang]??value.en;
}

// Fingers moving the same way on the same hand are shown as one entry that names them.
function mergeFingers(items){
  const out=[],groups=new Map();
  for(const item of items){
    if(item.joint.group!=='fingers'){out.push(item);continue;}
    const key=`${item.side}:${item.movement.en}`;
    if(!groups.has(key)){groups.set(key,[]);}
    groups.get(key).push(item);
  }
  for(const [key,list] of groups){
    const first=list[0],fingers=list.map(item=>item.joint.finger).sort((a,b)=>a.n-b.n);
    const names=lang=>fingers.length===4?'':` (${fingers.map(f=>f[lang]).join(', ')})`;
    const extensors=first.movement.en==='Finger extension'?fingers.map(f=>f.extensor).filter(Boolean):[];
    out.push({...first,id:`fingers.${first.side}`,
      label:{en:first.label.en+names('en'),fr:first.label.fr+names('fr')},
      muscles:[...first.muscles,...extensors],
      bones:[first.bones[0],...fingers.map(f=>f.bones)],
      velocity:Math.max(...list.map(item=>Math.abs(item.velocity))),
      key:`fingers.${first.side}:${first.movement.en}:${fingers.map(f=>f.n).join('')}`});
  }
  return out;
}
