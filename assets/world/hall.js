// hall.js: the hub's 3D forge hall. Every project is a forge on the hall floor: ongoing ones burn,
// paused ones smoulder, done ones are cold iron. Ongoing stand in the front row, paused behind them,
// done at the back. Behind you stands a table with the same projects as a solar system: the tracker is
// the sun, every project a planet (ongoing ones are glowing lava worlds, the rest rocky, gas, ice or
// desert), its phases are moons and its steps the rocks round it. Scrolling the page moves the camera:
// it turns round to the table, then looks straight down on it. Labels are real links (#/<id>).
//   h.setProgress(0..1) sets that camera move; the hub calls it as you scroll.
// Art: sky.jpg, iron.jpg, ember.jpg, stone.jpg (made in Higgsfield, 28 Nov 2026). Three.js 0.170.0 (MIT).
//
//   const hall = await import("./assets/world/hall.js");
//   const h = hall.mount(element, projects, {reduced});   projects: [{id, title, sub, status, accent, phases: [steps per phase]}]
//   h.update(projects); h.stop(); h.start();
import * as THREE from "./three.module.min.js";
import { planet, seedOf } from "./planet.js";

const BASE = new URL(".", import.meta.url).href;
// Real logos in logos/<id>.png (from each project's own folder). Others get a forged badge with their initials.
const LOGOS = new Set([]);   // project ids with a logo in assets/world/logos/<id>.png, e.g. ["my-game"]
const CZ = 6;                                            // the hall's centre (z); the camera stands in front of it
const SZ = 26, TOP = 1.4, PLANE = TOP + 0.55;           // the table behind you: its centre (z), top, and the orbits' plane
const ROW = { ongoing: 5.5, paused: 9, done: 12.5 };
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export function webgl() {
  try { const c = document.createElement("canvas"); return !!(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl"))); }
  catch (e) { return false; }
}

export function mount(el, projects, opts = {}) {
  const reduced = !!opts.reduced;
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));   // a full-width canvas at 2x is heavy; 1.5 looks the same
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const canvas = renderer.domElement;
  canvas.setAttribute("aria-hidden", "true");
  el.appendChild(canvas);
  const labels = document.createElement("nav");
  labels.className = "hall-labels";
  labels.setAttribute("aria-label", "Projects in the forge hall");
  el.appendChild(labels);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x120d0a, 0.035);
  const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 200);
  const loader = new THREE.TextureLoader();
  const tex = (name, rep) => {
    const t = loader.load(BASE + name);
    t.colorSpace = THREE.SRGBColorSpace;
    if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); }
    t.anisotropy = 4;
    return t;
  };
  const sky = tex("sky.jpg");
  sky.mapping = THREE.EquirectangularReflectionMapping;
  scene.background = sky;
  scene.backgroundIntensity = 0.85;

  scene.add(new THREE.HemisphereLight(0x8a6a55, 0x120c08, 0.55));
  const key = new THREE.DirectionalLight(0xffb27a, 0.6);
  key.position.set(-6, 12, 8);
  scene.add(key);

  const floor = new THREE.Mesh(new THREE.CircleGeometry(48, 72),
    new THREE.MeshStandardMaterial({ map: tex("stone.jpg", 9), color: 0xb3a597, roughness: 0.92, metalness: 0.05 }));
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);

  const ironMap = tex("iron.jpg", 1), emberMap = tex("ember.jpg", 1), stoneMap = tex("stone.jpg", 1);
  const mats = {
    stone: new THREE.MeshStandardMaterial({ map: stoneMap, color: 0x9a9088, roughness: 0.95 }),
    iron: new THREE.MeshStandardMaterial({ map: ironMap, color: 0xb8aca0, roughness: 0.45, metalness: 0.85 }),
    cold: new THREE.MeshStandardMaterial({ map: ironMap, color: 0x6c6c72, roughness: 0.6, metalness: 0.7 }),
  };
  const emberMat = (glow) => new THREE.MeshStandardMaterial({ map: emberMap, emissiveMap: emberMap, emissive: 0xffffff, emissiveIntensity: glow, color: 0x222222, roughness: 1 });
  const geo = {
    base: new THREE.BoxGeometry(2.2, 0.9, 1.6),
    pit: new THREE.CylinderGeometry(0.55, 0.6, 0.12, 24),
    anvilTop: new THREE.BoxGeometry(1.3, 0.28, 0.5),
    anvilWaist: new THREE.BoxGeometry(0.5, 0.35, 0.36),
    anvilFoot: new THREE.BoxGeometry(0.95, 0.18, 0.55),
    horn: new THREE.ConeGeometry(0.14, 0.5, 12),
    post: new THREE.BoxGeometry(0.1, 1.5, 0.1),
    board: new THREE.BoxGeometry(1.5, 1.5, 0.08),
    ring: new THREE.RingGeometry(1.9, 2.15, 64),
    beam: new THREE.CylinderGeometry(0.5, 1.6, 9, 32, 1, true),
  };
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xff7a2e, transparent: true, opacity: 0.09, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xff8a3d, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
  const badges = new Map();
  // A forged badge for a project without a logo: its initials on dark iron, edged in its own colour.
  function badge(p) {
    if (badges.has(p.id)) return badges.get(p.id);
    const c = document.createElement("canvas"); c.width = c.height = 256;
    const x = c.getContext("2d"), accent = p.accent || "#C0430A";
    x.fillStyle = "#1d1814"; x.fillRect(0, 0, 256, 256);
    x.strokeStyle = accent; x.lineWidth = 14; x.strokeRect(7, 7, 242, 242);
    const words = String(p.title).replace(/[^A-Za-z0-9 ]/g, " ").trim().split(/\s+/).filter(Boolean);
    const ini = (words.length > 1 ? words.slice(0, 2).map(w => w[0]).join("") : (words[0] || "?").slice(0, 2)).toUpperCase();
    x.fillStyle = "#f3ece4"; x.font = "800 " + (ini.length > 1 ? 112 : 150) + "px ui-sans-serif, system-ui, sans-serif";
    x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(ini, 128, 138);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    badges.set(p.id, t);
    return t;
  }
  function logoTex(p) {
    if (!LOGOS.has(p.id)) return badge(p);
    const t = loader.load(BASE + "logos/" + p.id + ".png"); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return t;
  }

  // Sparks: one shared cloud, each point belongs to a burning forge.
  const SPARKS = 46;
  let sparkPts = null, sparkSrc = [];

  let forges = [], planets = [], hovered = null, running = false, raf = 0, last = 0;
  const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();

  // ---------- the table and the solar system on it
  const table = new THREE.Group(); table.position.set(0, 0, SZ); scene.add(table);
  const legM = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 2, TOP - 0.25, 32), mats.stone); legM.position.y = (TOP - 0.25) / 2;
  table.add(legM);
  let tableTop = null, tableRim = null;
  const sun = new THREE.Mesh(new THREE.SphereGeometry(0.6, 48, 32),
    new THREE.MeshStandardMaterial({ map: emberMap, emissiveMap: emberMap, emissive: 0xffffff, emissiveIntensity: 2.2, color: 0x331100 }));
  sun.position.set(0, PLANE, SZ); scene.add(sun);
  const halo = (() => {
    const c = document.createElement("canvas"); c.width = c.height = 128;
    const x = c.getContext("2d"), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, "rgba(255,255,255,.95)"); g.addColorStop(0.3, "rgba(255,255,255,.35)"); g.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  })();
  const sprite = (color, size, opacity) => { const q = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending })); q.scale.setScalar(size); return q; };
  const sunGlow = sprite(0xff8a3d, 4.5, 0.85);
  sunGlow.material.depthTest = false; sunGlow.renderOrder = 2;   // the glow is bigger than the gap to the table: without this the table cut it in a hard line
  sun.add(sunGlow);
  const sunLight = new THREE.PointLight(0xffb27a, 30, 30, 1.4); sunLight.position.copy(sun.position); scene.add(sunLight);
  const rockGeo = new THREE.DodecahedronGeometry(1, 0), moonGeo = new THREE.SphereGeometry(1, 16, 12);
  const sysGroup = new THREE.Group(); scene.add(sysGroup);


  function buildSystem(list) {
    planets.forEach(q => sysGroup.remove(q.g, q.line));
    planets = [];
    const cur = list.filter(p => p.status === "ongoing"), rest = list.filter(p => p.status !== "ongoing");
    const radii = [...cur.map((p, i) => [p, 1.5 + i * 0.85]), ...rest.map((p, i) => [p, 1.5 + cur.length * 0.85 + 0.35 + i * 0.36])];
    const OUT = Math.max(2, ...radii.map(r => r[1]));
    if (tableTop) table.remove(tableTop, tableRim);
    tableTop = new THREE.Mesh(new THREE.CylinderGeometry(OUT + 0.8, OUT + 0.8, 0.25, 96), new THREE.MeshStandardMaterial({ map: ironMap, color: 0x6e625a, roughness: 0.82, metalness: 0.55 }));   // rough enough that the sun is a soft pool of light, not a mirror streak
    tableTop.position.y = TOP - 0.125;
    tableRim = new THREE.Mesh(new THREE.TorusGeometry(OUT + 0.8, 0.04, 8, 160), new THREE.MeshBasicMaterial({ color: 0xff7a2e, transparent: true, opacity: 0.6 }));
    tableRim.rotation.x = Math.PI / 2; tableRim.position.y = TOP;
    table.add(tableTop, tableRim);
    radii.forEach(([p, orbit], i) => {
      const on = p.status === "ongoing", phases = p.phases || [], steps = phases.reduce((a, b) => a + b, 0);
      const size = (on ? 0.3 : 0.17) + 0.012 * Math.sqrt(steps);
      const { g, body } = planet(p, size);
      body.userData.forge = p.id; body.userData.planet = true;
      // moons: its phases, bigger with more steps; rocks: its steps, in a ring
      const big = Math.max(1, ...phases), sats = [];
      phases.forEach((n, j) => {
        const h = seedOf(p.id + "m" + j);
        const m = new THREE.Mesh(moonGeo, new THREE.MeshStandardMaterial({ map: stoneMap, color: on ? 0xd8c8b8 : 0x9a948e, roughness: 0.9 }));
        m.scale.setScalar(0.025 + 0.045 * Math.sqrt(n / big));
        m.userData.forge = p.id;
        sats.push({ m, r: size + 0.12 + j * Math.min(0.08, 0.6 / phases.length), tilt: (h - 0.5) * 1.4, a: h * 6.283, sp: 0.4 + h * 0.5 });
        g.add(m);
      });
      // the rocks: one instanced mesh per planet (one draw call instead of up to 70), on a tilted ring that turns
      const n = Math.min(steps, 70), tiltG = new THREE.Group(), spin = new THREE.Group();
      tiltG.rotation.set(0.2, 0, 0.08); tiltG.add(spin); g.add(tiltG);
      if (n) {
        const im = new THREE.InstancedMesh(rockGeo, new THREE.MeshStandardMaterial({ color: on ? 0xc9a58a : 0x8a8078, roughness: 0.9 }), n);
        const mx = new THREE.Matrix4(), qq = new THREE.Quaternion(), ee = new THREE.Euler(), ss = new THREE.Vector3(), pp = new THREE.Vector3();
        for (let j = 0; j < n; j++) {
          const h = seedOf(p.id + "r" + j), a = j / n * 6.283, r = size + 0.32 + (h - 0.5) * 0.08;
          im.setMatrixAt(j, mx.compose(pp.set(Math.cos(a) * r, (h - 0.5) * 0.03, Math.sin(a) * r), qq.setFromEuler(ee.set(j, j * 2, j * 3)), ss.set(0.012 + 0.01 * h, 0.009, 0.015)));
        }
        im.instanceMatrix.needsUpdate = true;
        spin.add(im);
      }
      sysGroup.add(g);
      const line = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 128 }, (_, k) => {
        const t = k / 128 * Math.PI * 2; return new THREE.Vector3(Math.cos(t) * orbit, PLANE, SZ + Math.sin(t) * orbit * 0.86);
      })), new THREE.LineBasicMaterial({ color: on ? 0xff6a3a : 0x8a8078, transparent: true, opacity: on ? 0.45 : 0.18 }));
      sysGroup.add(line);
      const a = document.createElement("a");
      a.className = "hall-lab planet";
      a.dataset.s = p.status;
      a.href = "#/" + encodeURIComponent(p.id);
      a.textContent = p.title;
      a.addEventListener("click", ev => { ev.preventDefault(); open(p.id); });
      a.addEventListener("mouseenter", () => setHover(p.id));
      a.addEventListener("mouseleave", () => setHover(null));
      labels.appendChild(a);
      planets.push({ id: p.id, status: p.status, g, body, line, lab: a, sats, spin, orbit, size, t: (i * 2.39996) % 6.283, sp: (on ? 0.09 : 0.035) * 3 / Math.sqrt(orbit),
        at: () => g.position.clone().add(new THREE.Vector3(0, size + 0.25, 0)) });
    });
  }
  const sv = new THREE.Vector3(), se = new THREE.Euler();
  function moveSystem(dt) {
    planets.forEach(q => {
      if (!reduced && q.id !== hovered && q !== focusPl) q.t += q.sp * dt;  // the planet you look at holds still
      q.g.position.set(Math.cos(q.t) * q.orbit, PLANE, SZ + Math.sin(q.t) * q.orbit * 0.86);
      if (!reduced) q.body.rotation.y += dt * 0.3;
      if (!reduced) q.spin.rotation.y -= 0.15 * dt;
      q.sats.forEach(st => {
        if (!reduced) st.a += st.sp * dt;
        sv.set(Math.cos(st.a) * st.r, st.y || 0, Math.sin(st.a) * st.r).applyEuler(se.set(st.tilt, 0, st.tilt * 0.4));
        st.m.position.copy(sv);
      });
    });
  }

  function build(list) {
    forges.forEach(f => { scene.remove(f.group); if (f.light) scene.remove(f.light); });
    forges = [];
    labels.innerHTML = "";
    buildSystem(list);
    const rows = { ongoing: [], paused: [], done: [] };
    list.forEach(p => (rows[p.status] || rows.done).push(p));
    Object.entries(rows).forEach(([status, ps]) => {
      const r = ROW[status], n = ps.length;
      const spread = Math.min(Math.PI * 0.8, 3.1 / r * Math.max(n - 1, 0) + 0.001);  // about 3.1 units between forges
      ps.forEach((p, i) => {
        const a = n === 1 ? 0 : -spread / 2 + spread * i / (n - 1);
        forges.push(makeForge(p, status, Math.sin(a) * r, -Math.cos(a) * r + CZ));
      });
    });
    sparkSrc = forges.filter(f => f.status === "ongoing");
    if (sparkPts) { scene.remove(sparkPts); sparkPts.geometry.dispose(); sparkPts = null; }
    if (sparkSrc.length && !reduced) {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(SPARKS * 3), 3));
      g.userData.life = Array.from({ length: SPARKS }, () => Math.random());
      sparkPts = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffa25a, size: 0.07, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending }));
      scene.add(sparkPts);
    }
  }

  function makeForge(p, status, x, z) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.lookAt(0, 0, CZ + 4);
    const base = new THREE.Mesh(geo.base, mats.stone);
    base.position.y = 0.45;
    const glow = status === "ongoing" ? 1.6 : status === "paused" ? 0.35 : 0;
    const pit = new THREE.Mesh(geo.pit, glow ? emberMat(glow) : mats.cold);
    pit.position.set(-0.45, 0.96, 0);
    const iron = status === "done" ? mats.cold : mats.iron;
    const anvil = new THREE.Group();
    const foot = new THREE.Mesh(geo.anvilFoot, iron); foot.position.y = 0.09;
    const waist = new THREE.Mesh(geo.anvilWaist, iron); waist.position.y = 0.35;
    const top = new THREE.Mesh(geo.anvilTop, iron); top.position.y = 0.66;
    const horn = new THREE.Mesh(geo.horn, iron); horn.rotation.z = -Math.PI / 2; horn.position.set(0.9, 0.66, 0);
    anvil.add(foot, waist, top, horn);
    anvil.position.set(1.7, 0, 0.1);
    anvil.scale.setScalar(0.95);
    // The project's sign: its logo (or badge) on an iron board behind the forge, lit only when it is going now.
    const post = new THREE.Mesh(geo.post, mats.cold); post.position.set(0, 1.6, -0.72);
    const board = new THREE.Mesh(geo.board, mats.cold); board.position.set(0, 2.55, -0.72);
    const tint = status === "ongoing" ? 0xffffff : status === "paused" ? 0x9a9590 : 0x5e5b58;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(1.32, 1.32), new THREE.MeshBasicMaterial({ map: logoTex(p), color: tint, transparent: true, alphaTest: 0.02 }));
    face.position.set(0, 2.55, -0.67);
    g.add(base, pit, anvil, post, board, face);
    if (status === "ongoing") {
      const ring = new THREE.Mesh(geo.ring, ringMat); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.02;
      const beam = new THREE.Mesh(geo.beam, beamMat); beam.position.y = 4.5;
      ring.userData.pulse = beam.userData.pulse = true;
      g.add(ring, beam);
    }
    g.traverse(o => { if (o.isMesh) o.userData.forge = p.id; });
    scene.add(g);
    let light = null;
    if (glow) {
      light = new THREE.PointLight(0xff7a2e, status === "ongoing" ? 9 : 2.5, 7, 1.6);
      const w = new THREE.Vector3(-0.45, 1.5, 0); g.localToWorld(w);
      light.position.copy(w);
      scene.add(light);
    }
    const a = document.createElement("a");
    a.className = "hall-lab";
    a.dataset.s = status;
    a.href = "#/" + encodeURIComponent(p.id);
    a.innerHTML = (status === "ongoing" ? "<i>NOW</i>" : "") + "<b>" + esc(p.title) + "</b>" + (p.sub ? "<span>" + esc(p.sub) + "</span>" : "");
    a.addEventListener("click", ev => { ev.preventDefault(); go(p.id); });
    a.addEventListener("mouseenter", () => setHover(p.id));
    a.addEventListener("mouseleave", () => setHover(null));
    a.addEventListener("focus", () => setHover(p.id));
    labels.appendChild(a);
    const top3 = new THREE.Vector3(0, 3.5, -0.7); g.localToWorld(top3);
    return { id: p.id, status, group: g, light, lab: a, top: top3, base: light ? light.intensity : 0, pit: pit.position.clone().applyMatrix4(g.matrixWorld) };
  }

  // ---------- camera: a fixed path the page's scroll moves along (0: facing the forges, 0.45: turned
  // round to the table, 1: looking straight down on the solar system), plus a little turn while dragging
  const KEYS = [
    { p: 0, pos: [0, 4.8, 10.1], yaw: 0, pitch: -0.28 },
    { p: 0.15, pos: [0, 4.8, 10.1], yaw: 0, pitch: -0.28 },
    { p: 0.5, pos: [0, 4.4, SZ - 11.5], yaw: Math.PI, pitch: -0.2 },
    { p: 1, pos: [0, PLANE + 12.5, SZ + 0.01], yaw: Math.PI, pitch: -1.52 },
  ];
  let progress = 0, look = 0, lookGoal = 0;
  // Explore: at the end of the path you can take over. Drag turns round the table, the wheel zooms, a click
  // on a planet flies to it and a second click opens its page; Esc steps back, then leaves.
  let free = false, focusPl = null, onLeave = null;
  const TABLE = { yaw: 0, el: 1.45, dist: 12.5, tx: 0, ty: PLANE, tz: SZ };
  const orb = { ...TABLE }, orbGoal = { ...TABLE };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ease = t => t * t * (3 - 2 * t);
  function place() {
    if (free) {
      camera.position.set(orb.tx + Math.sin(orb.yaw) * Math.cos(orb.el) * orb.dist, orb.ty + Math.sin(orb.el) * orb.dist, orb.tz + Math.cos(orb.yaw) * Math.cos(orb.el) * orb.dist);
      camera.lookAt(orb.tx, orb.ty, orb.tz);
      return;
    }
    let k = 1;
    while (k < KEYS.length - 1 && progress > KEYS[k].p) k++;
    const A = KEYS[k - 1], B = KEYS[k], t = ease(clamp((progress - A.p) / (B.p - A.p), 0, 1));
    const L = (a, b) => a + (b - a) * t;
    camera.position.set(L(A.pos[0], B.pos[0]), L(A.pos[1], B.pos[1]), L(A.pos[2], B.pos[2]));
    const yaw = L(A.yaw, B.yaw) + look, pitch = L(A.pitch, B.pitch);
    camera.lookAt(camera.position.x - Math.sin(yaw) * Math.cos(pitch), camera.position.y + Math.sin(pitch), camera.position.z - Math.cos(yaw) * Math.cos(pitch));
  }
  let drag = null;
  const aim = e => {
    const r = canvas.getBoundingClientRect();
    mouse.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
  };
  canvas.addEventListener("pointerdown", e => { aim(e); drag = { x: e.clientX, y: e.clientY, moved: 0 }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", e => {
    aim(e);
    if (drag) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.moved += Math.abs(dx) + Math.abs(dy); drag.x = e.clientX; drag.y = e.clientY;
      if (free) { orbGoal.yaw -= dx * 0.005; orbGoal.el = clamp(orbGoal.el + dy * 0.004, 0.12, 1.5); }
      else lookGoal = clamp(lookGoal - dx * 0.004, -0.7, 0.7);
    } else pickHover();
  });
  canvas.addEventListener("pointerup", e => {
    aim(e);
    const wasClick = drag && drag.moved < 6; drag = null;
    lookGoal = 0; // let go and the view settles back on the path
    if (!wasClick) return;
    pickHover();
    if (hovered) onPlanet ? open(hovered) : go(hovered);
    else if (free) unfocus();
  });
  function unfocus() { focusPl = null; Object.assign(orbGoal, { tx: 0, ty: PLANE, tz: SZ, dist: TABLE.dist * 0.8, el: 1.1 }); }
  canvas.addEventListener("wheel", e => {
    if (!free) return;                             // on the path, the wheel scrolls the page
    e.preventDefault();
    orbGoal.dist = clamp(orbGoal.dist * (1 + e.deltaY * 0.0015), 1.2, 22);
  }, { passive: false });
  canvas.addEventListener("pointerleave", () => { if (!drag) setHover(null); });
  el.addEventListener("keydown", e => {
    if (free && e.key === "Escape") { if (focusPl) unfocus(); else if (onLeave) onLeave(); }
    else if (free && e.key === "ArrowLeft") orbGoal.yaw += 0.2;
    else if (free && e.key === "ArrowRight") orbGoal.yaw -= 0.2;
    else if (e.key === "ArrowLeft") lookGoal = clamp(lookGoal + 0.15, -0.7, 0.7);
    else if (e.key === "ArrowRight") lookGoal = clamp(lookGoal - 0.15, -0.7, 0.7);
    else return;
    e.preventDefault();
  });

  function pickHover() {
    ray.setFromCamera(mouse, camera);
    const hit = ray.intersectObjects([...forges.map(f => f.group), ...planets.map(q => q.body)], true)[0];
    onPlanet = !!(hit && hit.object.userData.planet);
    setHover(hit ? hit.object.userData.forge : null);
  }
  function setHover(id) {
    if (hovered === id) return;
    hovered = id;
    canvas.style.cursor = id ? "pointer" : "grab";
    forges.forEach(f => {
      f.lab.classList.toggle("on", f.id === id);
      f.group.scale.setScalar(f.id === id ? 1.06 : 1);
    });
    planets.forEach(q => q.lab.classList.toggle("on", q.id === id));
  }
  function go(id) { location.hash = "#/" + id; }
  // A planet: the camera flies into it, then its project view opens. A forge opens straight away.
  let fly = null, onPlanet = false;
  function open(id) {
    const pl = planets.find(q => q.id === id);
    if (!pl || reduced) return go(id);
    if (fly) return;
    focusPl = pl;
    const f = new THREE.Vector3(); camera.getWorldDirection(f);
    fly = { pl, t0: performance.now(), from: camera.position.clone(), look: camera.position.clone().add(f.multiplyScalar(camera.position.distanceTo(pl.g.position))) };
    el.classList.add("flying");
  }
  const fv = new THREE.Vector3(), fl = new THREE.Vector3();
  function flyStep(now) {
    const t = ease(clamp((now - fly.t0) / 1100, 0, 1)), at = fly.pl.g.position;
    fv.copy(fly.from).sub(at).normalize().multiplyScalar(fly.pl.size * 3.2).add(at);  // stop just in front of it
    camera.position.lerpVectors(fly.from, fv, t);
    fl.lerpVectors(fly.look, at, Math.min(1, t * 1.6));
    camera.lookAt(fl);
    if (t >= 1 && !fly.done) { fly.done = true; const id = fly.pl.id; el.classList.add("leaving"); setTimeout(() => go(id), 180); }  // fade out, then the project view fades in   // stays put until the project view takes over (stop() clears it)
  }

  function resize() {
    const w = el.clientWidth, h = el.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(el);

  const v = new THREE.Vector3();
  function frame(now) {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000 || 0, 0.05); last = now;
    look += (lookGoal - look) * Math.min(dt * 6, 1);
    moveSystem(dt, now);
    if (free) {
      if (focusPl) Object.assign(orbGoal, { tx: focusPl.g.position.x, ty: focusPl.g.position.y, tz: focusPl.g.position.z });
      const k = Math.min(dt * 5, 1);
      for (const key in orb) orb[key] += (orbGoal[key] - orb[key]) * k;
    }
    if (fly) flyStep(now); else place();
    if (!reduced) {
      forges.forEach((f, i) => { if (f.light) f.light.intensity = f.base * (0.82 + 0.18 * Math.sin(now / 90 + i * 1.7) * Math.sin(now / 233 + i)); });
      ringMat.opacity = 0.6 + 0.3 * Math.sin(now / 420);
      beamMat.opacity = 0.07 + 0.03 * Math.sin(now / 600);
    }
    if (sparkPts) {
      const pos = sparkPts.geometry.attributes.position, life = sparkPts.geometry.userData.life;
      for (let i = 0; i < SPARKS; i++) {
        life[i] += dt * 0.55;
        const src = sparkSrc[i % sparkSrc.length];
        if (life[i] >= 1) life[i] = 0;
        const l = life[i], s = i * 12.9898;
        pos.setXYZ(i, src.pit.x + Math.sin(s + l * 3) * 0.3 * l, src.pit.y + l * 2.4, src.pit.z + Math.cos(s * 1.3 + l * 2) * 0.3 * l);
      }
      pos.needsUpdate = true;
    }
    renderer.render(scene, camera);
    // Labels: ongoing ones always, then nearest first; one that would cover a nearer label is hidden (hover or focus shows it).
    const w = el.clientWidth, h = el.clientHeight, placed = [];
    [...forges, ...planets].map(f => { const at = f.at ? f.at() : f.top; return { f, at, d: camera.position.distanceTo(at) }; })
      .sort((a, b) => (b.f.status === "ongoing") - (a.f.status === "ongoing") || a.d - b.d).forEach(({ f, at, d }) => {
      v.copy(at).project(camera);
      const x = (v.x + 1) / 2 * w, y = (1 - v.y) / 2 * h;
      const lw = f.lab.offsetWidth || 80, lh = f.lab.offsetHeight || 24;
      const box = { l: x - lw / 2, r: x + lw / 2, t: y - lh, b: y };
      const off = v.z > 1 || v.x < -1.2 || v.x > 1.2;
      const covered = placed.some(p => box.l < p.r && box.r > p.l && box.t < p.b && box.b > p.t);
      const show = !off && (!covered || f.status === "ongoing" || f.id === hovered || f.lab === document.activeElement);
      f.lab.style.opacity = show ? "1" : "0";
      f.lab.style.pointerEvents = show ? "auto" : "none";
      if (show) placed.push(box);
      if (!off) f.lab.style.transform = "translate(-50%,-100%) translate(" + x.toFixed(1) + "px," + y.toFixed(1) + "px)";
      f.lab.style.zIndex = String(1000 - Math.round(d * 10));
    });
  }

  build(projects);
  resize();
  place();
  const api = {
    update(list) { build(list); },
    setProgress(p) { progress = clamp(p, 0, 1); },
    // take over the camera at the table (on), or give it back to the scroll path (off); leave() is called on Esc
    explore(on, leave) {
      free = !!on; onLeave = leave || null; focusPl = null;
      Object.assign(orb, TABLE); Object.assign(orbGoal, TABLE);
      if (free) el.focus({ preventScroll: true });
    },
    start() { if (running) return; fly = null; focusPl = null; el.classList.remove("flying", "leaving"); running = true; last = performance.now(); raf = requestAnimationFrame(frame); },
    stop() { running = false; cancelAnimationFrame(raf); fly = null; focusPl = null; el.classList.remove("flying", "leaving"); },
    destroy() { api.stop(); ro.disconnect(); renderer.dispose(); el.innerHTML = ""; },
  };
  api.start();
  return api;
}
