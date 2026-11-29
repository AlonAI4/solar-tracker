// planet.js: the planets of the solar system, shared by the hub (hall.js) and the project view (orbit.js),
// so a project looks the same planet everywhere. Surfaces are drawn from noise seeded by the project id:
// ongoing projects are lava worlds with glowing cracks, the rest rocky, gas, ice or desert. Three.js 0.170.0 (MIT).
import * as THREE from "./three.module.min.js";

// planet surfaces drawn from noise, so the same project always gets the same planet
export const KINDS = ["rocky", "gas", "ice", "desert"];
export function seedOf(t) { let h = 2166136261; for (const ch of String(t)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return (h >>> 0) / 4294967296; }
function hash(x, y, z, q) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177) ^ Math.imul(q, 2654435761);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function noise(x, y, z, q) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), fx = x - X, fy = y - Y, fz = z - Z;
  const u = fx * fx * (3 - 2 * fx), w1 = fy * fy * (3 - 2 * fy), w2 = fz * fz * (3 - 2 * fz);
  const L = (a, b, t) => a + (b - a) * t, H = (i, j, k) => hash(X + i, Y + j, Z + k, q);
  return L(L(L(H(0, 0, 0), H(1, 0, 0), u), L(H(0, 1, 0), H(1, 1, 0), u), w1), L(L(H(0, 0, 1), H(1, 0, 1), u), L(H(0, 1, 1), H(1, 1, 1), u), w1), w2);
}
const fbm = (x, y, z, q, oct = 5) => { let a = 0.5, f = 1, t = 0; for (let o = 0; o < oct; o++) { t += a * noise(x * f, y * f, z * f, q + o); a *= 0.5; f *= 2.03; } return t / 0.97; };
export function surface(kind, base, seed, W = 256, H = 128) {
  const it = paint(kind, base, seed, W, H);
  let r = it.next(); while (!r.done) r = it.next();
  return r.value;
}
// the same, a few rows at a time with a pause between them, so a big surface never freezes the page
export async function surfaceSlowly(kind, base, seed, W, H) {
  const it = paint(kind, base, seed, W, H);
  let r = it.next(); while (!r.done) { await new Promise(ok => setTimeout(ok, 0)); r = it.next(); }
  return r.value;
}
function* paint(kind, base, seed, W, H) {
  const q = Math.floor(seed * 1e6);
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const ctx = cv.getContext("2d"), img = ctx.createImageData(W, H), d = img.data;
  const gcv = kind === "lava" ? document.createElement("canvas") : null;
  let gimg = null;
  if (gcv) { gcv.width = W; gcv.height = H; gimg = gcv.getContext("2d").createImageData(W, H); }
  const b = [base.r * 255, base.g * 255, base.b * 255], mix = (p, r, t) => [p[0] + (r[0] - p[0]) * t, p[1] + (r[1] - p[1]) * t, p[2] + (r[2] - p[2]) * t];
  for (let y = 0; y < H; y++) {
    if (y % Math.max(2, Math.round(8192 / W)) === 1) yield;   // about 8000 pixels between pauses
    const lat = (y / H - 0.5) * Math.PI, cl = Math.cos(lat), sl = Math.sin(lat);
    for (let x = 0; x < W; x++) {
      const lon = x / W * Math.PI * 2, px = cl * Math.cos(lon), pz = cl * Math.sin(lon);
      let c, glow = 0;
      if (kind === "gas") {
        const t = sl * 5 + fbm(px * 2, sl * 6, pz * 2, q, 4) * 1.6;
        c = mix(mix(b, [235, 222, 200], 0.35), mix(b, [60, 40, 30], 0.45), 0.5 + 0.5 * Math.sin(t * 3.1));
        const storm = fbm(px * 5, sl * 5, pz * 5, q + 9, 3);
        if (storm > 0.72) c = mix(c, [250, 240, 230], (storm - 0.72) * 2);
      } else {
        const h = fbm(px * 2.2, sl * 2.2, pz * 2.2, q);
        if (kind === "rocky") {
          c = h < 0.47 ? mix([12, 30, 70], [30, 70, 130], h / 0.47) : mix(mix(b, [70, 90, 50], 0.4), mix(b, [150, 130, 100], 0.3), (h - 0.47) * 3);
          if (Math.abs(sl) > 0.88 - h * 0.15) c = [235, 240, 245];
          const cloud = fbm(px * 3, sl * 3, pz * 3, q + 50, 4);
          if (cloud > 0.58) c = mix(c, [245, 245, 250], Math.min(1, (cloud - 0.58) * 3));
        } else if (kind === "ice") {
          c = mix([200, 225, 240], mix(b, [255, 255, 255], 0.6), h);
          const crack = 1 - Math.abs(fbm(px * 4, sl * 4, pz * 4, q + 3, 4) * 2 - 1);
          if (crack > 0.9) c = mix(c, [90, 140, 180], (crack - 0.9) * 8);
        } else if (kind === "desert") {
          c = mix(mix(b, [190, 120, 70], 0.55), mix(b, [240, 200, 150], 0.5), h);
          const crater = fbm(px * 6, sl * 6, pz * 6, q + 7, 3);
          if (crater > 0.66) c = mix(c, [90, 60, 40], (crater - 0.66) * 3);
        } else { // lava: dark crust split by glowing red cracks
          c = mix([22, 16, 13], [62, 44, 36], h);
          const crack = 1 - Math.abs(fbm(px * 3, sl * 3, pz * 3, q + 5, 5) * 2 - 1);
          glow = crack > 0.8 ? Math.min(1, (crack - 0.8) * 5) : 0;
          if (glow) c = mix(c, [255, 70, 20], glow);
        }
      }
      const k = (y * W + x) * 4;
      d[k] = c[0]; d[k + 1] = c[1]; d[k + 2] = c[2]; d[k + 3] = 255;
      if (gimg) { gimg.data[k] = 255 * glow; gimg.data[k + 1] = 70 * glow; gimg.data[k + 2] = 20 * glow; gimg.data[k + 3] = 255; }
    }
  }
  ctx.putImageData(img, 0, 0);
  if (gcv) gcv.getContext("2d").putImageData(gimg, 0, 0);
  const out = t => { const x = new THREE.CanvasTexture(t); x.colorSpace = THREE.SRGBColorSpace; x.anisotropy = 4; return x; };
  return { map: out(cv), glow: gcv ? out(gcv) : null };
}
export function atmosphere(size, color, strength) {
  return new THREE.Mesh(new THREE.SphereGeometry(size * 1.1, 40, 28), new THREE.ShaderMaterial({
    uniforms: { c: { value: new THREE.Color(color) }, k: { value: strength } },
    vertexShader: "varying vec3 n; varying vec3 e; void main(){ vec4 m = modelViewMatrix * vec4(position, 1.0); n = normalize(normalMatrix * normal); e = normalize(-m.xyz); gl_Position = projectionMatrix * m; }",
    fragmentShader: "uniform vec3 c; uniform float k; varying vec3 n; varying vec3 e; void main(){ float f = pow(1.0 - max(dot(n, e), 0.0), 2.6) * k; gl_FragColor = vec4(c * f, f); }",
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
}

// a soft round glow, for sprites
let haloTex = null;
export function halo() {
  if (haloTex) return haloTex;
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const x = c.getContext("2d"), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(255,255,255,.95)"); g.addColorStop(0.3, "rgba(255,255,255,.35)"); g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return (haloTex = new THREE.CanvasTexture(c));
}
export function glow(color, size, opacity) {
  const q = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo(), color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }));
  q.scale.setScalar(size);
  return q;
}

const surfaces = new Map(), pending = new Map(); // drawn once per project, kind and size; pending: big ones being drawn
// One project's planet: { g (group: body, atmosphere, glow), body, on, kind }. p: {id, status, accent}. sharp: a bigger surface.
// p.look (optional, already checked): { kind, color, air } chosen by the planet's owner
export function planet(p, size, sharp) {
  const on = p.status === "ongoing", look = p.look || {};
  const col = new THREE.Color(look.color || p.accent || "#C0430A");
  if (!on && !look.color) col.lerp(new THREE.Color(0x7a7a80), 0.4);
  const kind = look.kind || (on ? "lava" : KINDS[Math.floor(seedOf(p.id) * KINDS.length)]);
  const key = p.id + ":" + kind + (sharp ? ":hd" : "");
  const small = p.id + ":" + kind;
  if (!surfaces.has(small)) surfaces.set(small, surface(kind, col, seedOf(p.id + "#")));
  const sf = surfaces.has(key) ? surfaces.get(key) : surfaces.get(small);
  const body = new THREE.Mesh(new THREE.SphereGeometry(size, sharp ? 160 : 40, sharp ? 110 : 28), new THREE.MeshStandardMaterial({
    map: sf.map, roughness: kind === "gas" ? 0.95 : 0.85,
    ...(sf.glow ? { emissiveMap: sf.glow, emissive: 0xffffff, emissiveIntensity: 1.6 } : { emissiveMap: sf.map, emissive: 0xffffff, emissiveIntensity: 0.3 }),
  }));
  body.rotation.z = (seedOf(p.id + "tilt") - 0.5) * 0.5;
  const g = new THREE.Group();
  const hot = kind === "lava";
  g.add(body, atmosphere(size, look.air || (hot ? 0xff4a22 : kind === "ice" ? 0xbfe4ff : 0x9cc4ff), hot || look.air ? 1 : 0.6));
  if (hot || look.air) g.add(glow(look.air || 0xff3a1a, size * 3.4, 0.3));
  if (sharp && !surfaces.has(key)) {
    if (!pending.has(key)) pending.set(key, surfaceSlowly(kind, col, seedOf(p.id + "#"), 2048, 1024).then(hd => { surfaces.set(key, hd); pending.delete(key); return hd; }));
    pending.get(key).then(hd => {
    const m = body.material; m.map = hd.map; m.emissiveMap = hd.glow || hd.map;
      m.bumpMap = hd.map; m.bumpScale = kind === "gas" ? 0.6 : 2.4;   // relief from the surface itself: craters and crust stand out up close
      m.needsUpdate = true;
    });
  }
  return { g, body, on, kind };
}
