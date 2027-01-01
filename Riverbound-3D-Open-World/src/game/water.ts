import * as THREE from 'three';
import { tex, G } from './assets';
import { HALF, FALLS, HEAD_FALLS, heightTexture, ground } from './terrain';
import type { Sky } from './sky';

export const waveAmp = { value: 0.5 };

/** Wave height shared by the shader and boat buoyancy */
export function waveHeight(x: number, z: number, t: number) {
  const a = waveAmp.value;
  return a * (0.07 * Math.sin(z * 0.45 - t * 2.1) + 0.05 * Math.sin(x * 0.7 + z * 0.3 + t * 1.6) + 0.04 * Math.sin((x - z) * 0.23 - t * 1.1));
}

const MAX_RIPPLE = 32;

const vert = /* glsl */ `
uniform float uTime,uAmp; uniform mat4 uTexMatrix;
varying vec3 vWp; varying vec4 vRefl; varying float vFogDepth;
void main(){
  vec3 p=(modelMatrix*vec4(position,1.)).xyz;
  p.y=uAmp*(.07*sin(p.z*.45-uTime*2.1)+.05*sin(p.x*.7+p.z*.3+uTime*1.6)+.04*sin((p.x-p.z)*.23-uTime*1.1));
  vWp=p; vRefl=uTexMatrix*vec4(p.x,0.,p.z,1.);
  vec4 mv=viewMatrix*vec4(p,1.); vFogDepth=-mv.z;
  gl_Position=projectionMatrix*mv;
}`;

const frag = /* glsl */ `
uniform sampler2D uN1,uN2,uRefl,uHeight;
uniform float uTime,uAmp,uRain,uUseRefl,uFogDensity,uQuality;
uniform vec3 uFogColor,uSunColor,uSunDir,uZenith,uHorizon,uAmbient;
uniform vec4 uRipples[${MAX_RIPPLE}];
varying vec3 vWp; varying vec4 vRefl; varying float vFogDepth;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
void main(){
  vec2 hu=(vWp.xz+${HALF.toFixed(1)})/${(HALF * 2).toFixed(1)};
  float bed=texture2D(uHeight,hu*(700./701.)+.5/701.).r;
  float depth=vWp.y-bed;
  if(depth<-.05) discard;
  vec2 p=vWp.xz;
  // two scrolling normal maps, flowing downstream
  vec3 n1=texture2D(uN1,p*.075+vec2(uTime*.012,-uTime*.055)).xyz*2.-1.;
  vec3 n2=uQuality>.55 ? texture2D(uN2,p*.031+vec2(-uTime*.021,-uTime*.028)).xyz*2.-1. : vec3(0.,0.,1.);
  vec2 slope=(n1.xy+n2.xy*1.2)*(.17+uAmp*.11);
  slope.x+=uAmp*(.035*cos(p.x*.7+p.y*.3+uTime*1.6));
  slope.y+=uAmp*(.031*cos(p.y*.45-uTime*2.1));
  float foam=0.;
  // dynamic ripples and wakes
  for(int i=0;i<${MAX_RIPPLE};i++){
    if(float(i)>=uQuality*${MAX_RIPPLE.toFixed(1)}) continue;
    vec4 r=uRipples[i];
    if(r.w<=0.) continue;
    vec2 d=p-r.xy; float len=length(d);
    float rad=.6+r.z*2.6;
    if(len>rad+1.5) continue;
    float ring=exp(-pow((len-rad)*1.6,2.));
    float fade=r.w*max(0.,1.-r.z/3.);
    slope+=d/(len+.01)*ring*sin((len-rad)*6.)*fade*.55;
    foam+=fade*(ring*.16+smoothstep(rad*.8,0.,len)*.16)*smoothstep(1.9,0.,r.z)*smoothstep(.25,.7,n(p*2.6+r.z)*.6+n(p*6.)*.4);
  }
  // rain rings
  if(uRain>.02){
    for(int k=0;k<2;k++){
      vec2 g=p*(1.3+float(k)*.6)+float(k)*7.3; vec2 c=floor(g), f=fract(g)-.5;
      float t=fract(uTime*1.4+h(c));
      vec2 o=vec2(h(c+3.1),h(c+9.7))-.5;
      vec2 d=f-o*.5; float len=length(d);
      float ring=exp(-pow((len-t*.45)*22.,2.))*(1.-t)*step(h(c+1.3),uRain);
      slope+=d/(len+.01)*ring*.9;
    }
  }
  vec3 nrm=normalize(vec3(-slope.x,1.,-slope.y));
  vec3 V=normalize(cameraPosition-vWp);
  float ndv=clamp(dot(nrm,V),0.,1.);
  float fres=.03+.97*pow(1.-ndv,4.);
  vec3 R=reflect(-V,nrm); R.y=abs(R.y);
  vec3 refl=mix(uHorizon,uZenith,pow(R.y,.5));
  if(uUseRefl>.5){
    vec2 uv=vRefl.xy/vRefl.w + nrm.xz*vec2(.05,.09);
    refl=texture2D(uRefl,clamp(uv,.001,.999)).rgb;
  }
  vec3 shallow=vec3(.07,.20,.17), deep=vec3(.008,.05,.07);
  float dk=1.-exp(-max(depth,0.)*.55);
  vec3 body=mix(shallow,deep,dk)*uAmbient;
  vec3 col=mix(body,refl,clamp(fres*1.15+.04,0.,1.));
  vec3 H=normalize(V+uSunDir);
  col+=uSunColor*pow(max(dot(nrm,H),0.),420.)*7.;
  col+=uSunColor*pow(max(dot(nrm,H),0.),60.)*.12;
  // shoreline foam and falls foam
  float nz=n(p*1.7+vec2(0.,-uTime*.8))*.6+n(p*4.3-uTime*.5)*.4;
  foam+=smoothstep(.55,0.,depth-(nz-.5)*.35)*smoothstep(.35,.7,nz+.15);
  float fd=length(p-vec2(${(FALLS.poolX - 13).toFixed(1)},${FALLS.z.toFixed(1)}));
  float fd2=length((p-vec2(${HEAD_FALLS.x.toFixed(1)},${(HEAD_FALLS.z - 1).toFixed(1)}))*vec2(.6,1.));
  float churn=smoothstep(13.,2.,fd)+smoothstep(13.,2.,fd2);
  foam+=churn*smoothstep(.25,.75,n(p*1.1-vec2(uTime*2.,0.))*.6+n(p*3.+uTime*2.)*.4)*1.3;
  foam=clamp(foam*(.55+nz*.9),0.,1.);
  col=mix(col,vec3(.82,.88,.9)*(uAmbient*.8+uSunColor*.25),foam);
  float alpha=clamp(.34+dk*.62+fres*.6+foam,0.,1.)*smoothstep(-.05,.12,depth);
  float ff=1.-exp(-uFogDensity*uFogDensity*vFogDepth*vFogDepth);
  col=mix(col,uFogColor,ff);
  gl_FragColor=vec4(col,alpha);
}`;

export class Water {
  mesh: THREE.Mesh;
  private mat: THREE.ShaderMaterial;
  private rt: THREE.WebGLRenderTarget;
  private mirror = new THREE.PerspectiveCamera();
  private texMatrix = new THREE.Matrix4();
  private ripples: THREE.Vector4[] = [];
  private next = 0;
  reflectionScale = 0.5;
  private waterQuality = 0.8;
  private falls: THREE.Mesh[] = [];

  constructor(scene: THREE.Scene) {
    // dense near the camera, coarse far away
    const seg = 180;
    const geo = new THREE.PlaneGeometry(2, 2, seg, seg);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const u = pos.getX(i), v = pos.getZ(i);
      const f = (a: number) => Math.sign(a) * (Math.abs(a) * 90 + Math.abs(a) ** 3 * 810);
      pos.setXYZ(i, f(u), 0, f(v));
    }
    for (let i = 0; i < MAX_RIPPLE; i++) this.ripples.push(new THREE.Vector4());
    this.rt = new THREE.WebGLRenderTarget(512, 512, { type: THREE.HalfFloatType });
    this.mat = new THREE.ShaderMaterial({
      vertexShader: vert, fragmentShader: frag, transparent: true,
      uniforms: {
        uTime: G.time, uAmp: waveAmp, uTexMatrix: { value: this.texMatrix },
        uN1: { value: tex('water1') }, uN2: { value: tex('water2') }, uRefl: { value: this.rt.texture }, uHeight: { value: heightTexture() },
        uRain: { value: 0 }, uUseRefl: { value: 1 }, uFogDensity: { value: 0.002 }, uQuality: { value: this.waterQuality }, uFogColor: { value: new THREE.Color() },
        uSunColor: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uZenith: { value: new THREE.Color() },
        uHorizon: { value: new THREE.Color() }, uAmbient: { value: new THREE.Color() }, uRipples: { value: this.ripples },
      },
    });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    scene.add(this.mesh);
    this.buildFalls(scene);
  }

  private buildFalls(scene: THREE.Scene) {
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uTime: G.time, uLight: { value: new THREE.Color(1, 1, 1) }, uFogColor: this.mat?.uniforms.uFogColor ?? { value: new THREE.Color() }, uFogDensity: this.mat?.uniforms.uFogDensity ?? { value: 0.002 }, uScroll: { value: 1 } },
      vertexShader: `varying vec2 vUv; varying float vD; uniform float uTime;
        void main(){ vUv=uv; vec3 p=position; p.x+=sin(uv.y*23.+uTime*7.+uv.x*11.)*.12;
        vec4 mv=modelViewMatrix*vec4(p,1.); vD=-mv.z; gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `uniform float uTime,uFogDensity; uniform vec3 uLight,uFogColor; varying vec2 vUv; varying float vD;
        float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
        float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
        void main(){
          float s=n(vec2(vUv.x*26.,vUv.y*5.+uTime*3.2))*.55+n(vec2(vUv.x*60.,vUv.y*11.+uTime*6.))*.45;
          float edge=smoothstep(0.,.16,vUv.x)*smoothstep(1.,.84,vUv.x);
          float foam=smoothstep(.35,.8,s+(1.-vUv.y)*.25);
          vec3 col=mix(vec3(.16,.38,.42),vec3(.93,.97,1.),foam)*uLight;
          float a=edge*(.5+foam*.5);
          col=mix(col,uFogColor,1.-exp(-uFogDensity*uFogDensity*vD*vD));
          gl_FragColor=vec4(col,a);
        }`,
    });
    const sheet = (x: number, z: number, width: number, top: number, facing: number, reach: number) => {
      const g = new THREE.PlaneGeometry(width, 1, 12, 24);
      const p = g.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        const u = p.getY(i) + 0.5; // 1 = top
        const fall = 1 - u;
        p.setXYZ(i, p.getX(i) * (1 + fall * 0.25), top - (top + 0.4) * fall ** 1.6, reach * Math.sqrt(fall));
      }
      const m = new THREE.Mesh(g, mat);
      m.position.set(x, 0, z);
      m.rotation.y = facing;
      m.renderOrder = 2;
      scene.add(m);
      this.falls.push(m);
    };
    sheet(FALLS.poolX - 18.5, FALLS.z, 6.5, FALLS.topY - 0.5, Math.PI / 2, 5);
    sheet(FALLS.poolX - 19.5, FALLS.z + 1.5, 4, FALLS.topY - 1, Math.PI / 2, 4);
    sheet(HEAD_FALLS.x, HEAD_FALLS.z - 16, 18, Math.max(12, ground(HEAD_FALLS.x, HEAD_FALLS.z - 22) - 0.5), 0, 15);
    sheet(HEAD_FALLS.x - 9, HEAD_FALLS.z - 15, 7, Math.max(10, ground(HEAD_FALLS.x - 9, HEAD_FALLS.z - 21) - 0.5), 0.2, 13);
    // stream on the plateau
    const sg = new THREE.PlaneGeometry(1, 1, 60, 1);
    const sp = sg.attributes.position as THREE.BufferAttribute;
    const uv = sg.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < sp.count; i++) {
      const t = sp.getX(i) + 0.5;
      const x = FALLS.poolX - 18 - (1 - t) * 95;
      const dz = 3 * Math.sin((x - FALLS.poolX) / 14) * Math.min(1, Math.max(0, (FALLS.poolX - 20 - x) / 20));
      const side = sp.getY(i);
      sp.setXYZ(i, x, FALLS.topY - 0.45, FALLS.z + dz + side * 7);
      uv.setXY(i, side + 0.5, t * 12);
    }
    const s = new THREE.Mesh(sg, mat);
    s.renderOrder = 2;
    scene.add(s);
  }

  addRipple(x: number, z: number, strength = 1) {
    this.ripples[this.next].set(x, z, 0, strength);
    this.next = (this.next + 1) % MAX_RIPPLE;
  }

  setQuality(scale: number, quality = this.waterQuality) {
    this.reflectionScale = scale;
    this.waterQuality = quality;
    this.mat.uniforms.uQuality.value = quality;
    this.mat.uniforms.uUseRefl.value = scale > 0 ? 1 : 0;
  }

  update(dt: number, camera: THREE.Camera, sky: Sky, fogDensity: number) {
    for (const r of this.ripples) if (r.w > 0) { r.z += dt; if (r.z > 3) r.w = 0; }
    waveAmp.value += (sky.weather.wave - waveAmp.value) * Math.min(1, dt);
    const u = this.mat.uniforms;
    u.uRain.value = sky.weather.rain;
    u.uFogDensity.value = fogDensity;
    u.uFogColor.value.copy(sky.fogColor);
    u.uSunColor.value.copy(sky.sun.color).multiplyScalar(Math.min(1, sky.sun.intensity / 2.4));
    u.uSunDir.value.copy(sky.lightDir);
    u.uZenith.value.copy(sky.zenith);
    u.uHorizon.value.copy(sky.horizon);
    const amb = u.uAmbient.value as THREE.Color;
    amb.copy(sky.horizon).multiplyScalar(0.8).addScalar(0.25 * (1 - sky.night));
    const fm = this.falls[0]?.material as THREE.ShaderMaterial | undefined;
    if (fm) {
      fm.uniforms.uLight.value.copy(amb).multiplyScalar(1.05);
      fm.uniforms.uFogColor.value.copy(sky.fogColor);
      fm.uniforms.uFogDensity.value = fogDensity;
    }
    this.mesh.position.set(Math.round(camera.position.x / 2) * 2, 0, Math.round(camera.position.z / 2) * 2);
  }

  /** Planar reflection: render the scene from a camera mirrored about y = 0 */
  renderReflection(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, w: number, h: number) {
    if (this.reflectionScale <= 0 || camera.position.y < 0.1) return;
    const rw = Math.max(64, Math.round(w * this.reflectionScale)), rh = Math.max(64, Math.round(h * this.reflectionScale));
    if (this.rt.width !== rw || this.rt.height !== rh) this.rt.setSize(rw, rh);
    const m = this.mirror;
    const dir = camera.getWorldDirection(new THREE.Vector3());
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
    m.position.set(camera.position.x, -camera.position.y, camera.position.z);
    m.up.set(up.x, -up.y, up.z);
    m.lookAt(m.position.x + dir.x, m.position.y - dir.y, m.position.z + dir.z);
    m.near = camera.near;
    m.far = camera.far;
    m.updateMatrixWorld();
    m.projectionMatrix.copy(camera.projectionMatrix);
    this.texMatrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(m.projectionMatrix).multiply(m.matrixWorldInverse);
    const clip = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.15);
    this.mesh.visible = false;
    renderer.clippingPlanes = [clip];
    const auto = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(this.rt);
    renderer.clear();
    renderer.render(scene, m);
    renderer.setRenderTarget(null);
    renderer.clippingPlanes = [];
    renderer.shadowMap.autoUpdate = auto;
    this.mesh.visible = true;
  }
}
