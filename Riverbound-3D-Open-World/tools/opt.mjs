import {NodeIO} from '@gltf-transform/core';import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {dedup,prune,weld,resample,textureCompress,meshopt} from '@gltf-transform/functions';
import {MeshoptEncoder,MeshoptDecoder} from 'meshoptimizer';import sharp from 'sharp';import fs from 'fs';
await MeshoptEncoder.ready;await MeshoptDecoder.ready;
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder,'meshopt.decoder':MeshoptDecoder});
const OUT=process.argv[2];
const short=f=>f.replace(/\.(glb|gltf)$/,'').replace(/^.*__/,'');
const names={'modular_men__Worker':'Worker_m','modular_women__Worker':'Worker_f','modular_women__Casual':'Casual_f','modular_women__Medieval':'Medieval_f','cute_fish__Boat':'FishingBoat','ships__Boat':'Rowboat'};
for(const d of ['models','mega'])for(const f of fs.readdirSync('/tmp/raw/'+d).filter(f=>/\.(glb|gltf)$/.test(f))){
 const doc=await io.read(`/tmp/raw/${d}/${f}`);
 const base=f.replace(/\.(glb|gltf)$/,'');const out=names[base]||short(f);
 for(const a of doc.getRoot().listAnimations()){const n=a.getName().split('|').pop();
   const keep=(/animals/.test(f)&&/^(Idle|Walk|Eating|Gallop)$/.test(n))||(/cute_fish/.test(f)&&/Swim/i.test(n));
   if(!keep){a.listChannels().forEach(c=>c.dispose());a.listSamplers().forEach(s=>s.dispose());a.dispose()}else a.setName(n)}
 // grass/flower vertex colours are shader masks, not albedo
 for(const m of doc.getRoot().listMeshes())for(const p of m.listPrimitives()){for(const s of p.listSemantics())if(/^(COLOR|TEXCOORD_1|TANGENT)/.test(s))p.setAttribute(s,null)}
 for(const m of doc.getRoot().listMaterials()){ if(d==='mega'&&/Rocks|Bark/.test(m.getName()))m.setAlphaMode('OPAQUE'); }
 const TINT={Leaves_Birch_C:[128,150,34],Leaves_TwistedTree_C:[62,104,28]};
 for(const t of doc.getRoot().listTextures()){const key=Object.keys(TINT).find(k=>(t.getURI()||t.getName()).includes(k));if(key){const img=sharp(Buffer.from(t.getImage()));const {width,height}=await img.metadata();const a=await img.ensureAlpha().extractChannel(3).raw().toBuffer();const [r,g,b]=TINT[key];const png=await sharp({create:{width,height,channels:3,background:{r,g,b}}}).joinChannel(a,{raw:{width,height,channels:1}}).png().toBuffer();t.setImage(png).setMimeType('image/png')}}
 await doc.transform(dedup(),weld(),resample(),prune(),textureCompress({encoder:sharp,targetFormat:'webp',resize:[512,512],quality:82}),meshopt({encoder:MeshoptEncoder,level:'medium',quantizePosition:14}));
 await io.write(`${OUT}/models/${out}.glb`,doc);
}
const T='/tmp/raw/tex',O=OUT+'/tex';
for(const [s,n] of [['leafy_grass','grass'],['forrest_ground_01','forest'],['coast_sand_01','sand'],['rock_face','rock']]){
 await sharp(`${T}/${s}_diff.jpg`).resize(768,768).webp({quality:78}).toFile(`${O}/${n}_d.webp`);
 await sharp(`${T}/${s}_nor_gl.jpg`).resize(512,512).webp({quality:85}).toFile(`${O}/${n}_n.webp`);}
const ch=[];for(const s of ['rock_face','coast_sand_01','forrest_ground_01'])ch.push(await sharp(`${T}/${s}_rough.jpg`).resize(256,256).extractChannel(0).raw().toBuffer());
const rgb=Buffer.alloc(256*256*3);for(let i=0;i<65536;i++)for(let c=0;c<3;c++)rgb[i*3+c]=ch[c][i];
await sharp(rgb,{raw:{width:256,height:256,channels:3}}).webp({quality:80}).toFile(O+'/rough.webp');
await sharp(`${T}/Water_1_M_Normal.jpg`).resize(512,512).webp({quality:92}).toFile(O+'/water1.webp');
await sharp(`${T}/Water_2_M_Normal.jpg`).resize(512,512).webp({quality:92}).toFile(O+'/water2.webp');
