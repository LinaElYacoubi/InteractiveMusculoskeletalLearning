import * as THREE from '../../vendor/three/three.module.js';
import { OrbitControls } from '../../vendor/three/OrbitControls.js';
import { GLTFLoader } from '../../vendor/three/GLTFLoader.js';
import { applySkinMode } from './skin-modes.js';

const JAW_PARTS=/^(mandible bone|lower (medial incisor|lateral incisor|canine|first premolar|second premolar|first molar tooth|second molar tooth))/i;

const SELECTED=new THREE.Color().setRGB(.23,.012,.035);
// Moving structures are recoloured (an emissive glow alone cannot tint white bone).
const HIGHLIGHT={muscle:{color:new THREE.Color('#ff8a2a'),emissive:new THREE.Color().setRGB(.22,.06,0)},bone:{color:new THREE.Color('#6ea4ff'),emissive:new THREE.Color().setRGB(0,.05,.16)}};

export class AnatomyViewer extends EventTarget {
  constructor(canvas,container) {
    super();this.canvas=canvas;this.container=container;this.parts=[];this.bones=new Map();this.rest=new Map();
    this.layer='combined';this.originalOnly=false;this.skinMode='smooth';this.playing=false;this.speed=1;this.autoRotate=false;this.selected=null;this.live=false;this.highlights=new Map();this.ghosted=new Set();this.movingParts=new Map();
    this.scene=new THREE.Scene();this.scene.background=new THREE.Color('#ffffff');
    this.camera=new THREE.OrthographicCamera(-1,1,1,-1,.01,100);this.camera.position.set(0,.88,4);
    this.renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.75));this.renderer.outputColorSpace=THREE.SRGBColorSpace;
    this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.05;
    this.scene.add(new THREE.HemisphereLight(0xffffff,0x9b8a82,2.05));
    for(const [color,power,pos] of [[0xffffff,2.5,[-2,3,4]],[0xffffff,1.35,[3,1,2]],[0xfff8f4,1.8,[0,3,-3]]]){
      const light=new THREE.DirectionalLight(color,power);light.position.set(...pos);this.scene.add(light);
    }
    this.controls=new OrbitControls(this.camera,canvas);this.controls.target.set(0,.85,0);this.controls.enableDamping=true;this.controls.dampingFactor=.08;
    this.controls.minZoom=.3;this.controls.maxZoom=12;this.controls.enablePan=true;this.controls.autoRotateSpeed=.6;
    this.controls.addEventListener('start',()=>{this.tween=null;});
    this.raycaster=new THREE.Raycaster();this.pointer=new THREE.Vector2();this.clock=new THREE.Clock();
    this.resizeObserver=new ResizeObserver(()=>this.resize());this.resizeObserver.observe(container);
    let down;
    canvas.addEventListener('pointerdown',e=>{down=[e.clientX,e.clientY];});
    canvas.addEventListener('pointerup',e=>{if(down && Math.hypot(e.clientX-down[0],e.clientY-down[1])<5)this.pick(e);down=null;});
    this.resize();this.animate();
    canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();this.dispatchEvent(new CustomEvent('failure',{detail:'The graphics context was lost. Reload the page to reconnect the 3D display.'}));});
  }
  async load() {
    const failed=[],manager=new THREE.LoadingManager();manager.onError=url=>failed.push(url);
    const loader=new GLTFLoader(manager);
    const gltf=await loader.loadAsync('./assets/INNOVA-Musculoskeletal-Rig.glb',event=>{
      this.dispatchEvent(new CustomEvent('progress',{detail:event.total?Math.round(event.loaded/event.total*100):0}));
    });
    if(failed.length)throw new Error('Some anatomical textures could not load. Reload the atlas to restore the complete model.');
    this.model=gltf.scene;this.scene.add(this.model);this.model.updateMatrixWorld(true);
    this.model.traverse(object=>{
      if(object.isBone){
        const name=object.userData.name || object.name;this.bones.set(name,object);
        this.rest.set(name,{position:object.position.clone(),quaternion:object.quaternion.clone(),scale:object.scale.clone(),world:object.getWorldQuaternion(new THREE.Quaternion())});
      }
      // Recover tissue labels from the source node names if a glTF exporter drops extras.
      if(object.isMesh&&!['bones','muscles'].includes(object.userData.tissue)){
        const match=/^(Bone|Muscle)\s*\|\s*(.+)$/i.exec(object.name||'');
        if(match){
          const mirrored=/\|\s*mirrored left$/i.test(match[2]);
          const anatomyName=match[2].replace(/\s*\|\s*mirrored left$/i,'').trim();
          object.userData.tissue=match[1].toLowerCase()==='bone'?'bones':'muscles';
          object.userData.anatomy_name=anatomyName;
          object.userData.provenance=mirrored?'mirrored teaching geometry; synthetic left counterpart':'original';
          object.userData.anatomical_side=mirrored?'L':(/\.([rl])\.?$/i.exec(anatomyName)?.[1]?.toUpperCase()||null);
          object.userData.source_glb='INNOVA-Musculoskeletal-Rig.glb';
        }
      }
      if(object.isMesh && ['bones','muscles'].includes(object.userData.tissue)){
        object.frustumCulled=false;
        object.material=Array.isArray(object.material)?object.material.map(m=>m.clone()):object.material.clone();
        for(const material of this.materials(object)){
          material.metalness=0;material.roughness=.67;material.transparent=false;material.opacity=1;
          material.userData.originalEmissive=material.emissive.clone();material.userData.originalColor=material.color.clone();
        }
        object.userData.originalAnatomyName=object.userData.anatomy_name;
        this.parts.push(object);
      }
    });
    this.jaw=this.addJaw();
    this.mixer=new THREE.AnimationMixer(this.model);this.clips=gltf.animations;
    this.fullBounds=this.computeBounds(this.parts);this.frameBounds=this.fullBounds.clone();this.fit(false);
    this.dispatchEvent(new CustomEvent('loaded',{detail:{parts:this.parts,clips:this.clips,bones:this.bones}}));
    return this;
  }
  /** Gives the mandible and lower teeth their own bone, hinged at the temporomandibular joints, so face tracking can open the jaw. */
  addJaw(){
    const head=this.bones.get('head');if(!head||this.bones.has('jaw'))return this.bones.get('jaw')||null;
    const meshes=this.parts.filter(p=>p.isSkinnedMesh&&JAW_PARTS.test(String(p.userData.anatomy_name||'')));
    const mandible=meshes.find(m=>/^mandible/i.test(m.userData.anatomy_name));if(!mandible)return null;
    this.model.updateMatrixWorld(true);
    const position=mandible.geometry.attributes.position,point=new THREE.Vector3(),box=new THREE.Box3(),points=[];
    for(let i=0;i<position.count;i++){point.fromBufferAttribute(position,i).applyMatrix4(mandible.matrixWorld);box.expandByPoint(point);points.push(point.clone());}
    const size=box.getSize(new THREE.Vector3()),center=box.getCenter(new THREE.Vector3());
    const condyles=points.filter(p=>p.y>box.max.y-size.y*.18&&p.z<center.z);
    const pivot=(condyles.length?condyles.reduce((sum,p)=>sum.add(p),new THREE.Vector3()).divideScalar(condyles.length):center).setX(center.x);
    const jaw=new THREE.Bone();jaw.name='jaw';head.add(jaw);jaw.position.copy(head.worldToLocal(pivot.clone()));jaw.updateMatrixWorld(true);
    const inverse=jaw.matrixWorld.clone().invert();
    for(const mesh of meshes){
      const bones=[...mesh.skeleton.bones,jaw],inverses=[...mesh.skeleton.boneInverses.map(m=>m.clone()),inverse.clone()];
      mesh.bind(new THREE.Skeleton(bones,inverses),mesh.bindMatrix);
      const index=bones.length-1,skinIndex=mesh.geometry.attributes.skinIndex,skinWeight=mesh.geometry.attributes.skinWeight;
      for(let v=0;v<skinIndex.count;v++){skinIndex.setXYZW(v,index,0,0,0);skinWeight.setXYZW(v,1,0,0,0);}
      skinIndex.needsUpdate=true;skinWeight.needsUpdate=true;
    }
    this.bones.set('jaw',jaw);
    this.rest.set('jaw',{position:jaw.position.clone(),quaternion:jaw.quaternion.clone(),scale:jaw.scale.clone(),world:jaw.getWorldQuaternion(new THREE.Quaternion())});
    this.jawPivot=pivot;return jaw;
  }
  /** 'smooth' | 'segmented' | 'stitched' (see skin-modes.js). Applies to demonstrations and live tracking alike. */
  setSkinMode(mode){
    this.skinMode=mode;const changed=applySkinMode(this.parts.filter(p=>p.isSkinnedMesh&&p.userData.tissue==='muscles'),mode);
    this.dispatchEvent(new CustomEvent('skinmode',{detail:{mode,changed}}));return changed;
  }
  materials(mesh){return Array.isArray(mesh.material)?mesh.material:[mesh.material];}
  computeBounds(parts){
    const box=new THREE.Box3();
    for(const mesh of parts){if(mesh.isSkinnedMesh){mesh.computeBoundingBox();box.union(mesh.boundingBox.clone().applyMatrix4(mesh.matrixWorld));}else box.expandByObject(mesh);}
    return box;
  }
  resize(){
    const {width,height}=this.container.getBoundingClientRect();if(width<2||height<2)return;
    this.width=width;this.height=height;this.renderer.setPixelRatio(Math.min(window.devicePixelRatio,this.uhd?2:1.75));this.renderer.setSize(width,height,false);
    this.updateFrustum();
  }
  updateFrustum(){
    if(!this.width||!this.height)return;
    const size=(this.frameBounds || new THREE.Box3(new THREE.Vector3(-.4,0,-.2),new THREE.Vector3(.4,1.75,.2))).getSize(new THREE.Vector3());
    const aspect=this.width/this.height;
    const height=Math.max(size.y*1.11,Math.hypot(size.x,size.z)*1.13/aspect);
    this.camera.left=-height*aspect/2;this.camera.right=height*aspect/2;this.camera.top=height/2;this.camera.bottom=-height/2;this.camera.updateProjectionMatrix();
  }
  fit(smooth=true){
    if(!this.fullBounds)return;
    this.frameBounds=this.fullBounds.clone();this.updateFrustum();
    this.moveCamera(this.fullBounds.getCenter(new THREE.Vector3()),1,smooth);
  }
  moveCamera(target,zoom,smooth=true){
    const offset=this.camera.position.clone().sub(this.controls.target);
    if(!smooth){this.controls.target.copy(target);this.camera.position.copy(target).add(offset);this.camera.zoom=zoom;this.camera.updateProjectionMatrix();this.controls.update();return;}
    this.tween={start:performance.now(),duration:650,fromTarget:this.controls.target.clone(),toTarget:target.clone(),fromPosition:this.camera.position.clone(),toPosition:target.clone().add(offset),fromZoom:this.camera.zoom,toZoom:zoom};
  }
  setView(view){
    if(view==='fit'){this.fit();return;}
    this.tween=null;this.controls.autoRotate=false;this.autoRotate=false;
    const target=this.controls.target, d=4;
    this.camera.position.copy(target).add(view==='side'?new THREE.Vector3(d,0,0):view==='back'?new THREE.Vector3(0,0,-d):new THREE.Vector3(0,0,d));
    this.camera.up.set(0,1,0);this.controls.update();this.dispatchEvent(new Event('rotationchange'));
  }
  setLayer(layer,originalOnly=this.originalOnly){
    this.layer=layer;this.originalOnly=originalOnly;
    for(const part of this.parts)part.visible=(layer==='combined'||part.userData.tissue===layer)&&(!originalOnly||!this.isMirrored(part));
    if(this.selected&&!this.selected.visible)this.select(null);
    this.dispatchEvent(new CustomEvent('visibility',{detail:this.parts.filter(p=>p.visible).length}));
  }
  isMirrored(part){return String(part.userData.provenance).startsWith('mirrored');}
  // Selection tint wins over a lesson highlight, which wins over the "What's moving" colours.
  // Moving structures are recoloured (an emissive glow alone cannot tint white bone).
  paint(part){
    const lessonTint=this.highlights.get(part),moving=lessonTint?null:HIGHLIGHT[this.movingParts.get(part)];
    for(const material of this.materials(part)){
      material.color.copy(moving?moving.color:material.userData.originalColor);
      if(part===this.selected)material.emissive.copy(SELECTED);
      else if(lessonTint)material.emissive.copy(lessonTint);
      else if(moving)material.emissive.copy(moving.emissive);
      else material.emissive.copy(material.userData.originalEmissive);
    }
  }
  // map: part -> 'muscle' | 'bone'. Only parts whose state changed are repainted.
  setMovementHighlights(map){
    const previous=this.movingParts;this.movingParts=map;
    for(const part of new Set([...previous.keys(),...map.keys()]))if(previous.get(part)!==map.get(part))this.paint(part);
  }
  select(part,focus=false){
    const previous=this.selected;this.selected=part;
    if(previous)this.paint(previous);
    if(part){
      if(!part.visible){this.setLayer('combined',this.isMirrored(part)?false:this.originalOnly);}
      this.paint(part);
      if(focus)this.focus(part);
    }
    this.dispatchEvent(new CustomEvent('selection',{detail:part}));
  }
  setHighlight(parts,color='#b62749',strength=.6){
    this.clearHighlight();
    const tint=new THREE.Color(color).multiplyScalar(strength);
    for(const part of parts){this.highlights.set(part,tint);this.paint(part);}
  }
  clearHighlight(){
    const parts=[...this.highlights.keys()];this.highlights.clear();
    for(const part of parts)this.paint(part);
  }
  // Fades every part except `keep` so a region stands out; ghosted parts are not pickable.
  setGhost(keep,opacity=.14){
    this.clearGhost();const kept=new Set(keep);
    for(const part of this.parts){
      if(kept.has(part))continue;this.ghosted.add(part);
      for(const material of this.materials(part)){material.transparent=true;material.opacity=opacity;material.depthWrite=false;material.needsUpdate=true;}
    }
  }
  clearGhost(){
    for(const part of this.ghosted)for(const material of this.materials(part)){material.transparent=false;material.opacity=1;material.depthWrite=true;material.needsUpdate=true;}
    this.ghosted.clear();
  }
  // Points the orbit camera from a direction around the current target (e.g. a front-right oblique).
  lookFrom(direction){
    this.tween=null;this.autoRotate=false;this.controls.autoRotate=false;
    this.camera.position.copy(this.controls.target).add(new THREE.Vector3(...direction).normalize().multiplyScalar(4));
    this.camera.up.set(0,1,0);this.controls.update();this.dispatchEvent(new Event('rotationchange'));
  }
  // Frames a group of parts; optionally includes the current clip's mid-point (peak) pose.
  frameParts(parts,{includeClipPeak=false,padding=1.45}={}){
    if(!parts.length||!this.model)return;
    this.model.updateMatrixWorld(true);
    const box=this.computeBounds(parts);
    if(includeClipPeak&&this.action&&this.currentClip){
      const time=this.action.time;
      this.action.time=this.currentClip.duration/2;this.mixer.update(0);this.model.updateMatrixWorld(true);box.union(this.computeBounds(parts));
      this.action.time=time;this.mixer.update(0);this.model.updateMatrixWorld(true);
    }
    const size=box.getSize(new THREE.Vector3()),aspect=this.width/this.height;
    const wanted=Math.max(size.y*padding,Math.hypot(size.x,size.z)*padding/aspect,.25);
    const fullHeight=this.camera.top-this.camera.bottom;
    this.moveCamera(box.getCenter(new THREE.Vector3()),Math.min(7,Math.max(1,fullHeight/wanted)));
  }
  focus(part=this.selected){
    if(!part)return;this.model.updateMatrixWorld(true);
    const box=this.computeBounds([part]),size=box.getSize(new THREE.Vector3());
    const aspect=this.width/this.height;
    const wanted=Math.max(size.y*1.8,size.x*1.8/aspect,.23);
    const fullHeight=this.camera.top-this.camera.bottom;
    this.moveCamera(box.getCenter(new THREE.Vector3()),Math.min(7,Math.max(1.2,fullHeight/wanted)));
  }
  pick(event){
    if(!this.model)return;
    const rect=this.canvas.getBoundingClientRect();this.pointer.set((event.clientX-rect.left)/rect.width*2-1,-(event.clientY-rect.top)/rect.height*2+1);
    this.raycaster.setFromCamera(this.pointer,this.camera);
    const visible=this.parts.filter(p=>p.visible&&!this.ghosted.has(p));
    for(const part of visible)if(part.isSkinnedMesh)part.computeBoundingSphere();
    const hit=this.raycaster.intersectObjects(visible,false)[0];
    if(hit)this.select(hit.object,document.querySelector('#autoFocus').checked);else this.select(null);
  }
  resetPose(){
    this.mixer?.stopAllAction();
    for(const [name,bone] of this.bones){const rest=this.rest.get(name);bone.position.copy(rest.position);bone.quaternion.copy(rest.quaternion);bone.scale.copy(rest.scale);}
    this.model?.updateMatrixWorld(true);
  }
  setClip(name){
    this.live=false;this.playing=false;this.resetPose();
    const clip=this.clips.find(c=>c.name===name);if(!clip)return;
    this.currentClip=clip;this.action=this.mixer.clipAction(clip);this.action.reset().play();this.action.paused=true;this.mixer.update(0);
    // Frame hand and wrist demonstrations close enough to see individual joints.
    const handClip=/^(Hand|Finger|Index|Pinch|Thumb|Wrist)_/.test(clip.name);
    const bounds=handClip?new THREE.Box3():this.fullBounds.clone();
    const includeHand=()=>{for(const [boneName,bone] of this.bones)if(boneName==='hand.R'||/^finger[1-5]\.(proximal|middle|distal)\.R$/.test(boneName))bounds.expandByPoint(bone.getWorldPosition(new THREE.Vector3()));};
    this.action.time=clip.duration/2;this.mixer.update(0);this.model.updateMatrixWorld(true);if(handClip)includeHand();else bounds.union(this.computeBounds(this.parts));
    this.action.time=0;this.mixer.update(0);this.model.updateMatrixWorld(true);if(handClip){includeHand();bounds.expandByScalar(.065);}
    this.frameBounds=bounds;this.updateFrustum();this.moveCamera(bounds.getCenter(new THREE.Vector3()),1);
  }
  setPlaying(value){if(this.live)return;this.playing=value;if(this.action)this.action.paused=!value;}
  seek(ratio){if(this.action&&!this.live){this.action.time=ratio*this.currentClip.duration;this.mixer.update(0);}}
  startLive(){this.playing=false;this.live=true;this.resetPose();this.frameBounds=this.fullBounds.clone().expandByScalar(.12);this.updateFrustum();this.moveCamera(this.fullBounds.getCenter(new THREE.Vector3()),.85);}
  stopLive(){this.live=false;this.resetPose();if(this.currentClip)this.setClip(this.currentClip.name);}
  animate=()=>{
    this.frame=requestAnimationFrame(this.animate);const dt=Math.min(this.clock.getDelta(),.05);
    if(this.mixer&&!this.live)this.mixer.update(dt*this.speed);
    if(this.tween){
      const t=Math.min(1,(performance.now()-this.tween.start)/this.tween.duration),s=t*t*(3-2*t),v=this.tween;
      this.controls.target.lerpVectors(v.fromTarget,v.toTarget,s);this.camera.position.lerpVectors(v.fromPosition,v.toPosition,s);
      this.camera.zoom=THREE.MathUtils.lerp(v.fromZoom,v.toZoom,s);this.camera.updateProjectionMatrix();if(t===1)this.tween=null;
    }
    this.dispatchEvent(new CustomEvent('beforerender',{detail:{dt}}));
    this.controls.autoRotate=this.autoRotate&&!this.live;this.controls.update();this.renderer.render(this.scene,this.camera);
    this.dispatchEvent(new CustomEvent('frame',{detail:{time:this.action?.time||0,duration:this.currentClip?.duration||2,dt}}));
  };
  selectedScreenPoint(){
    if(!this.selected)return null;
    // Labels follow the skin in its current pose; a sampled vertex avoids a full bounding-box pass per frame.
    const point=new THREE.Vector3();const geo=this.selected.geometry;
    this.selected.getVertexPosition(Math.floor(geo.attributes.position.count/2),point);point.applyMatrix4(this.selected.matrixWorld).project(this.camera);
    return {x:(point.x*.5+.5)*this.width,y:(-point.y*.5+.5)*this.height,visible:point.z>-1&&point.z<1&&Math.abs(point.x)<1.1&&Math.abs(point.y)<1.1};
  }
  dispose(){cancelAnimationFrame(this.frame);this.resizeObserver.disconnect();this.controls.dispose();this.renderer.dispose();}
}
