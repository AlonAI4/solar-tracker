// orbit.js: one project's own view, full screen in the forge room. Its planet (the same one as on the hub's
// table, from planet.js) turns in the middle; its phases are moons (bigger with more steps) and its steps are
// asteroids in a belt, grouped by phase. Three modes:
//   map   drag to move round the planet, wheel to zoom, click a moon or an asteroid (onPick)
//   plan  glass cards on a helix round the planet; the planet stops turning by itself and the wheel turns
//         the helix and the planet together, so the card in front is the one to read (onOpen when clicked)
//   bugs  the same helix with other cards
//   const o = (await import("./assets/world/orbit.js")).mount(el, project, {reduced, onPick, onOpen, onFront});
//   project: {id, status, accent, phases: [{id, name, steps: [{id, name, bugs}]}]}
//   o.mode("plan", cards, frontKey)   cards: [{key, html, cls}]   o.inset(px)   o.update(project)   o.stop() o.start() o.destroy()
// Three.js 0.170.0 (MIT). Art: sky.jpg, stone.jpg (Higgsfield, 28 Nov 2026).
import * as THREE from "./three.module.min.js";
import { planet, seedOf, halo } from "./planet.js";

const BASE = new URL(".", import.meta.url).href;
const SIZE = 1.6;                          // the planet's radius
const STEP = 30 * Math.PI / 180;           // the ring: angle between two cards
const RING = 620, DROP = 12;               // the ring radius and a slight drop per card (CSS px)
const LIFT = 430;                          // cards away from the front float up to this far above
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = t => t * t * (3 - 2 * t);

export function mount(el, P, opts = {}) {
  const reduced = !!opts.reduced;
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));   // full screen at 2x is 4x the pixels; 1.5 looks the same and runs smoother
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  const canvas = renderer.domElement;
  canvas.setAttribute("aria-hidden", "true");
  canvas.className = "pv-canvas";
  el.appendChild(canvas);
  const ring = document.createElement("div");
  ring.className = "pv-ring";
  ring.setAttribute("role", "list");
  ring.setAttribute("aria-label", "Cards. Arrow keys turn them, Home and End jump to the first or last");
  el.appendChild(ring);
  const tag = document.createElement("div");
  tag.className = "pv-tag";
  tag.setAttribute("aria-hidden", "true");
  el.appendChild(tag);

  const scene = new THREE.Scene();
  const loader = new THREE.TextureLoader();
  const sky = loader.load(BASE + "sky.jpg");
  sky.colorSpace = THREE.SRGBColorSpace;
  sky.mapping = THREE.EquirectangularReflectionMapping;
  scene.background = sky;
  scene.backgroundBlurriness = 0.18;
  scene.backgroundIntensity = 0.55;
  const stone = loader.load(BASE + "stone.jpg");
  stone.colorSpace = THREE.SRGBColorSpace;
  scene.add(new THREE.HemisphereLight(0x8a6a55, 0x0c0806, 0.5));
  const key = new THREE.DirectionalLight(0xffc49a, 2.2); key.position.set(-6, 4, 7); scene.add(key);
  const rim = new THREE.DirectionalLight(0x7fb3ff, 1.1); rim.position.set(6, 2, -8); scene.add(rim);
  const fill = new THREE.PointLight(0xff9a5a, 18, 30, 1.2); fill.position.set(0, 3, 6); scene.add(fill);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 200);

  const sys = new THREE.Group(); scene.add(sys);
  let hover = null, picked = null;
  const AX = new THREE.Vector3(1, 0, 0.35).normalize();   // the axis the moons' orbits tilt round
  let pl = null, moons = [], rocks = [], belt = null, outer = 4;
  const moonGeo = new THREE.SphereGeometry(1, 32, 20), rockGeo = new THREE.DodecahedronGeometry(1, 0);
  const keep = new Set();   // shared: the planet surfaces (planet.js caches them), the sky and the stone
  function free(obj) {
    obj.traverse(o => {
      if (o.geometry && o.geometry !== moonGeo && o.geometry !== rockGeo) o.geometry.dispose();
      const ms = o.material ? [].concat(o.material) : [];
      ms.forEach(m => { if (!keep.has(m.map)) { m.map && m.map.dispose && m.map !== halo() && !m.map.isCanvasTexture && m.map.dispose(); } m.dispose(); });
    });
  }
  function build(p) {
    if (pl) { sys.remove(pl.g); free(pl.g); }
    moons.forEach(m => { sys.remove(m.m, m.line); free(m.m); free(m.line); }); if (belt) { sys.remove(belt); free(belt); }
    hover = null; picked = null; tag.style.opacity = "0";
    moons = []; rocks = [];
    pl = planet(p, SIZE, true);
    sys.add(pl.g);
    const on = pl.on, phases = p.phases || [], big = Math.max(1, ...phases.map(ph => (ph.steps || []).length));
    const gap = Math.min(0.42, 3.6 / Math.max(1, phases.length));
    phases.forEach((ph, j) => {
      const n = (ph.steps || []).length, h = seedOf(p.id + "m" + j);
      const m = new THREE.Mesh(moonGeo, new THREE.MeshStandardMaterial({ map: stone, color: on ? 0xf0e0d0 : 0xc8c2bc, roughness: 0.85, emissive: 0xff6a2a, emissiveIntensity: 0 }));
      const s = 0.07 + 0.17 * Math.sqrt(n / big);
      m.scale.setScalar(s);
      sys.add(m);
      const o = { m, s, kind: "phase", id: ph.id, name: ph.id + "  " + ph.name, r: SIZE + 1.05 + j * gap, tilt: (h - 0.5) * 0.7, a: h * 6.283, sp: 0.12 + h * 0.16 };
      // its orbit, a faint ring
      o.line = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 96 }, (_, k) => {
        const t = k / 96 * Math.PI * 2; return new THREE.Vector3(Math.cos(t) * o.r, 0, Math.sin(t) * o.r).applyAxisAngle(AX, o.tilt);
      })), new THREE.LineBasicMaterial({ color: on ? 0xff8a4a : 0xb0a89f, transparent: true, opacity: 0.16, depthWrite: false }));
      sys.add(o.line);
      moons.push(o);
    });
    outer = SIZE + 1.05 + Math.max(0, phases.length - 1) * gap + 0.3;
    // the steps: rocks scattered round the planet, each phase's steps in their own patch of sky and linked in
    // order by thin lines, like a constellation. All the rocks are one instanced mesh (one draw call), so it
    // stays smooth with 300 steps. Steps with bugs glow a little.
    belt = new THREE.Group(); belt.rotation.x = 0.22; belt.rotation.z = -0.1; sys.add(belt);
    const steps = phases.flatMap((ph, j) => (ph.steps || []).map(st => ({ ph, j, st })));
    const N = Math.min(steps.length, 400), np = Math.max(1, phases.length);
    const inst = new THREE.InstancedMesh(rockGeo, new THREE.MeshStandardMaterial({ roughness: 0.8, flatShading: true }), Math.max(1, N));
    inst.count = N;
    const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), eu = new THREE.Euler(), col = new THREE.Color();
    const linePts = [];
    let prev = null;
    for (let i = 0; i < N; i++) {
      const { j, st } = steps[i], h = seedOf(p.id + "r" + i), h2 = seedOf(p.id + "y" + i), h3 = seedOf(p.id + "z" + i), nb = st.bugs || 0;
      // its phase's sector round the planet, spread in height and distance
      const a = (j + 0.15 + 0.7 * h) / np * Math.PI * 2, r = SIZE + 0.55 + h3 * 1.5, el = (h2 - 0.5) * 1.1;
      const pos = new THREE.Vector3(Math.cos(a) * Math.cos(el) * r, Math.sin(el) * r * 0.75, Math.sin(a) * Math.cos(el) * r);
      const s = 0.03 + 0.03 * h + Math.min(0.025, nb * 0.005);
      mtx.compose(pos, q.setFromEuler(eu.set(i, i * 2, i * 3)), sc.set(s * 1.3, s, s * 1.1));
      inst.setMatrixAt(i, mtx);
      const base = nb ? col.setHex(0xe0a07a).lerp(new THREE.Color(0xff6a2a), Math.min(0.6, nb * 0.1)).clone() : new THREE.Color(on ? 0xc7ae9a : 0x9a9087);
      inst.setColorAt(i, base);
      if (prev && prev.j === j) linePts.push(prev.pos, pos);
      prev = { j, pos };
      rocks.push({ pos, s, idx: i, base, kind: "step", id: st.id, name: st.id + "  " + st.name });
    }
    if (N) { inst.instanceMatrix.needsUpdate = true; inst.instanceColor.needsUpdate = true; belt.add(inst); }
    belt.userData.inst = inst;
    if (linePts.length) belt.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(linePts),
      new THREE.LineBasicMaterial({ color: on ? 0xffb27a : 0xd8ccbf, transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending })));
  }

  // ---------- camera: an orbit round the planet; Plan and Bugs hold it in front
  const view = { yaw: 0.35, el: 0.32, dist: SIZE * 3.2 }, goal = { yaw: 0.35, el: 0.32, dist: 9 };
  let mode = "map", spin = 0, inset = 0, insetNow = 0, shown = false;
  const mapDist = () => clamp(outer * 1.95, 8, 15.5);
  function place() {
    camera.position.set(Math.sin(view.yaw) * Math.cos(view.el) * view.dist, Math.sin(view.el) * view.dist, Math.cos(view.yaw) * Math.cos(view.el) * view.dist);
    camera.lookAt(0, 0, 0);
  }

  // ---------- the helix of cards (Plan, Bugs)
  let cards = [], f = 0, fGoal = 0, wheelT = 0, wantFocus = false;
  function setCards(list, frontKey) {
    ring.innerHTML = "";
    cards = list.map((c, i) => {
      const d = document.createElement("button");
      d.type = "button";
      d.setAttribute("role", "listitem");
      d.setAttribute("aria-posinset", i + 1); d.setAttribute("aria-setsize", list.length);
      d.className = "pv-card" + (c.cls ? " " + c.cls : "");
      d.innerHTML = '<span class="pv-face">' + c.html + "</span>";
      d.addEventListener("click", () => { fGoal = i; if (opts.onOpen) opts.onOpen(c.key); });   // turn it to the front and read it
      ring.appendChild(d);
      return { key: c.key, el: d, h: (seedOf(c.key) - 0.5) * 2 };   // h: its own height, -1 to 1
    });
    const k = cards.findIndex(c => c.key === frontKey);
    f = fGoal = k < 0 ? 0 : k;
    lastFront = -1;
    layout();
  }
  let lastFront = -1;
  function layout() {
    const front = Math.round(f);
    cards.forEach((c, i) => {
      const a = (i - f) * STEP, show = Math.abs(a) < 1.25;          // past 70 degrees a card is only a sliver
      if (!show) { if (c.on !== false) { c.el.style.visibility = "hidden"; c.on = false; } return; }
      if (c.on !== true) { c.el.style.visibility = "visible"; c.on = true; }
      const x = Math.sin(a) * RING, z = (Math.cos(a) - 1) * RING, y = (i - f) * DROP + (i % 2 ? -(0.4 + 0.6 * Math.abs(c.h)) * LIFT : c.h * 60) * Math.min(1, Math.abs(i - f) * 0.9);  // the front card sits under the planet; every other card floats up round it
      c.el.style.transform = "translate(-50%,-50%) translate3d(" + x.toFixed(1) + "px," + y.toFixed(1) + "px," + z.toFixed(1) + "px) rotateY(" + (a * 180 / Math.PI).toFixed(2) + "deg)";
      c.el.style.opacity = String(clamp(Math.cos(a) * 1.25, 0.12, 1));
      c.el.style.zIndex = String(100 - Math.round(Math.abs(i - f) * 4));
      c.el.tabIndex = i === front ? 0 : -1;
    });
    if (front !== lastFront && cards[front]) {
      if (cards[lastFront]) cards[lastFront].el.classList.remove("front");
      cards[front].el.classList.add("front");
      lastFront = front;
      if (opts.onFront) opts.onFront(cards[front].key);
    }
    const goalI = Math.round(fGoal);
    if (wantFocus && front === goalI && cards[goalI] && cards[goalI].on) { cards[goalI].el.focus({ preventScroll: true }); wantFocus = false; }
  }
  // the light on the glass follows the mouse
  ring.addEventListener("pointermove", e => {
    const f = e.target.closest && e.target.closest(".pv-face"); if (!f) return;
    const r = f.getBoundingClientRect();
    f.style.setProperty("--mx", ((e.clientX - r.left) / r.width * 100).toFixed(1) + "%");
    f.style.setProperty("--my", ((e.clientY - r.top) / r.height * 100).toFixed(1) + "%");
  });
  el.addEventListener("wheel", e => {
    if (e.target.closest && e.target.closest(".pv-info")) return;   // the info panel scrolls itself
    e.preventDefault();
    if (mode === "map") { goal.dist = clamp(goal.dist * (1 + e.deltaY * 0.0012), SIZE * 1.35, 24); return; }
    if (!cards.length) return;
    fGoal = clamp(fGoal + e.deltaY * 0.006, 0, cards.length - 1);
    clearTimeout(wheelT); wheelT = setTimeout(() => { fGoal = Math.round(fGoal); }, 140);  // settle on a card
  }, { passive: false });
  el.addEventListener("keydown", e => {
    if (e.target.closest && e.target.closest(".pv-info, .pv-bar")) return;
    if (mode === "map") {
      if (e.key === "ArrowLeft") goal.yaw += 0.25; else if (e.key === "ArrowRight") goal.yaw -= 0.25;
      else if (e.key === "ArrowUp") goal.el = clamp(goal.el + 0.15, -1.2, 1.35); else if (e.key === "ArrowDown") goal.el = clamp(goal.el - 0.15, -1.2, 1.35);
      else return;
    } else {
      if (e.key === "ArrowDown" || e.key === "ArrowRight") fGoal = clamp(Math.round(fGoal) + 1, 0, cards.length - 1);
      else if (e.key === "ArrowUp" || e.key === "ArrowLeft") fGoal = clamp(Math.round(fGoal) - 1, 0, cards.length - 1);
      else if (e.key === "Home") fGoal = 0; else if (e.key === "End") fGoal = cards.length - 1;
      else return;
      wantFocus = true;
    }
    e.preventDefault();
  });

  // ---------- picking moons and asteroids on screen (Map)
  let drag = null;
  const v = new THREE.Vector3(), c0 = new THREE.Vector3();
  function nearest(cx, cy) {
    const r = canvas.getBoundingClientRect(), w = r.width, h = r.height;
    const pd = camera.position.length();
    c0.set(0, 0, 0).project(camera);
    const pcx = (c0.x + 1) / 2 * w, pcy = (1 - c0.y) / 2 * h;
    const prad = SIZE / (pd * Math.tan(camera.fov * Math.PI / 360)) * h / 2;
    let best = null, bd = 18;
    [...moons, ...rocks].forEach(o => {
      at(o, v);
      const d = camera.position.distanceTo(v);
      v.project(camera);
      if (v.z > 1) return;
      const x = (v.x + 1) / 2 * w, y = (1 - v.y) / 2 * h;
      if (d > pd && Math.hypot(x - pcx, y - pcy) < prad) return;      // behind the planet
      const rad = o.s / (d * Math.tan(camera.fov * Math.PI / 360)) * h / 2;
      const dd = Math.hypot(x - (cx - r.left), y - (cy - r.top)) - rad;
      if (dd < bd) { bd = dd; best = o; }
    });
    return best;
  }
  // where a moon or a rock is now, in the world
  function at(o, out) { return o.kind === "step" ? out.copy(o.pos).applyMatrix4(belt.matrixWorld) : o.m.getWorldPosition(out); }
  const HOT = new THREE.Color(0xffd0a0);
  function light(o, on) {
    if (!o) return;
    if (o.kind === "step") { const im = belt.userData.inst; im.setColorAt(o.idx, on ? HOT : o.base); im.instanceColor.needsUpdate = true; }
    else o.m.material.emissiveIntensity = on ? 0.9 : 0;
  }
  function setHover(o) {
    if (o === hover) return;
    if (hover && hover !== picked) light(hover, false);
    hover = o;
    if (o) light(o, true);
    canvas.style.cursor = o ? "pointer" : (mode === "map" ? "grab" : "default");
    tag.textContent = o ? o.name : "";
    tag.style.opacity = o ? "1" : "0";
  }
  canvas.addEventListener("pointerdown", e => { drag = { x: e.clientX, y: e.clientY, moved: 0 }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", e => {
    if (drag) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.moved += Math.abs(dx) + Math.abs(dy); drag.x = e.clientX; drag.y = e.clientY;
      if (mode === "map") { goal.yaw -= dx * 0.006; goal.el = clamp(goal.el + dy * 0.005, -1.2, 1.35); }
      return;
    }
    if (mode === "map") setHover(nearest(e.clientX, e.clientY));
  });
  canvas.addEventListener("pointerup", e => {
    const click = drag && drag.moved < 6; drag = null;
    if (!click || mode !== "map") return;
    const o = nearest(e.clientX, e.clientY);
    if (picked && picked !== o) light(picked, false);
    picked = o;
    if (o) light(o, true);
    if (opts.onPick) opts.onPick(o ? o.kind : null, o ? o.id : null);
  });
  canvas.addEventListener("pointerleave", () => { if (!drag) setHover(null); });

  function resize() {
    const w = el.clientWidth, h = el.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // the info panel covers the right side: draw the planet in the middle of what is left
    camera.setViewOffset(w, h, insetNow / 2, 0, w, h);
    camera.updateProjectionMatrix();
    ring.style.right = inset + "px";
  }
  const ro = new ResizeObserver(resize);
  ro.observe(el);

  let running = false, raf = 0, last = 0;
  function frame(now) {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000 || 0, 0.05); last = now;
    const k = reduced ? 1 : Math.min(dt * 3.2, 1);
    for (const q in view) view[q] += (goal[q] - view[q]) * k;
    place();
    if (mode === "map") {
      if (!reduced) {
        pl.body.rotation.y += dt * 0.12;
        belt.rotation.y += dt * 0.03;
        moons.forEach(o => { if (o !== hover && o !== picked) o.a += o.sp * dt; });
      }
    } else {
      const df = fGoal - f;
      if (Math.abs(df) > 0.0005) { f += df * (reduced ? 1 : Math.min(dt * 9, 1)); layout(); }
      sys.rotation.y += (spin - f * STEP - sys.rotation.y) * (reduced ? 1 : Math.min(dt * 9, 1));  // the planet turns with the helix
    }
    moons.forEach(o => {
      v.set(Math.cos(o.a) * o.r, 0, Math.sin(o.a) * o.r).applyAxisAngle(AX, o.tilt);
      o.m.position.copy(v);
      o.m.rotation.y += reduced ? 0 : dt * 0.2;
    });
    if (hover) {
      at(hover, v); v.project(camera);
      const r = canvas.getBoundingClientRect();
      tag.style.transform = "translate(-50%,-150%) translate(" + ((v.x + 1) / 2 * r.width).toFixed(0) + "px," + ((1 - v.y) / 2 * r.height).toFixed(0) + "px)";
    }
    if (Math.abs(inset - insetNow) > 0.5) { insetNow += (inset - insetNow) * (reduced ? 1 : Math.min(dt * 4, 1)); resize(); }  // the planet glides aside for the info panel
    renderer.render(scene, camera);
    if (!shown) { shown = true; canvas.classList.add("in"); }   // fade in once the first frame is drawn: no black cut after the fly-in
  }

  build(P);
  goal.dist = mapDist();
  if (reduced) Object.assign(view, goal);
  resize(); place();
  const api = {
    update(p) { build(p); setHover(null); },
    mode(m, list, frontKey) {
      if (m === mode && !list) return;
      if (mode === "map" && m !== "map") spin = sys.rotation.y;      // the helix starts from where the planet is
      if (m === "map") { sys.rotation.y = 0; spin = 0; }
      mode = m;
      el.dataset.mode = m;
      setHover(null);
      if (m === "map") { ring.innerHTML = ""; cards = []; Object.assign(goal, { el: 0.32, dist: mapDist() }); }
      else { Object.assign(goal, { el: 0.16, dist: Math.max(11, outer * 1.9) }); goal.yaw = Math.round(view.yaw / (Math.PI * 2)) * Math.PI * 2; setCards(list || [], frontKey); }
      canvas.style.cursor = m === "map" ? "grab" : "default";
    },
    front(key) { const k = cards.findIndex(c => c.key === key); if (k >= 0) fGoal = k; },
    unpick() { if (picked) light(picked, false); picked = null; },
    inset(px) { inset = px; resize(); },
    start() { if (running) return; running = true; last = performance.now(); raf = requestAnimationFrame(frame); },
    stop() { running = false; cancelAnimationFrame(raf); },
    destroy() { api.stop(); ro.disconnect(); free(scene); moonGeo.dispose(); rockGeo.dispose(); sky.dispose(); stone.dispose(); renderer.dispose(); renderer.forceContextLoss(); canvas.remove(); ring.remove(); tag.remove(); },
    frontKey() { const c = cards[Math.round(fGoal)]; return c ? c.key : null; },
  };
  api.start();
  return api;
}
