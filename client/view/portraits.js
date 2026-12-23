import * as THREE from '../../vendor/three.module.min.js';
import { CHARS } from '../../shared/constants.js';
import { characterParts } from './models.js';

/** 把每个角色拍成一张 44×44 的像素头像 */
export function portraits(r) {
  const N = 44, s = new THREE.Scene(), cam = new THREE.OrthographicCamera(-0.66, 0.66, 0.66, -0.66, 0.1, 10);
  cam.position.set(0, 1.2, 3); cam.lookAt(0, 0.7, 0);
  const sun = new THREE.DirectionalLight('#fff', 2.2); sun.position.set(-2, 4, 4);
  s.add(new THREE.HemisphereLight('#fff', '#d8c9e8', 2), sun);
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true }), rt = new THREE.WebGLRenderTarget(N, N, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), buf = new Uint8Array(N * N * 4), out = {};
  const bg = r.getClearColor(new THREE.Color()).clone(), ba = r.getClearAlpha(), sh = r.shadowMap.enabled;
  r.shadowMap.enabled = false;
  for (const c of CHARS) {
    const g = new THREE.Group(), P = characterParts(c.id);
    const body = new THREE.Mesh(P.body, mat), head = new THREE.Mesh(P.head, mat);
    g.rotation.y = 0.34; g.scale.setScalar(c.id === 'bunny' ? 0.82 : 1);
    body.position.y = 0.18; head.position.y = 0.54; g.add(body, head);
    for (const x of [-1, 1]) { const a = new THREE.Mesh(P.arm, mat); a.position.set(x * 0.27, 0.48, 0); g.add(a); }
    s.add(g);
    r.setClearColor(0, 0); r.setRenderTarget(rt); r.clear(); r.render(s, cam);
    r.readRenderTargetPixels(rt, 0, 0, N, N, buf);
    s.remove(g);
    const cv = document.createElement('canvas'); cv.width = cv.height = N;
    const x = cv.getContext('2d'), im = x.createImageData(N, N), A = (i, j) => (i < 0 || j < 0 || i >= N || j >= N ? 0 : buf[((N - 1 - j) * N + i) * 4 + 3]);
    const lin = (v) => { v /= 255; return 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055); };
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const o = (j * N + i) * 4, q = ((N - 1 - j) * N + i) * 4;
      if (A(i, j) > 127) { for (let k = 0; k < 3; k++) im.data[o + k] = lin(buf[q + k]); im.data[o + 3] = 255; }
      else if (A(i - 1, j) > 127 || A(i + 1, j) > 127 || A(i, j - 1) > 127 || A(i, j + 1) > 127) { im.data[o] = 51; im.data[o + 1] = 40; im.data[o + 2] = 77; im.data[o + 3] = 255; }
    }
    x.putImageData(im, 0, 0);
    out[c.id] = cv.toDataURL();
  }
  r.setRenderTarget(null); r.setClearColor(bg, ba); r.shadowMap.enabled = sh;
  rt.dispose(); mat.dispose();
  return out;
}
