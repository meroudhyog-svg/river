import {NodeIO} from '@gltf-transform/core';import {ALL_EXTENSIONS} from '@gltf-transform/extensions';import fs from 'fs';
import * as THREE from '../node_modules/three/build/three.module.js';
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS);
function tree(doc){const map={};const mk=(n,p)=>{const o=new THREE.Object3D();o.name=n.getName();o.position.fromArray(n.getTranslation());o.quaternion.fromArray(n.getRotation());o.scale.fromArray(n.getScale());p.add(o);map[o.name]=o;n.listChildren().forEach(c=>mk(c,o))};const r=new THREE.Object3D();doc.getRoot().listScenes()[0].listChildren().forEach(c=>mk(c,r));r.updateMatrixWorld(true);return{r,map}}
const MAP={Hips:'pelvis',Abdomen:'spine_01',Torso:'spine_02',Chest:'spine_03',Neck:'neck_01',Head:'Head'};
for(const [s,S] of [['L','l'],['R','r']])Object.assign(MAP,{['Shoulder.'+s]:'clavicle_'+S,['UpperArm.'+s]:'upperarm_'+S,['LowerArm.'+s]:'lowerarm_'+S,['Hand.'+s]:'hand_'+S,['UpperLeg.'+s]:'thigh_'+S,['LowerLeg.'+s]:'calf_'+S,['Foot.'+s]:'foot_'+S});
const ORDER=['Hips','Abdomen','Torso','Chest','Neck','Head','Shoulder.L','UpperArm.L','LowerArm.L','Hand.L','Shoulder.R','UpperArm.R','LowerArm.R','Hand.R','UpperLeg.L','LowerLeg.L','Foot.L','UpperLeg.R','LowerLeg.R','Foot.R'];
const POS=['Hips','UpperLeg.L','UpperLeg.R'];
const FINGERS=[];for(const [s,S] of [['L','l'],['R','r']])for(const F of ['Index','Middle','Ring','Pinky','Thumb'])for(let k=1;k<=4;k++)FINGERS.push([F+k+'.'+s,F.toLowerCase(),k,S]);
const WANT={idle:'Idle_Loop',walk:'Walk_Loop',jog:'Jog_Fwd_Loop',sprint:'Sprint_Loop',jump:'Jump_Loop',swim:'Swim_Fwd_Loop',tread:'Swim_Idle_Loop',sit:'Sitting_Idle_Loop',drive:'Driving_Loop',interact:'Interact',pickup:'PickUp_Kneeling',talk:'Idle_Talking_Loop',sittalk:'Sitting_Talking_Loop',cast:'Fish_Cast',fishidle:'Fish_Cast_Idle_Loop',reel:'Fish_Reel',water:'Farm_Watering',chop:'TreeChopping_Loop',look:'Idle_LookAround_Loop'};
const srcs=[];for(const f of ['ual1','ual2']){const d=await io.read(`/tmp/raw/${f}.glb`);srcs.push(d)}
const out={pos:POS.map(n=>n.replace('.','')),sets:{},bones:{}};
const qw=(o)=>o.getWorldQuaternion(new THREE.Quaternion()),pw=o=>o.getWorldPosition(new THREE.Vector3());
for(const [set,file] of [['m','modular_men__Adventurer'],['f','modular_women__Medieval']]){
 const tdoc=await io.read(`/tmp/raw/models/${file}.glb`);out.sets[set]={};
 const have=tree(tdoc).map;const order=ORDER.slice();
 for(const [t,f,k,S] of FINGERS){const j=set==='m'?k-1:k;if(have[t]&&j>=1&&j<=3){MAP[t]=`${f}_0${j}_${S}`;order.push(t)}}
 out.bones[set]=order.map(n=>n.replace('.',''));
 for(const [key,name] of Object.entries(WANT)){
  const doc=srcs.find(d=>d.getRoot().listAnimations().some(a=>a.getName()===name));if(!doc){console.log('missing',name);continue}
  const anim=doc.getRoot().listAnimations().find(a=>a.getName()===name);
  const src=tree(doc),tgt=tree(tdoc);
  const srcRest={},tgtRest={},tgtPos={};for(const b of order){srcRest[b]=qw(src.map[MAP[b]]);tgtRest[b]=qw(tgt.map[b]);tgtPos[b]=pw(tgt.map[b])}
  const sp0=pw(src.map.pelvis),hipScale=tgtPos.Hips.y/sp0.y;
  const ch=anim.listChannels().map(c=>{const s=c.getSampler();return{n:c.getTargetNode().getName(),p:c.getTargetPath(),t:s.getInput().getArray(),v:s.getOutput().getArray()}});
  let dur=0;for(const c of ch)dur=Math.max(dur,c.t[c.t.length-1]);
  const frames=Math.max(2,Math.round(dur*20)+1);const q=[],p=[];
  for(let f=0;f<frames;f++){const time=dur*f/(frames-1);
   for(const c of ch){const o=src.map[c.n];if(!o||c.p==='scale')continue;let i=0;while(i<c.t.length-2&&c.t[i+1]<time)i++;const j=Math.min(i+1,c.t.length-1);const a=c.t[j]>c.t[i]?Math.min(1,Math.max(0,(time-c.t[i])/(c.t[j]-c.t[i]))):0;
    if(c.p==='rotation'){const A=new THREE.Quaternion().fromArray(c.v,i*4),B=new THREE.Quaternion().fromArray(c.v,j*4);o.quaternion.copy(A.slerp(B,a))}else{o.position.fromArray(c.v,i*3).lerp(new THREE.Vector3().fromArray(c.v,j*3),a)}}
   src.r.updateMatrixWorld(true);
   const world={};
   for(const b of order){const delta=qw(src.map[MAP[b]]).multiply(srcRest[b].clone().invert());world[b]=delta.multiply(tgtRest[b])}
   const hipsW=pw(src.map.pelvis).sub(sp0).multiplyScalar(hipScale).add(tgtPos.Hips);
   const hd=world.Hips.clone().multiply(tgtRest.Hips.clone().invert());
   const positions={Hips:hipsW};for(const l of ['UpperLeg.L','UpperLeg.R'])positions[l]=tgtPos[l].clone().sub(tgtPos.Hips).applyQuaternion(hd).add(hipsW);
   // apply to target hierarchy in order so that parents are current
   const t2=tgt;
   for(const b of order){const o=t2.map[b];o.parent.updateWorldMatrix(true,false);const pq=qw(o.parent);o.quaternion.copy(pq.invert().multiply(world[b])).normalize();
     if(positions[b]){o.position.copy(o.parent.worldToLocal(positions[b].clone()))}o.updateMatrixWorld(true);
     q.push(...o.quaternion.toArray().map(v=>Math.round(v*32767)))}
   for(const b of POS)p.push(...t2.map[b].position.toArray())
  }
  const b64=a=>Buffer.from(a.buffer).toString('base64');
  out.sets[set][key]={d:+dur.toFixed(3),n:frames,q:b64(Int16Array.from(q)),p:b64(Float32Array.from(p))};
 }
}
fs.writeFileSync(process.argv[2],JSON.stringify(out));
