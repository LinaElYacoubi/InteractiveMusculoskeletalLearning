// Movement Bingo logic (add-on). DOM-free so it can be tested in Node.
// Movement names are the exact names the app's movement tracker reports in "What's moving".

export const MOVES=[
  {id:'shoulderFlexion',group:'big',en:'Shoulder flexion',fr:'Flexion de l’épaule',hint:{en:'Raise one arm forward, up in front of you.',fr:'Levez un bras vers l’avant, devant vous.'}},
  {id:'shoulderExtension',group:'big',en:'Shoulder extension',fr:'Extension de l’épaule',hint:{en:'Bring a raised arm back down in front of you.',fr:'Ramenez un bras levé vers le bas, devant vous.'}},
  {id:'shoulderAbduction',group:'big',en:'Shoulder abduction',fr:'Abduction de l’épaule',hint:{en:'Raise one arm out to the side.',fr:'Levez un bras sur le côté.'}},
  {id:'shoulderAdduction',group:'big',en:'Shoulder adduction',fr:'Adduction de l’épaule',hint:{en:'Bring an arm raised to the side back down.',fr:'Ramenez vers le bas un bras levé sur le côté.'}},
  {id:'elbowFlexion',group:'big',en:'Elbow flexion',fr:'Flexion du coude',hint:{en:'Bend your elbow, like lifting a cup.',fr:'Pliez le coude, comme pour lever une tasse.'}},
  {id:'elbowExtension',group:'big',en:'Elbow extension',fr:'Extension du coude',hint:{en:'Straighten a bent elbow.',fr:'Tendez un coude plié.'}},
  {id:'kneeFlexion',group:'big',en:'Knee flexion',fr:'Flexion du genou',hint:{en:'Bend one knee, bringing your heel back. Hold something for balance.',fr:'Pliez un genou en ramenant le talon vers l’arrière. Tenez-vous pour garder l’équilibre.'}},
  {id:'kneeExtension',group:'big',en:'Knee extension',fr:'Extension du genou',hint:{en:'Straighten a bent knee.',fr:'Tendez un genou plié.'}},
  {id:'hipFlexion',group:'big',en:'Hip flexion',fr:'Flexion de la hanche',hint:{en:'Lift one knee up in front of you, like marching.',fr:'Levez un genou devant vous, comme pour marcher au pas.'}},
  {id:'hipAbduction',group:'big',en:'Hip abduction',fr:'Abduction de la hanche',hint:{en:'Lift one leg out to the side.',fr:'Levez une jambe sur le côté.'}},
  {id:'trunkLean',group:'big',en:'Trunk lean',fr:'Inclinaison du tronc',hint:{en:'Lean your upper body to one side or forward.',fr:'Penchez le haut du corps sur le côté ou vers l’avant.'}},
  {id:'wristFlexion',group:'hand',en:'Wrist flexion',fr:'Flexion du poignet',hint:{en:'Bend your hand down toward your palm.',fr:'Pliez la main vers la paume.'}},
  {id:'wristExtension',group:'hand',en:'Wrist extension',fr:'Extension du poignet',hint:{en:'Bend your hand back.',fr:'Pliez la main vers l’arrière.'}},
  {id:'ulnarDeviation',group:'hand',en:'Ulnar deviation',fr:'Inclinaison ulnaire',hint:{en:'Tilt your hand toward your little finger.',fr:'Inclinez la main vers l’auriculaire.'}},
  {id:'radialDeviation',group:'hand',en:'Radial deviation',fr:'Inclinaison radiale',hint:{en:'Tilt your hand toward your thumb.',fr:'Inclinez la main vers le pouce.'}},
  {id:'fingerFlexion',group:'hand',en:'Finger flexion',fr:'Flexion des doigts',hint:{en:'Close your hand into a fist.',fr:'Fermez la main en poing.'}},
  {id:'fingerExtension',group:'hand',en:'Finger extension',fr:'Extension des doigts',hint:{en:'Open your hand wide from a fist.',fr:'Ouvrez grand la main à partir d’un poing.'}},
  {id:'fingerAbduction',group:'hand',en:'Finger abduction',fr:'Abduction des doigts',hint:{en:'Spread your fingers apart.',fr:'Écartez les doigts.'}},
  {id:'fingerAdduction',group:'hand',en:'Finger adduction',fr:'Adduction des doigts',hint:{en:'Bring spread fingers back together.',fr:'Rapprochez des doigts écartés.'}},
  {id:'thumbOpposition',group:'hand',en:'Thumb opposition',fr:'Opposition du pouce',hint:{en:'Touch your thumb to your little finger.',fr:'Touchez l’auriculaire avec le pouce.'}},
];
const BY_NAME=new Map(MOVES.flatMap(m=>[[m.en.toLowerCase(),m.id],[m.fr.toLowerCase(),m.id]]));
export const moveById=id=>MOVES.find(m=>m.id===id);

// "Raising sideways · Shoulder abduction" (either language) -> 'shoulderAbduction', or null.
export function matchMovement(text){
  const name=String(text??'').split('·').pop().trim().toLowerCase();
  return BY_NAME.get(name)??null;
}

// A new card: nine different movements, five or six big-joint ones and three or four hand ones, shuffled.
export function newCard(random=Math.random){
  const shuffle=list=>{const a=[...list];for(let i=a.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;};
  const big=shuffle(MOVES.filter(m=>m.group==='big')),hand=shuffle(MOVES.filter(m=>m.group==='hand'));
  const nHand=random()<.5?3:4;
  return shuffle([...big.slice(0,9-nHand),...hand.slice(0,nHand)]).map(m=>m.id);
}

const LINES=[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
// Marks a movement on the card. Returns what happened so the view can celebrate.
export class BingoCard{
  constructor(ids){this.ids=ids;this.found=new Set();this.lines=0;this.startedAt=null;this.doneAt=null;}
  mark(id,now=Date.now()){
    const i=this.ids.indexOf(id);if(i<0||this.found.has(i))return {hit:false};
    this.found.add(i);if(this.startedAt===null)this.startedAt=now;
    const lines=LINES.filter(l=>l.every(k=>this.found.has(k))).length,newLine=lines>this.lines;this.lines=lines;
    const complete=this.found.size===this.ids.length;if(complete)this.doneAt=now;
    return {hit:true,index:i,newLine,complete};
  }
  get count(){return this.found.size;}
  elapsed(now=Date.now()){return this.startedAt===null?0:(this.doneAt??now)-this.startedAt;}
}
export const clock=ms=>{const s=Math.floor(ms/1000);return `${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;};
