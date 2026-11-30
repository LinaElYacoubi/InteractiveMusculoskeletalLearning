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
export const JOINTS=[
  ...['R','L'].flatMap(s=>[side(SHOULDER,s),side(ELBOW,s),side(HIP,s),side(KNEE,s)]),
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

// Returns {angle, plane} for a joint, or null when its bones are missing.
export function measureJoint(joint,bones){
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
  update(bones,dt,now,modelQuaternion){
    modelInverse.copy(modelQuaternion||new Quaternion()).invert();
    const active=[];
    for(const joint of JOINTS){
      const m=measureJoint(joint,bones);if(!m)continue;
      let s=this.state.get(joint.id);
      if(!s){s={angle:m.angle,velocity:0,activeUntil:0,direction:null,plane:m.plane};this.state.set(joint.id,s);continue;}
      if(dt>0){
        const raw=(m.angle-s.angle)/dt,alpha=1-Math.exp(-dt/this.smoothing);
        // A jump faster than any human joint (a clip restarting, a pose reset) is not a movement.
        if(Math.abs(raw)>this.maxRate){s.velocity=0;s.activeUntil=0;}
        else s.velocity+=(raw-s.velocity)*alpha;
      }
      s.angle=m.angle;
      if(Math.abs(s.velocity)>=this.threshold){
        s.activeUntil=now+this.hold;s.direction=s.velocity>0?'increase':'decrease';
        // Only re-classify the plane while the limb is clearly away from the side of the body.
        if(m.plane&&m.angle>20)s.plane=m.plane;
      }
      if(now<s.activeUntil&&s.direction)active.push(describeMovement(joint,s));
    }
    return active.sort((a,b)=>Math.abs(b.velocity)-Math.abs(a.velocity));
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
