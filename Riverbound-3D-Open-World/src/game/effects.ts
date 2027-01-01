import * as THREE from 'three';
import { G } from './assets';

/** Pooled point-sprite particles (splashes, foam, mist, smoke, sparks) */
export class Particles {
  points: THREE.Points;
  private pos: Float32Array;
  private vel: Float32Array;
  private data: Float32Array; // life, maxLife, size, gravity
  private attr: Float32Array; // size, alpha
  private col: Float32Array;
  private next = 0;
  limit: number;
  light = { value: new THREE.Color(1, 1, 1) };

  constructor(scene: THREE.Scene, private max = 2200) {
    this.limit = max;
    this.pos = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3);
    this.data = new Float32Array(max * 4);
    this.attr = new Float32Array(max * 2);
    this.col = new Float32Array(max * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('attr', new THREE.BufferAttribute(this.attr, 2));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, vertexColors: true,
      uniforms: { uLight: this.light, uScale: { value: 600 } },
      vertexShader: `attribute vec2 attr; varying vec4 vC; uniform float uScale; uniform vec3 uLight;
        void main(){ vec4 mv=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mv;
        gl_PointSize=min(160., attr.x*uScale/max(1.,-mv.z)); vC=vec4(color*uLight,attr.y*smoothstep(1.,4.,-mv.z)); }`,
      fragmentShader: `varying vec4 vC; void main(){ float d=length(gl_PointCoord-.5)*2.; if(d>1.) discard;
        gl_FragColor=vec4(vC.rgb, vC.a*pow(1.-d,1.4)); }`,
    });
    this.points = new THREE.Points(g, m);
    this.points.frustumCulled = false;
    this.points.renderOrder = 3;
    scene.add(this.points);
  }

  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, gravity = 9, color = 0xe8f4ff, alpha = 0.8) {
    const i = this.next;
    this.next = (this.next + 1) % this.limit;
    this.pos.set([x, y, z], i * 3);
    this.vel.set([vx, vy, vz], i * 3);
    this.data.set([life, life, size, gravity], i * 4);
    this.attr.set([size, alpha], i * 2);
    this.col.set([((color >> 16) & 255) / 255, ((color >> 8) & 255) / 255, (color & 255) / 255], i * 3);
  }

  splash(x: number, y: number, z: number, count: number, power = 1) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * 6.28, s = Math.random() * 2 * power;
      this.emit(x + Math.cos(a) * 0.4, y, z + Math.sin(a) * 0.4, Math.cos(a) * s, 1.5 + Math.random() * 3.5 * power, Math.sin(a) * s, 0.5 + Math.random() * 0.6, 0.1 + Math.random() * 0.22);
    }
  }

  update(dt: number) {
    for (let i = 0; i < this.max; i++) {
      const j = i * 4;
      if (this.data[j] <= 0) { this.attr[i * 2 + 1] = 0; continue; }
      this.data[j] -= dt;
      const k = i * 3;
      this.vel[k + 1] -= this.data[j + 3] * dt;
      this.pos[k] += this.vel[k] * dt;
      this.pos[k + 1] += this.vel[k + 1] * dt;
      this.pos[k + 2] += this.vel[k + 2] * dt;
      const t = Math.max(0, this.data[j] / this.data[j + 1]);
      this.attr[i * 2] = this.data[j + 2] * (this.data[j + 3] < 0.5 ? 2.2 - t * 1.2 : 1);
      this.attr[i * 2 + 1] = Math.min(this.attr[i * 2 + 1], t * 1.4);
      if (this.data[j + 3] > 1 && this.pos[k + 1] < -0.2) this.data[j] = 0;
    }
    const g = this.points.geometry;
    g.attributes.position.needsUpdate = true;
    g.attributes.attr.needsUpdate = true;
    g.attributes.color.needsUpdate = true;
  }
}

/** GPU rain streaks in a box around the camera */
export class Rain {
  mesh: THREE.LineSegments;
  private u = { uTime: G.time, uCam: { value: new THREE.Vector3() }, uAlpha: { value: 0 }, uWind: { value: 0 } };
  private max = 5000;
  density = 1;

  constructor(scene: THREE.Scene) {
    const p = new Float32Array(this.max * 6);
    const e = new Float32Array(this.max * 2);
    for (let i = 0; i < this.max; i++) {
      const x = Math.random(), y = Math.random(), z = Math.random();
      p.set([x, y, z, x, y, z], i * 6);
      e[i * 2 + 1] = 1;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setAttribute('tip', new THREE.BufferAttribute(e, 1));
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: this.u,
      vertexShader: `attribute float tip; uniform float uTime,uWind; uniform vec3 uCam; varying float vA;
        void main(){ vec3 box=vec3(50.,30.,50.); vec3 p=position*box; p.y-=uTime*24.; p.x+=uTime*uWind*6.;
        p=mod(p-uCam+box*.5,box)-box*.5+uCam; p+=tip*vec3(uWind*.22,-.85,0.);
        vA=tip; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: `uniform float uAlpha; varying float vA; void main(){ gl_FragColor=vec4(.7,.78,.9,uAlpha*(1.-vA*.7)); }`,
    });
    this.mesh = new THREE.LineSegments(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
    scene.add(this.mesh);
  }

  update(cam: THREE.Vector3, amount: number, wind: number, night: number) {
    this.u.uCam.value.copy(cam);
    this.u.uWind.value = wind;
    this.u.uAlpha.value = (0.22 + amount * 0.25) * (1 - night * 0.5);
    this.mesh.visible = amount > 0.02;
    this.mesh.geometry.setDrawRange(0, Math.floor(this.max * amount * this.density) * 2);
  }
}

/* ------------------------------ post processing ----------------------------- */
const quadVert = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;

export class Post {
  private scene = new THREE.Scene();
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private quad: THREE.Mesh;
  main: THREE.WebGLRenderTarget;
  private bloomA: THREE.WebGLRenderTarget[] = [];
  private bright: THREE.ShaderMaterial;
  private blur: THREE.ShaderMaterial;
  private final: THREE.ShaderMaterial;
  high = true;
  bloom = true;

  constructor(private renderer: THREE.WebGLRenderer) {
    this.main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    this.main.depthTexture = new THREE.DepthTexture(4, 4);
    for (let i = 0; i < 6; i++) this.bloomA.push(new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }));
    const sm = (frag: string, uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ vertexShader: quadVert, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false });
    this.bright = sm(`uniform sampler2D tSrc; varying vec2 vUv;
      void main(){ vec3 c=texture2D(tSrc,vUv).rgb; float l=max(c.r,max(c.g,c.b)); gl_FragColor=vec4(min(c*smoothstep(.95,2.2,l),vec3(6.)),1.); }`, { tSrc: { value: null } });
    this.blur = sm(`uniform sampler2D tSrc; uniform vec2 uD; varying vec2 vUv;
      void main(){ vec3 c=texture2D(tSrc,vUv).rgb*.227;
      c+=(texture2D(tSrc,vUv+uD*1.385).rgb+texture2D(tSrc,vUv-uD*1.385).rgb)*.316;
      c+=(texture2D(tSrc,vUv+uD*3.23).rgb+texture2D(tSrc,vUv-uD*3.23).rgb)*.07;
      gl_FragColor=vec4(c,1.); }`, { tSrc: { value: null }, uD: { value: new THREE.Vector2() } });
    this.final = sm(/* glsl */ `
      uniform sampler2D tSrc,tB1,tB2,tB3,tDepth; uniform vec2 uSun,uRes; uniform vec3 uRayColor;
      uniform float uTime,uBlur,uBloom,uRays,uAO,uNear,uFar,uExposure,uDamage,uUnder;
      varying vec2 vUv;
      float rnd(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      float lin(float d){ return (2.*uNear*uFar)/(uFar+uNear-(d*2.-1.)*(uFar-uNear)); }
      vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
      void main(){
        vec2 uv=vUv; vec2 c=uv-.5;
        vec3 col=texture2D(tSrc,uv).rgb;
        if(uBlur>.001){ // speed-dependent radial motion blur
          vec3 s=col; for(int i=1;i<7;i++) s+=texture2D(tSrc,uv-c*uBlur*float(i)*.012*smoothstep(.12,.6,length(c))).rgb;
          col=s/7.;
        }
        if(uAO>0.){ // screen-space ambient occlusion from depth
          float d=lin(texture2D(tDepth,uv).r);
          if(d<90.){
            float occ=0.; float rad=clamp(22./d,2.,38.);
            float a=rnd(uv*uRes)*6.28;
            for(int i=0;i<6;i++){
              float r=rad*(.35+float(i)*.13); a+=2.4;
              vec2 o=vec2(cos(a),sin(a))*r/uRes;
              float d1=lin(texture2D(tDepth,uv+o).r), d2=lin(texture2D(tDepth,uv-o).r);
              float curv=d-(d1+d2)*.5;
              occ+=clamp(curv*3.,0.,1.)*smoothstep(1.6,.4,curv);
            }
            col*=1.-occ/6.*uAO*(1.-d/90.);
          }
        }
        col+=(texture2D(tB1,uv).rgb*.35+texture2D(tB2,uv).rgb*.35+texture2D(tB3,uv).rgb*.4)*uBloom;
        if(uRays>0.){ // volumetric-looking light shafts toward the sun
          vec2 d=(uSun-uv)/28.; vec2 p=uv+d*rnd(uv*uRes+uTime); float acc=0.,w=1.;
          for(int i=0;i<28;i++){
            if(p.x>0.&&p.x<1.&&p.y>0.&&p.y<1.) acc+=step(.999999,texture2D(tDepth,p).r)*w;
            p+=d; w*=.94;
          }
          float fall=smoothstep(1.1,0.,length((uv-uSun)*vec2(uRes.x/uRes.y,1.)));
          col+=uRayColor*acc/14.*fall*uRays;
        }
        col=aces(col*uExposure);
        float l=dot(col,vec3(.299,.587,.114));
        col=mix(vec3(l),col,1.08);
        col*=1.-dot(c,c)*.55;
        col=mix(col,col*vec3(1.,.35,.3),uDamage*smoothstep(.1,.7,length(c)));
        col=mix(col,col*vec3(.35,.75,.85),uUnder);
        col=pow(col,vec3(1./2.2));
        col+=(rnd(uv+fract(uTime))-.5)*.028;
        gl_FragColor=vec4(col,1.);
      }`, {
      tSrc: { value: null }, tB1: { value: null }, tB2: { value: null }, tB3: { value: null }, tDepth: { value: null },
      uSun: { value: new THREE.Vector2() }, uRes: { value: new THREE.Vector2(1, 1) }, uRayColor: { value: new THREE.Color() },
      uTime: G.time, uBlur: { value: 0 }, uBloom: { value: 0.6 }, uRays: { value: 0 }, uAO: { value: 0 }, uNear: { value: 0.3 }, uFar: { value: 1600 },
      uExposure: { value: 1 }, uDamage: { value: 0 }, uUnder: { value: 0 },
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.bright);
    this.scene.add(this.quad);
  }

  get uniforms() { return this.final.uniforms; }

  setSize(w: number, h: number, high: boolean, samples = high ? 4 : 0) {
    this.high = high;
    if (this.main.samples !== samples) {
      this.main.dispose();
      this.main.samples = samples;
    }
    this.main.setSize(w, h);
    for (let i = 0; i < 3; i++) {
      const s = 2 << i;
      this.bloomA[i * 2].setSize(Math.max(2, w / s | 0), Math.max(2, h / s | 0));
      this.bloomA[i * 2 + 1].setSize(Math.max(2, w / s | 0), Math.max(2, h / s | 0));
    }
    this.final.uniforms.uRes.value.set(w, h);
  }

  private pass(mat: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null) {
    this.quad.material = mat;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.scene, this.cam);
  }

  render() {
    const u = this.final.uniforms;
    if (this.bloom) {
      let src = this.main.texture;
      for (let i = 0; i < 3; i++) {
        const a = this.bloomA[i * 2], b = this.bloomA[i * 2 + 1];
        if (i === 0) {
          this.bright.uniforms.tSrc.value = src;
          this.pass(this.bright, a);
          src = a.texture;
        }
        this.blur.uniforms.tSrc.value = src;
        this.blur.uniforms.uD.value.set(1 / b.width, 0);
        this.pass(this.blur, b);
        this.blur.uniforms.tSrc.value = b.texture;
        this.blur.uniforms.uD.value.set(0, 1 / a.height);
        this.pass(this.blur, a);
        src = a.texture;
      }
    }
    u.tSrc.value = this.main.texture;
    u.tDepth.value = this.main.depthTexture;
    u.tB1.value = this.bloomA[0].texture;
    u.tB2.value = this.bloomA[2].texture;
    u.tB3.value = this.bloomA[4].texture;
    u.uBloom.value = this.bloom ? 0.55 : 0;
    this.pass(this.final, null);
  }
}
