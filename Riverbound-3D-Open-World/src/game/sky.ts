import * as THREE from 'three';
import { clamp, lerp, smooth } from './terrain';
import { G } from './assets';

export type WeatherName = 'sunny' | 'cloudy' | 'mist' | 'fog' | 'rain' | 'heavy rain' | 'storm';
export interface Weather { cloud: number; fog: number; rain: number; wind: number; dim: number; wave: number; mist: number }
export const WEATHERS: Record<WeatherName, Weather> = {
  sunny: { cloud: 0.25, fog: 0.0017, rain: 0, wind: 0.35, dim: 0, wave: 0.5, mist: 0 },
  cloudy: { cloud: 0.72, fog: 0.0024, rain: 0, wind: 0.6, dim: 0.35, wave: 0.8, mist: 0 },
  mist: { cloud: 0.45, fog: 0.0065, rain: 0, wind: 0.15, dim: 0.22, wave: 0.3, mist: 1 },
  fog: { cloud: 0.8, fog: 0.017, rain: 0, wind: 0.1, dim: 0.4, wave: 0.25, mist: 0.6 },
  rain: { cloud: 0.88, fog: 0.005, rain: 0.45, wind: 0.75, dim: 0.52, wave: 1, mist: 0.2 },
  'heavy rain': { cloud: 0.96, fog: 0.0085, rain: 1, wind: 1, dim: 0.66, wave: 1.35, mist: 0.3 },
  storm: { cloud: 1, fog: 0.0075, rain: 0.9, wind: 1.8, dim: 0.76, wave: 2.1, mist: 0.1 },
};

const skyVert = `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position = p.xyww; }`;
const skyFrag = /* glsl */ `
uniform vec3 uZenith,uHorizon,uSunColor,uSunDir,uCloudColor,uCloudShade,uGround;
uniform float uCloud,uTime,uStars,uFlash,uDisc;
varying vec3 vDir;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n(p);p=p*2.07+vec2(3.1,1.7);a*=.5;}return s;}
void main(){
  vec3 d=normalize(vDir);
  float up=max(d.y,0.);
  vec3 col=mix(uHorizon,uZenith,pow(up,.5));
  float sd=max(dot(d,uSunDir),0.);
  col+=uSunColor*(pow(sd,8.)*.22+pow(sd,90.)*.55)*(1.-uCloud*.7);
  col+=uSunColor*smoothstep(.99955,.99975,sd)*22.*uDisc*(1.-uCloud*.92);
  // moon
  float md=max(dot(d,-uSunDir),0.);
  col+=vec3(.75,.82,1.)*(smoothstep(.9997,.99982,md)*3.+pow(md,300.)*.25)*uStars*(1.-uCloud*.8);
  if(d.y>0.){
    vec3 g=floor(d*260.);
    float s=step(.9972,h(g.xy+g.z*17.3));
    col+=vec3(s)*uStars*(1.-uCloud)*(.5+.5*sin(uTime*2.+g.x))*smoothstep(0.,.25,d.y);
    vec2 uv=d.xz/(d.y+.16)*1.35+vec2(uTime*.006,uTime*.0025);
    float f=fbm(uv);
    float c=smoothstep(1.02-uCloud*.85,1.22-uCloud*.6,f+fbm(uv*3.1)*.28);
    float shade=fbm(uv+uSunDir.xz*.12);
    vec3 cc=mix(uCloudColor,uCloudShade,smoothstep(.35,.75,shade)*.9+uCloud*.1);
    cc+=uSunColor*pow(sd,6.)*.45*(1.-smoothstep(.4,.8,shade));
    col=mix(col,cc,c*smoothstep(0.,.14,d.y));
  }
  col=mix(col,uGround,smoothstep(0.,-.25,d.y));
  col+=uFlash*vec3(.8,.85,1.);
  gl_FragColor=vec4(col,1.);
}`;

const C = (h: string) => new THREE.Color(h);

export class Sky {
  sun = new THREE.DirectionalLight(0xffffff, 3);
  hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 0.8);
  sunDir = new THREE.Vector3(0, 1, 0);
  lightDir = new THREE.Vector3(0, 1, 0);
  fogColor = new THREE.Color();
  sunColor = new THREE.Color();
  zenith = new THREE.Color();
  horizon = new THREE.Color();
  flash = 0;
  night = 0;
  time = 9.2; // hours
  weather: Weather = { ...WEATHERS.sunny };
  target: WeatherName = 'sunny';
  mesh: THREE.Mesh;
  private mat: THREE.ShaderMaterial;
  private envScene = new THREE.Scene();
  private pmrem: THREE.PMREMGenerator;
  private envRT: THREE.WebGLRenderTarget | null = null;
  private envTimer = 0;

  constructor(private scene: THREE.Scene, renderer: THREE.WebGLRenderer) {
    this.mat = new THREE.ShaderMaterial({
      vertexShader: skyVert, fragmentShader: skyFrag, side: THREE.BackSide, depthWrite: false,
      uniforms: {
        uZenith: { value: this.zenith }, uHorizon: { value: this.horizon }, uSunColor: { value: this.sunColor },
        uSunDir: { value: this.sunDir }, uCloudColor: { value: C('#fff') }, uCloudShade: { value: C('#888') },
        uGround: { value: C('#333') }, uCloud: { value: 0.3 }, uTime: G.time, uStars: { value: 0 }, uFlash: { value: 0 }, uDisc: { value: 1 },
      },
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 20), this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1;
    scene.add(this.mesh, this.sun, this.sun.target, this.hemi);
    this.envScene.add(new THREE.Mesh(this.mesh.geometry, this.mat));
    this.pmrem = new THREE.PMREMGenerator(renderer);
    scene.fog = new THREE.FogExp2(0x99aabb, 0.002);
    const s = this.sun.shadow;
    s.bias = -0.0004;
    s.normalBias = 0.05;
  }

  setShadows(size: number, extent: number) {
    const s = this.sun.shadow;
    this.sun.castShadow = size > 0;
    if (size <= 0) return;
    if (s.mapSize.x !== size) {
      s.map?.dispose();
      s.map = null;
      s.mapSize.set(size, size);
    }
    Object.assign(s.camera, { left: -extent, right: extent, top: extent, bottom: -extent, near: 1, far: 400 });
    s.camera.updateProjectionMatrix();
  }

  get label() {
    const h = Math.floor(this.time), m = Math.floor((this.time % 1) * 60);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  update(dt: number, focus: THREE.Vector3, camera: THREE.Camera) {
    const t = WEATHERS[this.target];
    const k = 1 - Math.exp(-dt * 0.25);
    for (const key of Object.keys(t) as (keyof Weather)[]) this.weather[key] = lerp(this.weather[key], t[key], k);
    const w = this.weather;

    // sun path: rises in the east at 6h, sets in the west at 19h
    const a = ((this.time - 6) / 13) * Math.PI;
    const ang = this.time >= 6 && this.time <= 19 ? a : Math.PI + (((this.time - 19 + 24) % 24) / 11) * Math.PI;
    this.sunDir.set(Math.cos(ang), Math.sin(ang) * 0.86, 0.42).normalize();
    const el = this.sunDir.y;
    const day = smooth(-0.08, 0.22, el);
    const dusk = (1 - smooth(0.05, 0.5, Math.abs(el))) * smooth(-0.2, 0.0, el);
    this.night = 1 - day;

    this.zenith.set('#03060f').lerp(C('#2568c4'), day).lerp(C('#3b4a85'), dusk * 0.6);
    this.horizon.set('#0b1426').lerp(C('#a9cbe8'), day).lerp(C('#ff9a55'), dusk * 0.85);
    const grey = C('#8a939c').multiplyScalar(0.08 + day * 0.7);
    this.zenith.lerp(grey.clone().multiplyScalar(0.65), w.dim);
    this.horizon.lerp(grey, w.dim);
    this.sunColor.set('#fff1dc').lerp(C('#ff8a3a'), dusk);
    if (el < -0.02) this.sunColor.set('#000000');

    // key light: sun by day, moon by night (always consistent with the sky)
    const moon = el < 0.02;
    this.lightDir.copy(this.sunDir);
    if (moon) this.lightDir.negate();
    this.lightDir.y = Math.max(this.lightDir.y, 0.12);
    this.lightDir.normalize();
    this.sun.color.copy(moon ? C('#8fa8ff') : this.sunColor);
    this.sun.intensity = moon ? 0.55 * (1 - w.dim) * smooth(0.02, -0.15, el) : 3.4 * smooth(0.0, 0.2, el) * (1 - w.dim * 0.88);
    const snap = 2;
    const fx = Math.round(focus.x / snap) * snap, fz = Math.round(focus.z / snap) * snap;
    this.sun.position.set(fx, focus.y, fz).addScaledVector(this.lightDir, 180);
    this.sun.target.position.set(fx, focus.y, fz);

    this.hemi.color.copy(this.zenith).lerp(C('#ffffff'), 0.4);
    this.hemi.groundColor.set('#4d4a34');
    this.hemi.intensity = lerp(0.55, 0.65 + w.dim * 0.5, day) + this.flash * 3;

    this.fogColor.copy(this.horizon).lerp(this.zenith, 0.18);
    const fog = this.scene.fog as THREE.FogExp2;
    fog.color.copy(this.fogColor);
    // morning valley mist
    const dawn = Math.max(0, 1 - Math.abs(this.time - 6.3) / 1.6);
    fog.density = w.fog + dawn * 0.002;

    const u = this.mat.uniforms;
    u.uCloud.value = w.cloud;
    u.uCloudColor.value.set('#ffffff').lerp(C('#ffb884'), dusk).multiplyScalar(0.07 + day * 0.95 * (1 - w.dim * 0.55));
    u.uCloudShade.value.set('#7c8aa6').multiplyScalar(0.06 + day * 0.85 * (1 - w.dim * 0.6));
    u.uGround.value.copy(this.fogColor).multiplyScalar(0.55);
    u.uStars.value = clamp(this.night * 1.2 - 0.1);
    u.uFlash.value = this.flash;
    this.mesh.position.copy(camera.position);

    G.wind.value = 0.12 + w.wind * 0.3;
    G.wet.value = lerp(G.wet.value, clamp(w.rain * 1.5), 1 - Math.exp(-dt * 0.15));

    // image-based lighting from the current sky (HDR), refreshed periodically
    this.envTimer -= dt;
    if (this.envTimer <= 0) {
      this.envTimer = 4;
      this.refreshEnv();
    }
    this.scene.environmentIntensity = 0.55 + day * 0.25;
  }

  refreshEnv() {
    const u = this.mat.uniforms;
    u.uDisc.value = 0;
    const old = this.envRT;
    this.envRT = this.pmrem.fromScene(this.envScene, 0, 1, 1000);
    this.scene.environment = this.envRT.texture;
    old?.dispose();
    u.uDisc.value = 1;
  }
}
