import * as THREE from '../../vendor/three.module.min.js';

/**
 * 2.5D 像素管线：
 *  1. 正交相机以低分辨率渲染 3D 场景（约 360 行）
 *  2. 用深度图描边：轮廓压暗、棱角提亮，得到像素画的“线条”
 *  3. 整数倍放大到屏幕；相机按像素对齐，余量在放大时补回，移动时画面不会闪烁
 */
const TILT = (43 * Math.PI) / 180; // 俯视角：越小越能看清角色的脸
const VS = 'void main(){gl_Position=vec4(position.xy,0.,1.);}';

export class PixelRenderer {
  constructor(canvas) {
    const r = (this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }));
    r.setPixelRatio(1);
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.info.autoReset = false;
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 90);
    this.cam.rotation.x = -TILT;
    this.right = new THREE.Vector3(1, 0, 0);
    this.up = new THREE.Vector3(0, Math.cos(TILT), -Math.sin(TILT));
    this.fwd = new THREE.Vector3(0, -Math.sin(TILT), -Math.cos(TILT));
    this.quality = 1;
    /** 画面上下被按键、状态栏占掉的部分（CSS 像素），主角站在剩下区域的中间；e 是指引箭头要让开的顶部高度，r 是走到地图最右边时让给按键的宽度 */
    this.pad = { t: 0, b: 0, e: 0, r: 0 };
    this.sin = Math.sin(TILT);
    this.target = new THREE.Vector3();
    this.off = new THREE.Vector2();
    this.flash = 0;

    const quad = new THREE.BufferGeometry();
    quad.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.postMat = new THREE.ShaderMaterial({
      vertexShader: VS, depthTest: false, depthWrite: false,
      uniforms: { c: { value: null }, d: { value: null }, range: { value: 89 }, sat: { value: 1 }, tint: { value: new THREE.Vector4(1, 1, 1, 0) }, res: { value: new THREE.Vector2() } },
      fragmentShader: `uniform sampler2D c,d;uniform float range,sat;uniform vec4 tint;uniform vec2 res;
        float D(ivec2 p){return texelFetch(d,p,0).r*range;}
        void main(){ivec2 p=ivec2(gl_FragCoord.xy);vec3 k=texelFetch(c,p,0).rgb;
          float z=D(p),l=D(p+ivec2(-1,0)),r=D(p+ivec2(1,0)),u=D(p+ivec2(0,1)),b=D(p+ivec2(0,-1));
          float lap=l+r+u+b-4.*z;
          float far=max(max(l,r),max(u,b))-z;
          float sil=smoothstep(.28,.6,far)*step(.2,lap);
          float crease=step(.05,lap)*(1.-step(.3,lap));
          k*=mix(1.,.42,sil);
          k=mix(k,k*1.16+.02,crease*(1.-sil));
          float g=dot(k,vec3(.3,.59,.11));k=mix(vec3(g),k,sat);
          vec2 q=gl_FragCoord.xy/res-.5;k*=1.-dot(q,q)*.22;
          k=mix(k,tint.rgb,tint.a);
          k=mix(k*12.92,1.055*pow(max(k,vec3(0.)),vec3(1./2.4))-.055,step(.0031308,k));
          gl_FragColor=vec4(k,1.);}`,
    });
    this.blitMat = new THREE.ShaderMaterial({
      vertexShader: VS, depthTest: false, depthWrite: false,
      uniforms: { c: { value: null }, s: { value: 3 }, o: { value: new THREE.Vector2() }, m: { value: new THREE.Vector2() } },
      fragmentShader: `uniform sampler2D c;uniform float s;uniform vec2 o,m;
        void main(){ivec2 p=ivec2(floor((gl_FragCoord.xy+o)/s));gl_FragColor=texelFetch(c,clamp(p,ivec2(0),ivec2(m)-1),0);}`,
    });
    this.qScene = new THREE.Scene();
    this.quad = new THREE.Mesh(quad, this.postMat);
    this.quad.frustumCulled = false;
    this.qScene.add(this.quad);
    this.qCam = new THREE.Camera();
    this.resize();
  }
  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const w = Math.max(2, Math.round(innerWidth * dpr)), h = Math.max(2, Math.round(innerHeight * dpr));
    this.css = 1 / dpr;
    const lines = this.quality ? 360 : 260;
    this.s = Math.max(1, Math.round(Math.min(h, w * 1.1) / lines));
    this.r.setSize(w, h, false);
    // 四周多渲染 2 个像素，给亚像素补偿留边
    this.lw = Math.ceil(w / this.s) + 4;
    this.lh = Math.ceil(h / this.s) + 4;
    this.w = w; this.h = h;
    // 横屏按高度取景，竖屏按宽度取景：手机竖着拿也看得清角色
    this.ppu = Math.max(12, Math.round(Math.min(this.lh / 13.2, this.lw / 11.6)));
    for (const t of [this.rt, this.rt2]) { t?.depthTexture?.dispose(); t?.dispose(); }
    const o = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false };
    this.rt = new THREE.WebGLRenderTarget(this.lw, this.lh, { ...o, type: THREE.HalfFloatType });
    this.rt.depthTexture = new THREE.DepthTexture(this.lw, this.lh, THREE.UnsignedIntType);
    this.rt2 = new THREE.WebGLRenderTarget(this.lw, this.lh, { ...o, depthBuffer: false });
    const hw = this.lw / this.ppu / 2, hh = this.lh / this.ppu / 2;
    Object.assign(this.cam, { left: -hw, right: hw, top: hh, bottom: -hh });
    this.cam.updateProjectionMatrix();
    this.viewW = w / this.s / this.ppu; this.viewH = h / this.s / this.ppu;
  }
  /** 上下留白换算成世界单位：[可见高度, 镜头要往下挪多少] */
  frameZ() { const k = this.ppu * this.s * this.css * this.sin; return [(innerHeight - this.pad.t - this.pad.b) / k, (this.pad.b - this.pad.t) / 2 / k]; }
  /** 对准世界坐标 t；内部对齐到像素网格 */
  look(t, sx = 0, sy = 0) {
    this.target.copy(t);
    const u = this.ppu, a = t.dot(this.right) + sx, b = t.dot(this.up) + sy, f = t.dot(this.fwd);
    const ra = Math.round(a * u) / u, rb = Math.round(b * u) / u;
    this.off.set((a - ra) * u * this.s, (b - rb) * u * this.s);
    this.cam.position.set(0, 0, 0).addScaledVector(this.right, ra).addScaledVector(this.up, rb).addScaledVector(this.fwd, f - 42);
    this.a = a; this.b = b;
  }
  /** 世界 → 屏幕 CSS 像素 */
  project(x, y, z, out = {}) {
    const a = x - this.a, b = y * this.up.y + z * this.up.z - this.b, k = this.ppu * this.s * this.css;
    out.x = innerWidth / 2 + a * k; out.y = innerHeight / 2 - b * k;
    return out;
  }
  /** 屏幕 CSS 像素 → 高度为 y 的水平面上的世界坐标 */
  unproject(px, py, y, out = {}) {
    const k = this.ppu * this.s * this.css;
    out.x = this.a + (px - innerWidth / 2) / k;
    const b = this.b - (py - innerHeight / 2) / k;
    out.z = (b - y * this.up.y) / this.up.z;
    return out;
  }
  render(scene) {
    const r = this.r;
    r.info.reset();
    r.setRenderTarget(this.rt);
    r.render(scene, this.cam);
    const p = this.postMat.uniforms;
    p.c.value = this.rt.texture; p.d.value = this.rt.depthTexture; p.res.value.set(this.lw, this.lh);
    this.quad.material = this.postMat;
    r.setRenderTarget(this.rt2);
    r.render(this.qScene, this.qCam);
    const b = this.blitMat.uniforms;
    b.c.value = this.rt2.texture; b.s.value = this.s; b.m.value.set(this.lw, this.lh);
    b.o.value.set((this.lw * this.s - this.w) / 2 + this.off.x, (this.lh * this.s - this.h) / 2 + this.off.y);
    this.quad.material = this.blitMat;
    r.setRenderTarget(null);
    r.render(this.qScene, this.qCam);
  }
}
