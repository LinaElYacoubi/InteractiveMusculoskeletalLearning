// Exercise coach logic (add-on). DOM-free so it can be tested in Node.
// Reads only what the "What's moving" panel already shows: a joint id and its angle text.

// Typical adult active range of motion, used only to draw the gauge.
// Source: American Academy of Orthopaedic Surgeons (AAOS) average normal values, as tabulated in
// Norkin & White, Measurement of Joint Motion: A Guide to Goniometry. Pending Kinesiology review.
export const REFERENCE={
  elbow:{max:150,movement:{en:'Elbow flexion',fr:'Flexion du coude'}},
  knee:{max:135,movement:{en:'Knee flexion',fr:'Flexion du genou'}},
  shoulder:{max:180,movement:{en:'Shoulder elevation',fr:'Élévation de l’épaule'}},
  hipFlexion:{max:120,movement:{en:'Hip flexion',fr:'Flexion de la hanche'}},
  hipAbduction:{max:45,movement:{en:'Hip abduction',fr:'Abduction de la hanche'}},
};
export const REFERENCE_NOTE={
  en:'Typical adult range: AAOS average values. Awaiting Kinesiology review.',
  fr:'Amplitude adulte typique : valeurs moyennes de l’AAOS. En attente de révision en kinésiologie.',
};

// "95° bend", "flexion de 95°", "30° from side", "30° d’élévation" -> 95 / 30. Empty or no number -> null.
export function parseAngle(text){
  const match=/(-?\d+(?:[.,]\d+)?)\s*°/.exec(String(text??''));
  return match?Number(match[1].replace(',','.')):null;
}

// Which reference range applies to a joint id such as "elbow.R", given the movement text shown.
export function referenceFor(jointId,movementText=''){
  const base=String(jointId).split('.')[0];
  if(base==='elbow'||base==='knee'||base==='shoulder')return REFERENCE[base];
  if(base==='hip')return /abduc/i.test(movementText)?REFERENCE.hipAbduction:REFERENCE.hipFlexion;
  return null; // wrist, fingers, trunk: no single angle to compare
}

// Counts repetitions from a stream of angle samples using hysteresis:
// a rep is a rise of at least `amplitude` degrees from a low point, then a return of at least
// `amplitude` degrees from the high point. Samples may be missing while the joint is still.
export class RepCounter{
  constructor({amplitude=30}={}){this.amplitude=amplitude;this.reset();}
  reset(){this.reps=0;this.phase='down';this.low=Infinity;this.high=-Infinity;this.best=0;this.current=null;}
  push(angle){
    if(!Number.isFinite(angle))return false;
    this.current=angle;this.best=Math.max(this.best,angle);
    if(this.phase==='down'){
      this.low=Math.min(this.low,angle);
      if(angle-this.low>=this.amplitude){this.phase='up';this.high=angle;}
      return false;
    }
    this.high=Math.max(this.high,angle);
    if(this.high-angle>=this.amplitude){this.reps++;this.phase='down';this.low=angle;this.high=-Infinity;return true;}
    return false;
  }
}

// Attract mode: given the time since the last visitor input and the current state, what to do now.
export function attractStep({idleMs,live,lesson,clipsReady,sinceSwitchMs,idleAfterMs=90000,clipMs=14000}){
  if(live||lesson||!clipsReady)return 'none';
  if(idleMs<idleAfterMs)return 'none';
  if(sinceSwitchMs===null||sinceSwitchMs>=clipMs)return 'next';
  return 'keep';
}
