/* Solar System: Gravity Slinger — the sandbox: camera, throwing, impacts, missions, stats. */
(function () {
  'use strict';
  const T = THREE, { World, Judge, missionWorld, padShot, DT, TAU } = PHYS, { SYSTEMS, PAYLOADS, MISSIONS, TRICKS } = DATA;
  const $ = id => document.getElementById(id), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t;
  const PAY = {}; PAYLOADS.forEach(p => PAY[p.id] = p);
  const gl = $('gl'), ov = $('ov'), cx = ov.getContext('2d');
  const Q = new URLSearchParams(location.search), touch = matchMedia('(pointer: coarse)').matches;
  const LOW = Q.has('low') || (touch && Math.min(screen.width, screen.height) < 700);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // ---- saves ----
  const KEY = 'solarSystem.sandbox', MKEY = 'solarSystem.missions', MUTE = 'solarSystem.muted';
  const get = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } }, put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const save = Object.assign({ tricks: {}, thrown: 0, hits: 0, busted: 0, top: 0, laps: 0, rush: 0, far: 0 }, get(KEY, {})); save.tricks = save.tricks || {};
  const stars = get(MKEY, {}); let saveT = 0; const dirty = () => { saveT = saveT || 1; };

  // ---- sound ----
  let muted = false; try { muted = localStorage.getItem(MUTE) === '1'; } catch (e) {} let ac;
  function beep(f, d, type, v, slide, when) { if (muted) return; try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); const t = ac.currentTime + (when || 0), o = ac.createOscillator(), g = ac.createGain(); o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), t + d); g.gain.setValueAtTime(v || .05, t); g.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d); } catch (e) {} }
  let nbuf; function boomS(v, d) { if (muted) return; try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (!nbuf) { nbuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const a = nbuf.getChannelData(0); for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1; } const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), t = ac.currentTime; s.buffer = nbuf; f.type = 'lowpass'; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(50, t + d); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + d); s.connect(f).connect(g).connect(ac.destination); s.start(); s.stop(t + d); } catch (e) {} }
  const sfx = { click: () => beep(880, .04, 'triangle', .03), fling: () => beep(220, .35, 'sawtooth', .035, 620), ding: n => beep(520 * Math.pow(1.122, n || 0), .16, 'triangle', .05), win: () => [523, 659, 784, 1046].forEach((f, i) => beep(f, .2, 'triangle', .06, 0, i * .1)), lose: () => beep(260, .3, 'triangle', .05, -140), whoosh: () => beep(320, .4, 'sine', .04, 700), boing: () => beep(180, .22, 'sine', .09, 420), quack: () => { beep(420, .1, 'sawtooth', .05, -120); beep(380, .12, 'sawtooth', .05, -140, .11); }, moo: () => beep(170, .5, 'sawtooth', .05, -60) };
  const muteUI = () => $('bMute').innerHTML = muted ? '&#128263;' : '&#128266;'; muteUI();
  $('bMute').onclick = () => { muted = !muted; try { localStorage.setItem(MUTE, muted ? '1' : '0'); } catch (e) {} muteUI(); };

  // ---- state ----
  let sys, world, views = [], things = new Map(), group, gateMeshes = [], W = 1, H = 1, FPX = 900;
  let mode = 'launch', pay = PAY.comet, speed = 1, names = true, impactCam = true, detail = false, aim = null, last = null, hero = null;
  let play = null; // null = sandbox; {m,...} mission; {rush:true,...}
  let pops = [], chunks = [], cine = null, slow = 1, shake = 0, acc = 0, mapOn = null, preAll = null, hover = null, statT = 0, tab = 'sel', panel = null, hist = [], damage = false, comets = 0;
  const cam = { yaw: .6, pitch: .5, dist: 30, gd: 30, gy: .6, gp: .5, x: 0, y: 0, z: 0, ox: 0, oz: 0, f: null, ride: false };
  const botH = () => ($('dock').offsetHeight || 170) - 24 + ($('bar').hidden ? 0 : $('bar').offsetHeight); // screen taken by the controls
  const sfit = R => R * 1.06 / (Math.tan(21 * Math.PI / 180) * Math.min(1.14 * (H - botH() - 50) / H, W / H * .96));
  const AUA = [[0, 0]].concat(SYSTEMS[0].bodies.filter(b => b.kind === 'planet').map(b => [b.a, b.real.au]));
  function au(r) { if (sys.id !== 'solar') return r / 58; for (let i = 1; i < AUA.length; i++) if (r <= AUA[i][0]) { const a = AUA[i - 1], b = AUA[i]; return lerp(a[1], b[1], (r - a[0]) / (b[0] - a[0])); } return 39.5 * r / 345; }
  // Speeds are shown in real km/s: a planet's own orbit speed comes out at its true figure.
  function kms(v, r) { return sys.id === 'solar' ? v * 29.8 / Math.sqrt(Math.max(.02, au(r))) / Math.sqrt(30000 / Math.max(2, r)) : v * 1.307; }
  const YEAR = TAU / Math.sqrt(30000 / (58 * 58 * 58)); const fmt = n => Math.round(n).toLocaleString('en-US');
  const when = s => { const d = s / YEAR * 365.25; return !isFinite(d) ? 'never' : d < 2 ? (d * 24).toFixed(1) + ' hours' : d < 730 ? fmt(d) + ' days' : (d / 365.25).toFixed(1) + ' years'; };
  const domName = i => i < 0 ? (world.single >= 0 ? 'nothing' : sys.centerName) : world.bodies[i].d.name;

  // ---- building a system ----
  function clearScene() { if (group) G.scene.remove(group); things.forEach(t => dropThing(t)); things.clear(); chunks.forEach(c => G.scene.remove(c.m)); chunks = []; gateMeshes.forEach(g => G.scene.remove(g)); gateMeshes = []; }
  const G = GFX;
  function newWorld(w) {
    things.forEach(t => dropThing(t)); things.clear(); chunks.forEach(c => G.scene.remove(c.m)); chunks = []; gateMeshes.forEach(g => G.scene.remove(g)); gateMeshes = [];
    const g = world ? world.gmul : 1; world = w; world.gmul = play ? 1 : g; world.on = onEvent; hero = null; damage = false; cine = null; slow = 1;
    if (cam.f && cam.f.o) focus(home(), null, true); else if (cam.f) cam.f = { b: world.body(cam.f.b.d.id) };
    views.forEach(v => { v.g.visible = true; v.line && (v.line.visible = true); const m = v.g.body && v.g.body.material.uniforms; if (m && m.uScar) { m.uScar.value.forEach(s => s.w = 0); m.uHeat.value.fill(0); m.uCrack.value = 0; m.uHot.value = 0; } v.scars = 0; });
    for (const q of world.gates) { const m = new T.Mesh(new T.TorusGeometry(q.r, .45, 10, 48), new T.MeshBasicMaterial({ color: 0xffd23a })); m.position.set(q.x, 0, q.z); m.q = q; m.add(G.glow(0xffd23a, q.r * 3, .4)); G.scene.add(m); gateMeshes.push(m); }
    buildGoto();
  }
  const home = () => ({ b: world.bodies[0] });
  async function enter(id, quiet) {
    $('load').classList.remove('off'); $('lt').textContent = 'PAINTING PLANETS...'; const nx = SYSTEMS.find(s => s.id === id);
    clearScene(); sys = nx; group = new T.Group(); views = []; cam.f = null;
    const tick = () => new Promise(r => setTimeout(r, 0)); await tick();
    skyG && G.scene.remove(skyG); skyG = G.sky(sys.sky); G.scene.add(skyG);
    for (let i = 0; i < sys.bodies.length; i++) {
      const d = sys.bodies[i], g = G.bodyMesh(d), v = { d, g, scars: 0, spin: Math.random() * 6 }; group.add(g);
      if (d.a && !d.parent && !d.omega) { v.line = G.orbitLine(d); group.add(v.line); } else if (d.parent) { v.line = G.orbitLine(d); group.add(v.line); }
      views.push(v); $('lb').style.width = (i + 1) / sys.bodies.length * 100 + '%'; await tick();
    }
    belts = []; if (sys.belt) belts.push(G.belt(sys.belt)); if (sys.kuiper) belts.push(G.belt(sys.kuiper, true)); belts.forEach(b => group.add(b));
    G.scene.add(group); world = null; newWorld(new World(sys));
    if (!quiet) { focus(home(), null, true); const p = world.body(sys.pad); cam.f = { b: p }; cam.x = p.x; cam.z = p.z; cam.dist = p.d.r * 4.2; cam.yaw = Math.atan2(world.cx - p.x, world.cz - p.z) + .9; cam.pitch = .18; cam.gy = cam.yaw + .3; cam.gp = .85; focus(home(), sfit(sys.id === 'solar' ? 105 : 110)); }
    $('load').classList.add('off'); $('top').querySelector('h1').textContent = sys.name;
  }
  let skyG = null, belts = [];

  // ---- camera ----
  function focus(f, dist, snap) { const p = fpos(f); if (!snap && cam.f) { cam.ox = cam.x - p.x; cam.oz = cam.z - p.z; } else cam.ox = cam.oz = 0; cam.f = f; cam.ride = false; if (dist) cam.gd = dist; gotoSel(); hist = []; }
  const fpos = f => f.o ? f.o : f.b;
  const flyR = d => d.r * (d.rings ? 8.5 : d.kind === 'star' ? 6 : d.kind === 'hole' ? 9 : 5.2) * Math.max(1, .8 / (W / H));
  function flyTo(b) { detail = false; focus({ b }, flyR(b.d)); if (b.d.kind !== 'star' && b.d.kind !== 'hole') { cam.gp = .32; cam.gy = near(cam.yaw, Math.atan2(world.cx - b.x, world.cz - b.z) + .75); } if (panel === 'stats') { tab = 'sel'; drawPanel(); } }
  const near = (from, to) => from + PHYS.wrap(to - from);
  function zoom(k) { const f = cam.f, r = f.o ? 1.2 : f.b.d.r; cam.gd = clamp(cam.gd * k, r * (f.o ? 1.6 : f.b.d.kind === 'hole' ? 3 : 1.25), sfit(sys.edge) * 1.7); }
  function camStep(dt) {
    const f = cam.f, p = fpos(f), k = 1 - Math.exp(-dt * 4.5);
    if (f.b && !f.b.alive && f.b.gone > 9 && !cine) focus(home(), sfit(110));
    if (f.o && !f.o.alive && !cine) { const d = f.o.dom >= 0 ? world.bodies[f.o.dom] : world.bodies[0]; if (!f.t) f.t = 1.6; f.t -= dt; if (f.t < 0) focus({ b: d.alive ? d : world.bodies[0] }, Math.max(cam.gd, flyR(d.d) * 2)); }
    cam.ox *= 1 - k; cam.oz *= 1 - k; cam.x = p.x + cam.ox; cam.z = p.z + cam.oz;
    if (cam.ride && f.o && f.o.alive) { const c = world.ref(f.o.dom), vx = f.o.vx - c.vx, vz = f.o.vz - c.vz; cam.gy = near(cam.yaw, Math.atan2(-vx, -vz)); }
    cam.yaw += (cam.gy - cam.yaw) * (cam.ride ? k * .5 : k * 1.4 > 1 ? 1 : k * 1.4); cam.pitch += (cam.gp - cam.pitch) * k; cam.dist = Math.exp(lerp(Math.log(cam.dist), Math.log(cam.gd), 1 - Math.exp(-dt * 3.2)));
    const c = G.cam, cp = Math.cos(cam.pitch), sh = shake * cam.dist * .012; shake = Math.max(0, shake - dt * 1.6);
    c.position.set(cam.x + Math.sin(cam.yaw) * cp * cam.dist + (Math.random() - .5) * sh, Math.sin(cam.pitch) * cam.dist + (Math.random() - .5) * sh, cam.z + Math.cos(cam.yaw) * cp * cam.dist);
    c.lookAt(cam.x, 0, cam.z); cam.sh = lerp(cam.sh || 0, (botH() - 50) / 2 * clamp((cam.dist - 20) / 150 + .35, .35, 1), k); c.setViewOffset(W, H, 0, mapOn ? 0 : cam.sh, W, H); c.near = Math.max(.03, cam.dist * .015); c.far = 12000; c.updateProjectionMatrix(); c.updateMatrixWorld();
    skyG && skyG.position.copy(c.position);
  }
  const pv = new T.Vector3();
  function scr(x, z, y) { pv.set(x, y || 0, z); const d = pv.distanceTo(G.cam.position); pv.project(G.cam); return { x: (pv.x + 1) * W / 2, y: (1 - pv.y) * H / 2, s: FPX / d, ok: pv.z < 1 && pv.z > -1 }; }
  function plane(sx, sy) { pv.set(sx / W * 2 - 1, 1 - sy / H * 2, .5).unproject(G.cam).sub(G.cam.position); if (pv.y > -1e-4) return null; const t = -G.cam.position.y / pv.y; const x = G.cam.position.x + pv.x * t, z = G.cam.position.z + pv.z * t; return Math.hypot(x, z) > 6000 ? null : { x, z }; }
  function pick(sx, sy, pad) {
    let best = null, bd = 1e9; const try_ = (f, x, z, r, min) => { const s = scr(x, z); if (!s.ok) return; const d = Math.hypot(s.x - sx, s.y - sy), R = Math.max(r * s.s, min); if (d < R + (pad || 0) && d - r * s.s * .2 < bd) { bd = d; best = f; } };
    world.objs.forEach(o => { if (o.pay.id !== 'spark') try_({ o }, o.x, o.z, o.r, 12); });
    world.bodies.forEach((b, i) => { if (b.alive && views[i].g.visible) try_({ b }, b.x, b.z, b.d.r * views[i].k, b.p >= 0 ? 8 : 13); }); return best;
  }

  // ---- things in flight ----
  const TN = 340;
  function thingFor(o) {
    let t = things.get(o.id); if (t) return t; const p = o.pay; t = { o, g: G.thing(p), tr: G.trail(p.tail || p.col, TN), pts: [], sp: Math.random() * 6, spin: .4 + Math.random() }; t.g.add(new T.Object3D()); G.scene.add(t.g, t.tr); things.set(o.id, t); return t;
  }
  function dropThing(t) { G.scene.remove(t.g, t.tr); t.tr.geometry.dispose(); t.tr.material.dispose(); }
  function frameBody() { // draw paths relative to the planet being watched, so orbits look like orbits
    const f = cam.f; if (world.chaos || !f) return null; if (f.b) return f.b.d.a && !f.b.d.omega ? (f.b.p >= 0 ? world.bodies[f.b.p] : f.b) : null;
    const d = f.o.dom; return d >= 0 && d !== world.single && !world.bodies[d].d.omega && cam.dist < world.bodies[d].soi * 5 ? world.bodies[d] : null;
  }
  const tb = {};
  function drawThings(dt, simdt) {
    const fb = frameBody(), cache = new Map(), step = Math.floor(world.t * 20);
    const off = t => { let c = cache.get(t); if (!c) { world.at(fb, t, tb); cache.set(t, c = { x: fb.x - tb.x, z: fb.z - tb.z }); } return c; };
    const seen = new Set();
    for (const o of world.objs) {
      const t = thingFor(o); seen.add(o.id); const s = scr(o.x, o.z), min = o.pay.id === 'spark' || o.pay.id === 'debris' ? 5 : o.gm ? 14 : 24; const k = Math.max(o.r * (o.gm ? 2 : 1.5) * (o.size || 1), Math.min(min / s.s, 14));
      t.g.position.set(o.x, 0, o.z); t.g.scale.setScalar(k); const dir = Math.atan2(-o.vz, o.vx), v = Math.hypot(o.vx, o.vz);
      if (o.pay.id === 'levi') { t.g.inner.rotation.y = dir; const fl = o.boosting && o.fuel > 0; t.g.flame.material.opacity = fl ? .9 : .12; if (fl) G.puff(o.x - o.vx / v * k, 0, o.z - o.vz / v * k, -o.vx * .1, 0, -o.vz * .1, '#ff9a30', k * .7, .5); }
      else if (o.pay.id === 'car' || o.pay.id === 'firework') { t.g.inner.rotation.y = dir; }
      else if (o.pay.id === 'hole') { t.g.holeG.hole.material.uniforms.uCen.value.set(o.x, 0, o.z); t.g.holeG.hole.material.uniforms.uRad.value = .5 * k; }
      else if (o.pay.id === 'neutron') t.g.beam.rotation.y += dt * 9;
      else { t.g.inner.rotation.y += dt * t.spin * (simdt ? 1.4 : 0); if (!o.gm) t.g.inner.rotation.x += dt * t.spin * .5 * (simdt ? 1 : 0); }
      if (simdt > 0 && o.pay.tail && (o.pay.id !== 'spark' || Math.random() < .4) && world.objs.length < 90) { // tails blow away from the star
        const dx = o.x - world.cx, dz = o.z - world.cz, d = Math.hypot(dx, dz) || 1, b = clamp(60 / d, .35, 1.5), n = o.pay.id === 'comet' || o.pay.id === 'shower' ? 2 : 1;
        for (let i = 0; i < n; i++) G.puff(o.x + (Math.random() - .5) * k * .4, (Math.random() - .5) * k * .4, o.z + (Math.random() - .5) * k * .4, o.vx * .35 + dx / d * 9 * b + (Math.random() - .5) * 1.5, (Math.random() - .5) * 1.5, o.vz * .35 + dz / d * 9 * b + (Math.random() - .5) * 1.5, o.pay.tail, k * .9, .8);
      }
      if (t.step !== step && simdt > 0) { t.step = step; t.pts.push({ x: o.x, z: o.z, t: world.t }); if (t.pts.length > TN - 1) t.pts.shift(); }
      const n = t.pts.length, pa = t.tr.geometry.attributes.position, al = t.tr.geometry.attributes.a;
      for (let i = 0; i < n; i++) { const q = t.pts[i], c = fb ? off(q.t) : null; pa.setXYZ(i, q.x + (c ? c.x : 0), 0, q.z + (c ? c.z : 0)); al.setX(i, Math.pow(i / n, 1.4) * .75); }
      pa.setXYZ(n, o.x, 0, o.z); al.setX(n, .8); pa.needsUpdate = al.needsUpdate = true; t.tr.geometry.setDrawRange(0, n + 1);
    }
    things.forEach((t, id) => { if (!seen.has(id)) { dropThing(t); things.delete(id); } });
  }
  function drawBodies(dt, simdt) {
    const L = G.L, w = world.bodies; L.uT.value += dt * (speed ? 1 : 0);
    const st = world.bodies.filter(b => b.alive && (b.d.kind === 'star' || b.d.kind === 'hole')); const big = world.objs.find(o => o.pay.id === 'minisun' || o.pay.id === 'neutron');
    const l0 = st[0], l1 = big || st[1]; if (l0) { L.uL0.value.set(l0.x, 0, l0.z); L.uC0.value.set(l0.d.kind === 'hole' ? '#ffcf9a' : sys.id === 'twin' ? '#ffd9a0' : '#fff6ea'); } else L.uC0.value.set('#10131c');
    if (l1) { L.uL1.value.set(l1.x, 0, l1.z); L.uC1.value.set(big ? (big.pay.id === 'neutron' ? '#5a86c0' : '#ffdf9a') : l1.d.col).multiplyScalar(big ? .9 : .75); } else L.uC1.value.set('#000');
    G.lamp.position.copy(L.uL0.value); G.lamp.intensity = l0 ? 1.7 : .2; G.lamp2.position.copy(L.uL1.value); G.lamp2.intensity = l1 ? .9 : 0; G.lamp2.color.copy(L.uC1.value);
    for (let i = 0; i < w.length; i++) {
      const b = w[i], v = views[i], d = b.d, g = v.g; if (!b.alive) { g.visible = false; if (v.line) v.line.visible = false; continue; }
      const s = scr(b.x, b.z); let show = true; if (b.p >= 0 && !b.free) show = d.a * s.s > 15; g.visible = show; const min = d.kind === 'star' ? 7 : b.p >= 0 ? 2 : 5.5; v.k = clamp(min / (d.r * s.s), 1, b.p >= 0 ? 1.5 : 6); g.scale.setScalar(v.k); g.position.set(b.x, 0, b.z); v.s = s;
      if (g.hole) { g.hole.material.uniforms.uCen.value.set(b.x, 0, b.z); g.hole.material.uniforms.uRad.value = g.rad * v.k; }
      else if (g.tilt) { v.spin += simdt * (d.spin || .15); g.body.rotation.y = v.spin; const u = g.body.material.uniforms; for (let k = 0; k < 8; k++) u.uHeat.value[k] = Math.max(.0, u.uHeat.value[k] - simdt * .11 * u.uHeat.value[k] - simdt * .008); const hp = b.hp / (40 + d.r * 25); u.uCrack.value = lerp(u.uCrack.value, hp < .62 ? (1 - hp / .62) * .9 + .1 : 0, .08); u.uHot.value = Math.max(0, u.uHot.value - dt * 2.2); }
      if (v.line) { const p = b.p >= 0 ? w[b.p] : null, m = v.line.material.uniforms; v.line.visible = show && !b.free && (p ? cam.dist < 260 : !world.chaos); if (p) v.line.position.set(p.x, 0, p.z); if (!d.e) m.uP.value = ((b.ph + b.w * world.t) / TAU * (d.back ? -1 : 1)) % 1 + 1; else { const M = PHYS.wrap((b.ph + b.w * world.t) % TAU); let E = M; for (let k = 0; k < 6; k++) E -= (E - d.e * Math.sin(E) - M) / (1 - d.e * Math.cos(E)); m.uP.value = E / TAU + 1; } if (d.back) m.uP.value = 1 - (m.uP.value % 1); m.uO.value = p ? .7 : cam.f.b === b || (hover && hover.b === b) ? 1.5 : .85; }
      if (d.tail && simdt > 0) { const x = b.x, z = b.z, r = Math.hypot(x, z) || 1, n = r < 120 ? 2 : 1; for (let k = 0; k < n; k++) if (r < 220) G.puff(x, 0, z, x / r * 14 + b.vx * .3 + Math.random() - .5, Math.random() - .5, z / r * 14 + b.vz * .3 + Math.random() - .5, '#9fdcff', v.k * 1.1, clamp(60 / r, .4, 1.6)); }
    }
    belts.forEach((b, i) => b.children.forEach((c, k) => c.rotation.y += simdt * (i ? .012 : .1) * (1 + k * .06)));
    gateMeshes.forEach(m => { m.rotation.y += dt * 1.1; m.visible = !m.q.got; });
    for (let i = chunks.length - 1; i >= 0; i--) { const c = chunks[i]; c.t -= simdt; if (c.t <= 0) { G.scene.remove(c.m); chunks.splice(i, 1); continue; } c.m.position.x += c.vx * simdt; c.m.position.y += c.vy * simdt; c.m.position.z += c.vz * simdt; c.m.rotation.x += c.w * simdt; c.m.rotation.y += c.w * .7 * simdt; c.m.material.emissiveIntensity = Math.max(0, c.t / c.life * 1.5 - .5) * .5; if (c.t < 1.5) c.m.scale.multiplyScalar(.985); }
  }

  // ---- events ----
  function pop(x, z, text, col, big, key) { const f = cam.f && cam.f.b && cam.f.b.d.a ? cam.f.b : null; if (key) pops = pops.filter(p => p.key !== key); pops.push({ x: f ? x - f.x : x, z: f ? z - f.z : z, f, key, text, col: col || '#ffe600', t: 0, big }); if (pops.length > 12) pops.shift(); }
  function trick(id, o, extra) {
    if (play && play.m) { pop(o.x, o.z, TRICKS[id][0], '#ffe600'); return; }
    if (o.did && o.did[id] && !['orbit', 'bounce'].includes(id)) return; o.did = o.did || {}; o.did[id] = 1; const first = !save.tricks[id]; save.tricks[id] = (save.tricks[id] || 0) + 1; dirty();
    pop(o.x, o.z, TRICKS[id][0] + (extra ? ' ' + extra : '!') + (first ? '  NEW TRICK' : ''), first ? '#6bffd1' : '#ffe600', first, id); if (first) sfx.win(); else sfx.ding(save.tricks[id] % 8);
  }
  function scar(b, x, z, size, heat) {
    const v = views[b.i], m = v.g.body, u = m.material.uniforms; if (!u.uScar) return; pv.set(x - b.x, 0, z - b.z).normalize(); pv.y = (Math.random() - .5) * .7; m.updateMatrixWorld(); const q = new T.Matrix4().copy(m.matrixWorld).invert(); const p = new T.Vector3(b.x, 0, b.z).add(pv.multiplyScalar(b.d.r)).applyMatrix4(q).normalize();
    let k = v.scars++ % 8; u.uScar.value[k].set(p.x, p.y, p.z, clamp(size, .06, .85)); u.uHeat.value[k] = heat;
  }
  function strike(b, o, sp) { // a small thing hits a solid world
    const e = o.pay.boom * clamp(Math.pow(sp / 32, 1.3), .4, 2.5) * (o.size || 1), big = e / (b.d.r * 14 + 8), nx = (o.x - b.x), nz = (o.z - b.z), n = Math.hypot(nx, nz) || 1, x = b.x + nx / n * b.d.r, z = b.z + nz / n * b.d.r;
    G.burst(x, z, ['#ffe9b0', '#ff9a3a', '#ff5a1a', o.pay.col], clamp(20 + e * 5, 20, 190), 3 + b.d.r * .8 + e * .12, .2 + Math.min(.8, e * .024) * Math.min(1, b.d.r / 2), 1.1, b.vx, b.vz); G.wave(x, z, 1.2 + b.d.r * .4 + e * .16, 0xffb060, .8, b.vx, b.vz); boomS(clamp(.05 + e * .012, .05, .4), clamp(.4 + e * .05, .4, 2.2)); shake = Math.min(1.6, shake + e * .03);
    scar(b, x, z, (.12 + Math.sqrt(e) * .085) / Math.sqrt(Math.max(.4, b.d.r / 2)), clamp(.6 + e * .05, .6, 1.8));
    if (play) return; b.hp -= e; damage = true; if (!o.pay.hidden) save.hits++; dirty(); const hp = Math.max(0, b.hp) / (40 + b.d.r * 25);
    if (e > 25 && b.hp > 0) for (let i = 0; i < 9; i++) { const a = Math.atan2(nz, nx) + (Math.random() - .5) * 2, s = Math.sqrt(2 * (b.d.gm || 5) / b.d.r) * (.75 + Math.random() * .5); world.launch(PAY.debris, b.x + Math.cos(a) * (b.d.r + .6), b.z + Math.sin(a) * (b.d.r + .6), b.vx + Math.cos(a) * s, b.vz + Math.sin(a) * s, { size: .4 + Math.random() * .5, from: b.i }); }
    if (b.hp <= 0) { trick('boom', o); world.killBody(b, 'smash', o); } else pop(b.x, b.z, b.d.name + ' ' + Math.round(hp * 100) + '%', hp < .4 ? '#ff7a5a' : '#ffd98a', false, 'hp' + b.i);
  }
  function onEvent(k, e) {
    const { o, b } = e; if (play && play.judge) play.judge.feed(k, e);
    if (k === 'hit') {
      const sp = Math.hypot(o.vx - b.vx, o.vz - b.vz), star = b.d.kind === 'star' || b.d.kind === 'hole';
      if (star) { G.burst(o.x, o.z, b.d.kind === 'hole' ? '#ffb070' : ['#fff0b0', b.d.col], 40, 14, .7, .9, b.vx, b.vz); beep(500, .5, 'sawtooth', .04, -440); trick('sun', o); }
      else { strike(b, o, sp); if (o.pay.id === 'duck') sfx.quack(); if (o.pay.id === 'cow') sfx.moo(); if (o.pay.id !== 'debris' && o.pay.id !== 'spark' && o.from !== b.i) trick(b.d.kind === 'moon' ? 'moonhit' : 'hit', o); }
      if (play && play.rush) rushHit(o, b); if (cine && cine.o === o) cine.t = 3.4;
    } else if (k === 'bounce') { sfx.boing(); G.burst(o.x, o.z, o.pay.col, 14, 6, .35, .5, b.vx, b.vz); trick(o.bounces >= 3 ? 'bouncehome' : 'bounce', o); if (play && play.rush) rushHit(o, b); }
    else if (k === 'lap') { if (o.pay.hidden) return; save.laps++; dirty(); const solo = !b || b.d.kind === 'star' || b.d.kind === 'hole'; if (e.laps === 1) trick(solo ? 'sunlap' : 'orbit', o, solo ? '' : 'of ' + b.d.name); else if (e.laps === 5 && !solo) trick('orbit5', o); }
    else if (k === 'flyby') { if (o.pay.hidden || e.fresh || o.age < 1) return; const kg = kms(e.gain, Math.hypot(o.x, o.z)); if (e.minD < b.d.r * 1.9 && b.d.gm > 100 && b.d.kind !== 'star') trick('skim', o); if (e.ratio > 1.5) trick('mega', o, '+' + kg.toFixed(0) + ' km/s'); else if (e.ratio > 1.12) { trick('sling', o, '+' + kg.toFixed(0) + ' km/s'); } sfx.whoosh(); if (o.visited.length >= 3) trick('combo', o); }
    else if (k === 'escape') { if (!o.pay.hidden) trick('escape', o); }
    else if (k === 'gate') { sfx.ding(o.gates * 3); G.burst(e.g.x, e.g.z, '#ffe14a', 50, 16, .8, 1); pop(e.g.x, e.g.z, 'RING ' + o.gates + '/' + world.gates.length); }
    else if (k === 'gulp') { G.burst(o.x, o.z, o.pay.col, 25, 7, .5, .6, e.h.vx, e.h.vz); beep(300, .3, 'sine', .05, -240); if (e.h.pay.grow) grow(e.h, 200); }
    else if (k === 'crash') crash(o, b);
    else if (k === 'bodygone') gone(b, e.why, e.by);
    else if (k === 'chaos') { damage = true; if (!play) pop(world.cx, world.cz, 'ORBITS UNLOCKED: ANYTHING CAN MOVE', '#ff9a6a', true); }
    if (cine && cine.o === o && !o.alive && k !== 'hit') cine.t = Math.min(cine.t, 2.5);
  }
  function grow(o, gm) { o.gm += gm; o.r = Math.min(9, o.r + gm / 2600); }
  function crash(o, b) { // something with its own gravity runs into a body
    const p = o.pay, d = b.d, star = d.kind === 'star' || d.kind === 'hole'; shake = 1.5; boomS(.35, 2);
    if (star && !d.sat && d.kind === 'hole') { G.burst(o.x, o.z, p.col, 160, 26, 1.6, 1.6, o.vx * .3, o.vz * .3); G.wave(o.x, o.z, 60, 0xffc080, 1.6); return world.kill(o, 'gulped'); }
    if (star && !p.eat) { G.burst(o.x, o.z, ['#fff0b0', '#ff8a3a'], 180, 24, 2, 1.8); G.wave(o.x, o.z, 45, 0xffc060, 1.4); trick('sun', o); return world.kill(o, 'gulped'); }
    if (star && p.id === 'minisun') { G.burst(o.x, o.z, ['#ffffff', '#ffd45e', '#ff8a3a'], 400, 60, 3, 2.4); G.wave(o.x, o.z, 140, 0xfff0c0, 2.4); if (d.gm >= o.gm) return world.kill(o, 'gulped'); }
    if (p.eat) { trick('eat', o); grow(o, p.grow ? d.gm * .5 + 150 : 0); return world.killBody(b, 'eaten', o); }
    if (d.gm > 1200) { b.hp -= (40 + d.r * 25) * .55; scar(b, o.x, o.z, .75, 2.2); views[b.i].g.body.material.uniforms.uHot.value = 1; G.burst(o.x, o.z, ['#ffe9b0', '#ff8a3a', p.col], 260, 22, 1.8, 1.8, b.vx, b.vz); G.wave(o.x, o.z, 34, 0xffb060, 1.5, b.vx, b.vz); if (b.hp <= 0) { trick('boom', o); world.killBody(b, 'smash', o); } world.kill(o, 'gulped'); return; }
    trick('boom', o); o.vx += (b.vx - o.vx) * Math.min(.8, d.gm / o.gm); o.vz += (b.vz - o.vz) * Math.min(.8, d.gm / o.gm); world.killBody(b, 'smash', o);
    if (d.kind !== 'moon') { G.burst(o.x, o.z, [p.col, '#ffcf8a'], 160, 18, 1.4, 1.5, o.vx, o.vz); world.kill(o, 'gulped'); }
  }
  const chunkGeo = {};
  function gone(b, why, by) {
    const d = b.d, R = d.r; views[b.i].g.visible = false; if (!play) { save.busted++; dirty(); } buildGoto(); boomS(.45, 3); shake = 2;
    if (why === 'eaten') { const h = by && by.x != null ? by : b; for (let i = 0; i < 220; i++) { const a = Math.random() * TAU, r = R * (1 + Math.random() * 3); G.puff(b.x + Math.cos(a) * r, (Math.random() - .5) * R, b.z + Math.sin(a) * r, h.vx - Math.sin(a) * 9 - Math.cos(a) * 7, 0, h.vz + Math.cos(a) * 9 - Math.sin(a) * 7, i % 3 ? d.col : '#ffb060', .5 + R * .16, 1.8); } G.wave(b.x, b.z, R * 6, new T.Color(d.col).getHex(), 1.4, b.vx, b.vz); pop(b.x, b.z, d.name + ' GOT EATEN', '#ff9a6a', true); if (cam.f.b === b && by && by.pay) focus({ o: by }, Math.max(cam.gd, R * 9)); return; }
    G.burst(b.x, b.z, ['#ffffff', '#ffd98a', '#ff7a2a', '#ff3a10', d.col], 700, 7 + R * 3.4, .5 + R * .28, 2.6, b.vx, b.vz); for (let i = 0; i < 3; i++) G.wave(b.x, b.z, R * (5 + i * 4), [0xffffff, 0xffb060, 0xff5a20][i], 1 + i * .5, b.vx, b.vz);
    pop(b.x, b.z, d.name + ' DESTROYED', '#ff6a4a', true);
    const n = d.kind === 'moon' ? 9 : 26; for (let i = 0; i < n; i++) { const u = Math.random() * 2 - 1, a = Math.random() * TAU, q = Math.sqrt(1 - u * u), s = R * (.14 + .3 * Math.random()), sp = R * (.7 + 1.5 * Math.random()); const m = new T.Mesh(chunkGeo[i % 4] || (chunkGeo[i % 4] = G.thing(PAY.debris).inner.children[0].geometry), new T.MeshPhongMaterial({ color: new T.Color(0x1c1512).lerp(new T.Color(d.col), .16), emissive: i % 5 === 0 ? 0xd85a08 : 0x2a0a02, emissiveIntensity: 1, flatShading: true, shininess: 4 })); m.scale.set(s * 1.5, s * (1 + Math.random()), s * 1.4); m.position.set(b.x + Math.cos(a) * q * R * .55, u * R * .55, b.z + Math.sin(a) * q * R * .55); G.scene.add(m); const life = 9 + Math.random() * 7; chunks.push({ m, vx: b.vx + Math.cos(a) * q * sp, vy: u * sp, vz: b.vz + Math.sin(a) * q * sp, w: 1 + Math.random() * 2, t: life, life }); }
    for (let i = 0; i < (d.kind === 'moon' ? 6 : 18); i++) { const a = i / 18 * TAU + Math.random(), s = 3 + Math.random() * 9; world.launch(PAY.debris, b.x + Math.cos(a) * R, b.z + Math.sin(a) * R, b.vx + Math.cos(a) * s, b.vz + Math.sin(a) * s, { size: .7 + Math.random() * R * .25 }); }
    if (cine && cine.b === b) { cine.t = 6; cam.gd = Math.max(cam.gd, R * 9); }
  }

  // The camera drops in beside a planet just before the thing you threw arrives, in slow motion.
  let look = 0;
  function impactWatch(dt) {
    if (cine) { cine.t -= dt; slow = lerp(slow, cine.o.alive ? (cine.near < .5 ? .3 : .55) : .4, .15); if (cine.o.alive) cine.near = Math.max(0, cine.near - dt * slow); if (cine.t <= 0 || cine.cancel) { const c = cine; cine = null; if (!c.cancel) { const f = c.f && (c.f.o ? c.f.o.alive : c.f.b.alive) ? c.f : { b: world.bodies[0] }; focus(f, c.d); cam.gp = c.p; cam.gy = c.y; } } return; }
    slow = lerp(slow, aim ? 0 : 1, .25); if (!impactCam || aim || !hero || !hero.alive || cam.ride || hero.gm) return; look -= dt; if (look > 0) return; look = .12;
    const T0 = 1.1 * Math.max(1, Math.min(speed, 2)), r = world.predict(hero.pay, hero.x, hero.z, hero.vx, hero.vz, T0, { from: hero.from, maxC: hero.maxC }), e = r.end; if (!e || e.k !== 'hit' || !e.b || hero.age < .03) return;
    const b = world.bodies[e.b.i], star = b.d.kind === 'star' || b.d.kind === 'hole'; if (star) return; const c0 = r.world.bodies[b.i], a = Math.atan2(e.x - c0.x, e.z - c0.z);
    cine = { o: hero, b, t: 7, near: e.t - world.t, f: cam.f, d: cam.gd, p: cam.gp, y: cam.gy }; const d = flyR(b.d); if (cam.f.b !== b || cam.gd > d * 2.5) { focus({ b }, Math.min(d * (b.d.rings ? .8 : .95), Math.max(d * .6, 4))); cam.gy = near(cam.yaw, a + .6); cam.gp = .3; } if (speed > 1) setSpeed(1);
  }

  // ---- throwing ----
  function padOf() { return world.body((play && play.m && play.m.pad) || sys.pad); }
  function shotFrom(a) { // turn the drag into a launch position and velocity
    const px = Math.hypot(a.x1 - a.x0, a.y1 - a.y0), p0 = a.w0, p1 = plane(a.x1, a.y1) || a.pl; if (!p0 || !p1) return null; a.pl = p1; if (px < 12) return null; const ang = Math.atan2(p1.z - p0.z, p1.x - p0.x);
    if (play) { const b = padOf(), mn = (play.m && play.m.min) || 12, mx = play.m ? play.m.max : 36, sp = lerp(mn, mx, clamp((px - 12) / Math.min(230, H * .34), 0, 1)), s = padShot(b, ang, sp); return Object.assign(s, { from: b.i, dom: b.i, sp, pow: (sp - mn) / (mx - mn), ang }); }
    if (a.b && a.b.alive) { const b = a.b, r = b.d.r + .9 + pay.r, v = Math.sqrt(Math.max(4, b.d.gm) / r) * clamp(px / 85, .2, 3.6), c = Math.cos(ang), s = Math.sin(ang); return { x: b.x + c * r, z: b.z + s * r, vx: b.vx + c * v, vz: b.vz + s * v, from: b.i, dom: b.i, sp: v, ang }; }
    const i = world.domAt(p0.x, p0.z), c = world.ref(i), r = Math.hypot(p0.x - c.x, p0.z - c.z), v = Math.sqrt(Math.max(4, c.d.gm) / Math.max(1, r)) * clamp(px / 130, .1, 3.2); return { x: p0.x, z: p0.z, vx: c.vx + Math.cos(ang) * v, vz: c.vz + Math.sin(ang) * v, dom: i, sp: v, ang };
  }
  function preview(s, p) { const secs = play ? (play.m ? play.m.scan : 8) : (s.dom >= 0 && s.dom !== world.single && !s.from) ? 9 : 13; const r = world.predict(p, s.x, s.z, s.vx, s.vz, secs, { from: s.from }); r.s = s; return r; }
  function send(p, s) {
    if (world.objs.length > 110) { world.objs.filter(o => !o.gm).slice(0, 30).forEach(o => world.kill(o, 'faded')); }
    const n = p.swarm || 1; let o; const base = world.ref(s.dom), rx = s.vx - base.vx, rz = s.vz - base.vz;
    for (let i = 0; i < n; i++) { const a = n > 1 ? (i - (n - 1) / 2) * .035 : 0, k = n > 1 ? 1 + (Math.random() - .5) * .08 : 1, c = Math.cos(a) * k, q = Math.sin(a) * k, side = n > 1 ? (i - (n - 1) / 2) * .22 : 0, l = Math.hypot(rx, rz) || 1; const z = world.launch(p, s.x - rz / l * side, s.z + rx / l * side, base.vx + rx * c - rz * q, base.vz + rx * q + rz * c, { from: s.from, t0: world.t }); if (i === (n >> 1)) o = z; }
    hero = o; save.thrown++; dirty(); sfx.fling(); G.burst(s.x, s.z, p.tail || p.col, 18, 5, .4, .5, base.vx, base.vz); return o;
  }
  function release() {
    const a = aim; aim = null; const s = shotFrom(a); if (!s) return;
    if (play && play.m) return launchMission(s); const p = play ? PAY[play.item] : pay; const o = send(p, s); const c = world.ref(s.dom);
    if (!play) last = { p, dom: s.dom, x: s.x - c.x, z: s.z - c.z, vx: s.vx - c.vx, vz: s.vz - c.vz, from: s.from }; if (speed === 0) setSpeed(1); return o;
  }
  function again() { if (play || !last) return; const l = last, c = l.dom >= 0 ? world.bodies[l.dom] : world.ref(-1); if (l.dom >= 0 && !c.alive) return pop(c.x, c.z, c.d.name + ' IS GONE'); send(l.p, { x: c.x + l.x, z: c.z + l.z, vx: c.vx + l.vx, vz: c.vz + l.vz, dom: l.dom, from: l.from }); }

  // ---- pointer ----
  const ptr = new Map(); let pinch = null, down = null;
  gl.addEventListener('contextmenu', e => e.preventDefault());
  gl.addEventListener('pointerdown', e => {
    if (!world) return; gl.setPointerCapture(e.pointerId); ptr.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (ptr.size === 2) { aim = null; down = null; const [a, b] = [...ptr.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; return; } if (ptr.size > 2) return;
    down = { x: e.clientX, y: e.clientY, moved: false }; const canThrow = mode === 'launch' && e.button === 0 && !e.shiftKey && !mapOn && (!play || !play.over && !(play.m && play.judge));
    if (canThrow) { const f = pick(e.clientX, e.clientY, touch ? 8 : 3), w0 = plane(e.clientX, e.clientY); if (cine) cine.cancel = true; aim = { x0: e.clientX, y0: e.clientY, x1: e.clientX, y1: e.clientY, w0: f && f.b ? { x: f.b.x, z: f.b.z } : w0, b: f && f.b ? f.b : null }; }
  });
  gl.addEventListener('pointermove', e => {
    const p = ptr.get(e.pointerId); if (!p) { hover = world && !mapOn && !touch ? pick(e.clientX, e.clientY, 2) : null; return; } const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (pinch && ptr.size === 2) { const [a, b] = [...ptr.values()], d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2; zoom(pinch.d / Math.max(20, d)); turn(mx - pinch.x, my - pinch.y); pinch = { d, x: mx, y: my }; return; }
    if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 7) down.moved = true;
    if (aim) { aim.x1 = e.clientX; aim.y1 = e.clientY; aim.dirty = true; } else if (down && down.moved) turn(dx, dy);
  });
  function turn(dx, dy) { cam.gy -= dx * .0055; cam.yaw -= dx * .0035; cam.gp = clamp(cam.gp + dy * .005, -.05 + .1, 1.53); if (mapOn) { mapOn.yaw -= dx * .005; mapOn.pitch = clamp(mapOn.pitch + dy * .004, .15, 1.5); } }
  const up = e => {
    if (!ptr.delete(e.pointerId)) return; if (ptr.size === 0) pinch = null; if (e.type === 'pointercancel') { aim = null; down = null; return; }
    if (aim && down && down.moved) release(); else if (down && !down.moved && !mapOn) { aim = null; const f = pick(e.clientX, e.clientY, touch ? 14 : 6); if (f) { sfx.click(); f.b ? flyTo(f.b) : (focus(f, Math.max(9, Math.min(cam.gd, 40))), panel === 'stats' && drawPanel()); } } aim = null; down = null;
  };
  gl.addEventListener('pointerup', up); gl.addEventListener('pointercancel', up);
  gl.addEventListener('wheel', e => { e.preventDefault(); if (cine) cine.cancel = true; zoom(Math.exp(clamp(e.deltaY, -120, 120) * .0016)); }, { passive: false });

  // ---- overlay: labels, aim, preview ----
  const rects = []; const free = (x, y, w, h) => { for (const r of rects) if (x < r[0] + r[2] && x + w > r[0] && y < r[1] + r[3] && y + h > r[1]) return false; return true; };
  const rgba = (h, a) => { const n = parseInt(h.slice(1), 16); return `rgba(${n >> 16},${n >> 8 & 255},${n & 255},${a})`; };
  function tag(x, y, r, a, b, col, force) {
    cx.font = 'bold 12px "Courier New", monospace'; let w = cx.measureText(a).width; if (b) { cx.font = '11px "Courier New", monospace'; w = Math.max(w, cx.measureText(b).width); } w += 12; const h = b ? 32 : 18, o = r + 7;
    const spots = [[x + o * .75 + 6, y - o * .75 - h], [x + o * .75 + 6, y + o * .75], [x - o * .75 - 6 - w, y - o * .75 - h], [x - o * .75 - 6 - w, y + o * .75], [x - w / 2, y - o - h - 8], [x - w / 2, y + o + 8], [x + o + 34, y - h / 2 - 26], [x - o - 34 - w, y - h / 2 + 26]]; let s = spots.find(q => q[0] > 2 && q[0] + w < W - 2 && q[1] > 48 && free(q[0], q[1], w, h)); if (!s) { if (!force) return false; s = spots[0]; }
    rects.push([s[0], s[1], w, h]); cx.strokeStyle = rgba(col, .7); cx.lineWidth = 1; cx.beginPath(); const ex = clamp(x, s[0], s[0] + w), ey = clamp(y, s[1], s[1] + h), d = Math.hypot(ex - x, ey - y) || 1; if (d > r) { cx.moveTo(x + (ex - x) / d * r, y + (ey - y) / d * r); cx.lineTo(ex, ey); cx.stroke(); }
    cx.fillStyle = 'rgba(6,8,20,.72)'; cx.fillRect(s[0], s[1], w, h); cx.fillStyle = col; cx.fillRect(s[0], s[1], 2, h); cx.textAlign = 'left'; cx.fillStyle = '#fff'; cx.font = 'bold 12px "Courier New", monospace'; cx.fillText(a, s[0] + 7, s[1] + 13); if (b) { cx.fillStyle = '#b8c2e8'; cx.font = '11px "Courier New", monospace'; cx.fillText(b, s[0] + 7, s[1] + 26); } return true;
  }
  const guests = i => world.objs.filter(o => !o.pay.hidden && o.dom === i).length;
  function ring(x, z, r, col, dash, w) { cx.beginPath(); for (let i = 0; i <= 40; i++) { const a = i / 40 * TAU, s = scr(x + Math.cos(a) * r, z + Math.sin(a) * r); i ? cx.lineTo(s.x, s.y) : cx.moveTo(s.x, s.y); } cx.strokeStyle = col; cx.lineWidth = w || 1.5; cx.setLineDash(dash || []); cx.stroke(); cx.setLineDash([]); }
  let ghostPath = null, pv0 = null;
  function drawPath(r, fb, col, fade) {
    const pts = r.pts; let L = 0, lx, ly; const n = pts.length; for (let i = 0; i < n; i++) { const q = pts[i]; let x = q.x, z = q.z; if (fb && !world.chaos) { world.at(fb, q.t, tb); x += fb.x - tb.x; z += fb.z - tb.z; } const s = scr(x, z); if (!s.ok) continue; if (lx != null) { L += Math.hypot(s.x - lx, s.y - ly); if (L < 8) { lx = s.x; ly = s.y; continue; } } lx = s.x; ly = s.y; L = 0; cx.globalAlpha = fade * (1 - i / n * .65); cx.fillStyle = col; cx.beginPath(); cx.arc(s.x, s.y, 2.3, 0, TAU); cx.fill(); } cx.globalAlpha = 1;
  }
  function overlay(dt) {
    cx.setTransform(ovS, 0, 0, ovS, 0, 0); cx.clearRect(0, 0, W, H); if (mapOn || !world) return; rects.length = 0;
    [$('goto'), $('views'), $('bar'), $('dock')].forEach(el => { if (el.hidden) return; const r = el.getBoundingClientRect(); rects.push([r.left, r.top + (el.id === 'dock' ? 28 : 0), r.width, r.height]); });
    const m = play && play.m, tgt = m && m.target ? world.body(m.target) : play && play.rush ? world.body(play.target) : null;
    if (play && !(play.m && play.judge)) { const b = padOf(), s = scr(b.x, b.z), R = b.d.r * s.s + 12 + 3 * Math.sin(performance.now() / 200); cx.strokeStyle = '#6bffd1'; cx.lineWidth = 2; cx.beginPath(); cx.arc(s.x, s.y, R, 0, TAU); cx.stroke(); tag(s.x, s.y, R, 'LAUNCH FROM ' + b.d.name.toUpperCase(), null, '#6bffd1', true); }
    if (tgt && tgt.alive) { const s = scr(tgt.x, tgt.z); if (world.catchId === tgt.d.id) ring(tgt.x, tgt.z, tgt.d.r + world.catchR, '#ff5ad0', [6, 5], 2); tag(s.x, s.y, tgt.d.r * s.s + 6, (m && m.type === 'lap' ? 'GO ROUND ' : 'TARGET: ') + tgt.d.name.toUpperCase(), null, '#ff5ad0', true); }
    if (m && m.via) { const b = world.body(m.via), s = scr(b.x, b.z); tag(s.x, s.y, b.d.r * s.s + 6, '1ST: PASS ' + b.d.name.toUpperCase(), null, '#ffe600', true); }
    if (m && m.type === 'sundive') { ring(0, 0, m.near, '#ff9a4a', [5, 5]); ring(0, 0, padOf().d.a, 'rgba(107,255,209,.5)', [3, 7]); } if (m && m.type === 'return') ring(0, 0, m.past, '#ff5ad0', [5, 5]);
    if (ghostPath && !aim) drawPath(ghostPath, null, '#8a93b8', .5);
    // aim
    if (aim) {
      if (aim.dirty || !pv0) { aim.dirty = false; const s = shotFrom(aim); pv0 = s ? preview(s, play ? (m ? PAY[m.pay] : PAY[play.item]) : pay) : null; }
      if (pv0) {
        const s = pv0.s, dm = s.dom >= 0 && s.dom !== world.single ? world.bodies[s.dom] : null, e = pv0.end, far = pv0.pts.some(q => { if (!dm) return true; world.at(dm, q.t, tb); return Math.hypot(q.x - tb.x, q.z - tb.z) > dm.soi * 1.1; }); const fb = dm && !far && !dm.d.omega ? dm : null;
        if (ghostPath) drawPath(ghostPath, null, '#8a93b8', .35); drawPath(pv0, fb, '#fff', 1);
        if (e && e.b && e.k === 'hit') { const g = pv0.world.bodies[e.b.i], x = fb ? g.x + fb.x - (world.at(fb, e.t, tb), tb.x) : g.x, z = fb ? g.z + fb.z - tb.z : g.z, q = scr(x, z), R = Math.max(7, g.d.r * q.s); cx.fillStyle = rgba(g.d.col, R > 60 ? .08 : .35); cx.strokeStyle = g.d.col; cx.lineWidth = 2; cx.beginPath(); cx.arc(q.x, q.y, R, 0, TAU); cx.fill(); cx.stroke(); }
        const p0 = scr(s.x, s.z), c = world.ref(s.dom), sr = Math.hypot(s.vx - c.vx, s.vz - c.vz) || 1, len = clamp(Math.hypot(aim.x1 - aim.x0, aim.y1 - aim.y0), 20, 240), q = scr(s.x + (s.vx - c.vx) / sr * len / p0.s, s.z + (s.vz - c.vz) / sr * len / p0.s), an = Math.atan2(q.y - p0.y, q.x - p0.x); cx.strokeStyle = cx.fillStyle = '#ffe600'; cx.lineWidth = 3; cx.beginPath(); cx.moveTo(p0.x, p0.y); cx.lineTo(q.x, q.y); cx.stroke(); cx.beginPath(); cx.moveTo(q.x + Math.cos(an) * 10, q.y + Math.sin(an) * 10); cx.lineTo(q.x + Math.cos(an + 2.4) * 9, q.y + Math.sin(an + 2.4) * 9); cx.lineTo(q.x + Math.cos(an - 2.4) * 9, q.y + Math.sin(an - 2.4) * 9); cx.fill();
        let t = kms(s.sp, Math.hypot(s.x - world.cx, s.z - world.cz)).toFixed(1) + ' km/s', u = !e ? (play ? 'scanner range ends' : 'keeps flying') : e.k === 'hit' ? 'hits ' + e.b.d.name : e.k === 'lap' ? 'ORBIT round ' + (e.b ? e.b.d.name : sys.centerName) : e.k === 'escape' ? 'leaves for good' : 'gets swallowed'; if (s.pow != null) t += '  ' + Math.round(s.pow * 100) + '%';
        cx.textAlign = 'center'; cx.font = 'bold 14px "Courier New", monospace'; const ly = aim.y1 < aim.y0 ? aim.y1 - 34 : aim.y1 + 34, lx = clamp(aim.x1, 90, W - 90); const w = Math.max(cx.measureText(t).width, cx.measureText(u).width) + 16; cx.fillStyle = 'rgba(6,8,20,.8)'; cx.fillRect(lx - w / 2, ly - 15, w, 38); cx.fillStyle = '#ffe600'; cx.fillText(t, lx, ly); cx.fillStyle = e && e.k === 'lap' ? '#6bffa8' : '#dfe5ff'; cx.fillText(u, lx, ly + 17);
      }
    } else pv0 = null;
    // names
    if (names && !cine) {
      const f = cam.f, order = world.bodies.filter(b => b.alive && views[b.i].g.visible).sort((a, b) => (f.b === b) - (f.b === a) || (a.p >= 0) - (b.p >= 0) || b.d.r - a.d.r);
      const mine = world.objs.filter(o => !o.pay.hidden).sort((a, b) => (b === hero) - (a === hero) || b.gm - a.gm || b.totalLaps - a.totalLaps);
      const lab = o => { const s = scr(o.x, o.z); if (s.ok && s.x > 0 && s.x < W && s.y > 0 && s.y < H) tag(s.x, s.y, 12, o.pay.name, detail || cam.gd < 200 ? (o.out ? 'leaving for good' : o.totalLaps || o.dom >= 0 && o.dom !== world.single ? 'orbiting ' + domName(o.dom) + (o.laps ? ' \u00d7' + o.laps : '') : kms(Math.hypot(o.vx, o.vz), Math.hypot(o.x, o.z)).toFixed(0) + ' km/s') : null, o.pay.col); };
      if (mine[0]) lab(mine[0]);
      for (const b of order) { if (b === tgt || (play && b === padOf())) continue; const v = views[b.i], s = scr(b.x, b.z); if (!s.ok || s.x < -20 || s.x > W + 20 || s.y < 40 || s.y > H) continue; const r = b.d.r * v.k * s.s; if (r > H * .3) continue; let sub = null; if (detail) { const mo = world.bodies.filter(q => q.p === b.i && q.alive && !q.free).length, g = guests(b.i), par = b.p >= 0 && !b.free ? 'orbits ' + world.bodies[b.p].d.name : null; sub = b.i === world.single ? world.bodies.filter(q => q.alive && q.p < 0).length - 1 + ' worlds orbit it' + (g ? ', ' + g + ' yours' : '') : [par, mo ? mo + (mo > 1 ? ' moons' : ' moon') : null, g ? g + ' of yours' : null].filter(Boolean).join(', ') || 'orbits ' + (b.d.kind === 'star' && b.d.omega ? 'its twin' : sys.centerName); } tag(s.x, s.y, Math.max(3, r), b.d.name, sub, b.d.col); }
      mine.slice(1, 16).forEach(lab);
      if (detail && sys.belt) { const a = -.9, s = scr(Math.cos(a) * sys.belt.a, Math.sin(a) * sys.belt.a); tag(s.x, s.y, 2, sys.id === 'heart' ? 'Star rubble' : 'Asteroid belt', sys.belt.n + ' rocks', '#c8b49a'); if (sys.kuiper) { const q = scr(Math.cos(2.4) * sys.kuiper.a, Math.sin(2.4) * sys.kuiper.a); tag(q.x, q.y, 2, 'Kuiper belt', 'icy leftovers', '#9fb8cc'); } }
    }
    if (hover && !aim && !down) { const p = fpos(hover), s = scr(p.x, p.z), r = (hover.b ? hover.b.d.r : 1) * s.s + 5; cx.strokeStyle = '#ffe600'; cx.lineWidth = 1.5; cx.beginPath(); cx.arc(s.x, s.y, Math.max(9, r), 0, TAU); cx.stroke(); }
    const used = []; for (let i = pops.length - 1; i >= 0; i--) {
      const p = pops[i]; p.t += dt; if (p.t > 2.4) { pops.splice(i, 1); continue; } const s = scr(p.x + (p.f ? p.f.x : 0), p.z + (p.f ? p.f.z : 0)); if (!s.ok) continue;
      cx.font = `bold ${p.big ? 19 : 15}px "Courier New", monospace`; const w = cx.measureText(p.text).width / 2 + 6, px = clamp(s.x, w + 4, Math.max(w + 4, W - w - 4)); let y = clamp(s.y - 24 - p.t * 26, 110, H - 200); for (let g = 0; g < 12; g++) { const hit = used.find(u => Math.abs(u[1] - y) < 21 && Math.abs(u[0] - px) < u[2] + w); if (!hit) break; y = hit[1] - 22; } used.push([px, y, w]);
      cx.globalAlpha = Math.min(1, (2.4 - p.t) * 2); cx.textAlign = 'center'; cx.lineWidth = 4; cx.strokeStyle = 'rgba(3,4,10,.85)'; cx.strokeText(p.text, px, y); cx.fillStyle = p.col; cx.fillText(p.text, px, y); cx.globalAlpha = 1;
    }
    if (cine) { cx.fillStyle = '#ff5a4a'; cx.font = 'bold 13px "Courier New", monospace'; cx.textAlign = 'center'; const y = W < 821 ? 108 : 74; cx.fillText('\u25cf IMPACT CAM: ' + cine.b.d.name.toUpperCase(), W / 2, y); }
  }

  // ---- buttons ----
  const seg = (id, at, v) => $(id).querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset[at] === String(v)));
  function setSpeed(s) { speed = s; seg('speeds', 's', s); } $('speeds').onclick = e => { if (e.target.dataset.s) { setSpeed(+e.target.dataset.s); sfx.click(); } };
  function setMode(m) { mode = m; seg('modeSeg', 'm', m); gl.classList.toggle('look', m === 'look'); hint(); } $('modeSeg').onclick = e => { if (e.target.dataset.m) { setMode(e.target.dataset.m); sfx.click(); } };
  function hint() { const h = play ? (play.m && play.judge ? 'In flight...' : 'Drag anywhere to aim. Longer drag, more power. Let go to launch.') : mode === 'look' ? 'Drag to spin the view. Tap any world to fly to it.' : pay.say + '. Drag anywhere to fling it' + (touch ? '; two fingers turn the view.' : '; right-drag turns the view, scroll zooms.'); $('hint').textContent = h; }
  $('bAgain').onclick = () => { again(); }; $('bClear').onclick = () => { if (play) return; world.objs.forEach(o => { o.alive = false; }); world.objs = []; hero = null; if (cam.f.o) focus(home(), cam.gd); sfx.click(); };
  function fix() { if (play) return; const t = world.t; const w = new World(sys); w.t = t; w.place(); newWorld(w); sfx.win(); } $('bFix').onclick = fix;
  $('bIn').onclick = () => zoom(.62); $('bOut').onclick = () => zoom(1.6);
  function seeAll() { if (detail) { detail = false; if (preAll) { focus(preAll.f.o && !preAll.f.o.alive || preAll.f.b && !preAll.f.b.alive ? home() : preAll.f, preAll.d); cam.gp = preAll.p; } } else { preAll = { f: cam.f, d: cam.gd, p: cam.gp }; if (cine) cine.cancel = true; focus(home(), sfit(Math.max(...sys.bodies.filter(b => !b.parent).map(b => b.a)) * 1.04)); cam.gp = 1.05; detail = true; if (!names) $('bNames').click(); } }
  $('bAll').onclick = () => { seeAll(); sfx.click(); };
  $('bNames').onclick = () => { names = !names; $('bNames').classList.toggle('on', names); }; $('bCam').onclick = () => { impactCam = !impactCam; $('bCam').classList.toggle('on', impactCam); if (cine) cine.cancel = true; };
  $('bRide').onclick = () => { if (cam.ride) { focus(home(), sfit(110)); cam.gp = .85; return; } const o = hero && hero.alive ? hero : world.objs.find(o => !o.pay.hidden); if (!o) return pop(cam.x, cam.z, 'LAUNCH SOMETHING FIRST'); focus({ o }, 9); cam.ride = true; cam.gp = .28; detail = false; };
  const gv = $('grav').querySelector('input'); gv.oninput = () => { if (play) return; world.gmul = gv.value / 100; $('grav').querySelector('span').textContent = (gv.value / 100).toFixed(1) + '\u00d7'; };
  const act = $('act'); const actOn = on => { const lv = world.objs.filter(o => o.pay.boost && o.fuel > 0), fw = world.objs.filter(o => o.pay.pop); if (lv.length) lv.forEach(o => o.boosting = on); else if (on) fw.forEach(burst); if (!on) world.objs.forEach(o => o.boosting = false); };
  act.onpointerdown = e => { e.preventDefault(); act.setPointerCapture(e.pointerId); actOn(true); }; act.onpointerup = act.onpointercancel = () => actOn(false); act.onkeydown = e => { if (e.key === 'Enter') actOn(true); }; act.onkeyup = () => actOn(false);
  function burst(o) { const n = o.pay.pop; for (let i = 0; i < n; i++) { const a = i / n * TAU; world.launch(PAY.spark, o.x + Math.cos(a) * .3, o.z + Math.sin(a) * .3, o.vx + Math.cos(a) * 11, o.vz + Math.sin(a) * 11, {}); } G.burst(o.x, o.z, ['#ff8af0', '#ffe14a', '#6ad8ff', '#8aff9a'], 160, 15, 1, 1.4, o.vx, o.vz); boomS(.12, .6); beep(1200, .4, 'triangle', .03, -700); world.kill(o, 'faded'); }
  function buildGoto() { $('goto').innerHTML = world.bodies.map(b => b.p >= 0 && b.d.r < .5 ? '' : b.p >= 0 ? '' : `<button data-i="${b.i}" class="${b.alive ? '' : 'dead'}"><i style="background:${b.d.col}"></i>${esc(b.d.name)}</button>`).join(''); gotoSel(); }
  function gotoSel() { const i = cam.f && cam.f.b ? cam.f.b.i : -1; $('goto').querySelectorAll('button').forEach(b => b.classList.toggle('sel', +b.dataset.i === i)); }
  $('goto').onclick = e => { const b = e.target.closest('button'); if (!b) return; const q = world.bodies[+b.dataset.i]; if (!q.alive) return pop(cam.x, cam.z, q.d.name + ' IS GONE. TRY FIX PLANETS'); if (cine) cine.cancel = true; sfx.click(); flyTo(q); };
  function tray(ic) { const L = PAYLOADS.filter(p => !p.hidden); $('tray').innerHTML = L.map(p => `<button data-p="${p.id}" class="${p === pay ? 'on' : ''}" title="${esc(p.say)}"><img alt="" src="${ic[p.id]}"><span>${p.name}</span></button>`).join(''); $('tray').onclick = e => { const b = e.target.closest('button'); if (!b || play) return; pay = PAY[b.dataset.p]; seg('tray', 'p', pay.id); setMode('launch'); sfx.click(); }; $('tray').addEventListener('wheel', e => { $('tray').scrollLeft += e.deltaY; }, { passive: true }); }
  addEventListener('keydown', e => { if (/INPUT|TEXTAREA/.test(e.target.tagName) || !world || e.ctrlKey || e.metaKey) return; const k = e.key.toLowerCase(); if (k === ' ' && e.target.tagName !== 'BUTTON') { e.preventDefault(); setSpeed(speed ? 0 : 1); } else if ('1234'.includes(k)) setSpeed([.25, 1, 3, 10][k - 1]); else if (k === 'b') actOn(true); else if (k === 'z') seeAll(); else if (k === 'a') again(); else if (k === 'f') fix(); else if (k === 'n') $('bNames').click(); else if (k === 's') $('bMute').click(); else if (k === 't') $('bStat').click(); else if (k === 'm') $('bMis').click(); else if (k === 'r') $('bRide').click(); else if (k === '+' || k === '=') zoom(.8); else if (k === '-') zoom(1.25); else if (k === 'escape') { if (panel) closePanel(); else if (mapOn) closeMap(); else if (play) endPlay(); } });
  addEventListener('keyup', e => { if (e.key.toLowerCase() === 'b' && world) actOn(false); });

  // ---- panel: live stats, missions ----
  function openPanel(p) { panel = p; $('panel').classList.add('open'); drawPanel(); } function closePanel() { panel = null; $('panel').classList.remove('open'); }
  $('px').onclick = closePanel; $('bStat').onclick = () => { sfx.click(); panel === 'stats' ? closePanel() : openPanel('stats'); }; $('bMis').onclick = () => { sfx.click(); panel === 'mis' ? closePanel() : openPanel('mis'); };
  const kv = (k, v) => `<div class="kv"><span>${k}</span><b>${v}</b></div>`;
  function drawPanel() {
    const pb = $('pb'); if (panel === 'mis') return drawMissions();
    pb.innerHTML = `<h2><i class="live"></i>LIVE STATS</h2><div class="seg" id="tabs">${[['sel', 'WATCHING'], ['orb', "WHAT'S ORBITING"], ['rec', 'RECORDS']].map(t => `<button data-t="${t[0]}" class="${tab === t[0] ? 'on' : ''}">${t[1]}</button>`).join('')}</div><div id="tb"></div>`; $('tabs').onclick = e => { if (e.target.dataset.t) { tab = e.target.dataset.t; drawPanel(); } }; $('tb').onclick = e => { const b = e.target.closest('[data-b],[data-o]'); if (!b) return; if (b.dataset.b) { const q = world.bodies[+b.dataset.b]; if (q.alive) flyTo(q); } else { const o = world.objs.find(o => o.id === +b.dataset.o); if (o) { focus({ o }, 14); tab = 'sel'; drawPanel(); } } }; stats();
  }
  function stats() {
    const tb_ = $('tb'); if (!tb_ || panel !== 'stats') return; const f = cam.f, solar = sys.id === 'solar';
    if (tab === 'sel') {
      const o = f.o, b = f.b, p = fpos(f), rc = Math.hypot(p.x - world.cx, p.z - world.cz); let h = '';
      const V = Math.hypot(p.vx, p.vz);
      if (o) { const q = world.orbit(o), c = world.ref(o.dom), near_ = o.dom >= 0 && o.dom !== world.single; const rk = near_ && c.d.real && c.d.real.km ? c.d.real.km / 2 / c.d.r : 0, D = u => !isFinite(u) ? 'no limit' : rk ? fmt(u * rk) + ' km' : au(u).toFixed(2) + ' AU'; const g = Math.hypot(o.ax, o.az);
        h = `<p>${o.alive ? (o.out ? 'Escaping. It will never come back.' : 'Orbiting <b style="color:#fff">' + esc(domName(o.dom)) + '</b>') : 'Gone.'}</p><div class="big3"><div><span>SPEED</span><b>${kms(V, rc).toFixed(1)}</b> <em>km/s</em></div><div><span>TOP SPEED</span><b>${kms(o.maxV, Math.max(o.minC, 5)).toFixed(0)}</b> <em>km/s</em></div><div><span>${near_ ? 'HEIGHT ABOVE ' + esc(c.d.name.toUpperCase()) : 'FROM THE CENTRE'}</span><b>${near_ ? D(Math.max(0, q.r - c.d.r)) : au(rc).toFixed(2)}</b> ${near_ ? '' : '<em>AU</em>'}</div><div><span>LAPS HERE</span><b>${(Math.abs(o.sweep) / TAU).toFixed(2)}</b></div></div><div class="cap">SPEED, LAST FEW SECONDS</div><canvas class="sp" id="sp"></canvas>` +
          kv('Path shape', !q.bound ? 'flyby, not coming back' : q.e < .1 ? 'nearly a circle' : q.e < .5 ? 'oval' : q.e < .85 ? 'long oval' : 'needle') + kv('Closest it will get', q.peri < c.d.r ? 'it will CRASH' : D(q.peri - (near_ ? c.d.r : 0))) + kv('Farthest it will get', D(q.apo - (near_ && isFinite(q.apo) ? c.d.r : 0))) + kv('One lap takes', when(q.T)) + kv('Pull of gravity right now', g > 80 ? 'enormous' : g > 15 ? 'strong' : g > 4 ? 'medium' : g > 1 ? 'gentle' : 'barely any') + kv('Time in flight', when(o.age)) + kv('Distance flown', solar ? fmt(o.path / 58 * 150) + ' million km' : fmt(o.path)) + kv('Closest to the centre', au(o.minC).toFixed(2) + ' AU') + kv('Worlds swung past', o.visited.length ? o.visited.map(i => world.bodies[i].d.name).join(', ') : 'none yet') + kv('Speed stolen from planets', '+' + kms(o.gained, rc).toFixed(1) + ' km/s') + (o.pay.boost ? kv('Fuel left', Math.round(o.fuel / o.pay.boost * 100) + '%') : '') + (o.pay.bounce ? kv('Bounces', o.bounces + ' of ' + o.pay.bounce) : '');
        $('pb').querySelector('h2').innerHTML = '<i class="live"></i>' + esc(o.pay.name.toUpperCase());
      } else { const d = b.d, max = 40 + d.r * 25, hp = clamp(b.hp / max, 0, 1), star = d.kind === 'star' || d.kind === 'hole', par = b.p >= 0 && !b.free ? world.bodies[b.p] : null, my = world.objs.filter(o => o.dom === b.i && !o.pay.hidden), all = world.objs.filter(o => !o.pay.hidden);
        const rel = par ? Math.hypot(b.vx - par.vx, b.vz - par.vz) : V; const laps = b.w && !world.chaos ? Math.abs(b.w * world.t) / TAU : 0; let nn = null, nd = 1e9; all.forEach(o => { const q = Math.hypot(o.x - b.x, o.z - b.z); if (q < nd) { nd = q; nn = o; } });
        h = `<p>${!b.alive ? 'Destroyed. FIX PLANETS brings it back.' : par ? 'Orbiting ' + par.d.name : b.i === world.single ? 'Everything here orbits this.' : 'Orbiting ' + sys.centerName}</p>` + (!star ? `<div class="kv" style="border:0"><span>CONDITION</span><b>${!b.alive ? 'DESTROYED' : hp > .99 ? 'perfect' : hp > .62 ? 'cratered' : hp > .3 ? 'cracking open' : 'about to blow'} ${b.alive ? Math.round(hp * 100) + '%' : ''}</b></div><div class="hp"><i style="width:${b.alive ? hp * 100 : 0}%;background:${hp > .62 ? '#6bffa8' : hp > .3 ? '#ffc04a' : '#ff5a3a'}"></i></div>` : '') +
          `<div class="big3"><div><span>ORBIT SPEED</span><b>${d.a ? kms(rel, par ? par.d.a : rc).toFixed(1) : '0.0'}</b> <em>km/s</em></div><div><span>${par ? 'FROM ' + esc(par.d.name.toUpperCase()) : 'FROM THE CENTRE'}</span><b>${par && par.d.real.km ? fmt(d.a / par.d.r * par.d.real.km / 2) : au(rc).toFixed(2)}</b> <em>${par && par.d.real.km ? 'km' : 'AU'}</em></div><div><span>LAPS SINCE START</span><b>${laps.toFixed(2)}</b></div><div><span>YOUR THINGS HERE</span><b>${my.length}</b></div></div><div class="cap">${d.e || world.chaos ? 'SPEED, LAST FEW SECONDS' : 'YOUR THINGS ORBITING IT'}</div><canvas class="sp" id="sp"></canvas>` +
          (d.real && d.real.km ? kv('Width', fmt(d.real.km) + ' km') : '') + (d.real && d.real.days ? kv('One lap takes', d.real.days > 730 ? (d.real.days / 365.25).toFixed(1) + ' years' : d.real.days + ' days') : d.a ? kv('One lap takes', when(TAU / Math.abs(b.w))) : '') + kv('Moons still here', world.bodies.filter(q => q.p === b.i && q.alive && !q.free).length) + (d.gm ? kv('Speed needed to escape it', kms(Math.sqrt(2 * d.gm / d.r), par ? par.d.a : Math.max(rc, 30)).toFixed(1) + ' km/s') : '') + kv('Nearest thing you threw', nn ? esc(nn.pay.name) : 'none flying') + (my.length ? kv('In orbit here', my.slice(0, 8).map(o => esc(o.pay.name)).join(', ')) : '') + (star || !b.alive ? '' : kv('Comets needed to destroy it', '~' + Math.max(1, Math.ceil(b.hp / 6))));
        $('pb').querySelector('h2').innerHTML = '<i class="live"></i>' + esc(d.name.toUpperCase()); }
      tb_.innerHTML = h; spark();
    } else if (tab === 'orb') {
      const my = world.objs.filter(o => !o.pay.hidden), row = (b, m) => b.alive ? `<button class="ob ${m ? 'm' : ''}" data-b="${b.i}"><i style="background:${b.d.col}"></i><span>${esc(b.d.name)}<small>${b.free ? 'flung loose!' : b.p >= 0 ? 'orbits ' + world.bodies[b.p].d.name : b.i === world.single ? 'the centre' : au(Math.hypot(b.x - world.cx, b.z - world.cz)).toFixed(1) + ' AU out'}</small></span><b>${b.d.a ? kms(b.p >= 0 && !b.free ? Math.hypot(b.vx - world.bodies[b.p].vx, b.vz - world.bodies[b.p].vz) : Math.hypot(b.vx, b.vz), b.p >= 0 ? world.bodies[b.p].d.a : Math.hypot(b.x, b.z)).toFixed(1) + ' km/s' : ''}</b></button>` : '', it = o => `<button class="ob m" data-o="${o.id}"><i style="background:${o.pay.col}"></i><span>${esc(o.pay.name)}<small>${o.out ? 'leaving for good' : 'yours, lap ' + (o.laps + 1) + ' of ' + esc(domName(o.dom))}</small></span><b>${kms(Math.hypot(o.vx, o.vz), Math.hypot(o.x, o.z)).toFixed(1)} km/s</b></button>`;
      let h = `<div class="big3"><div><span>THINGS YOU HAVE FLYING</span><b>${my.length}</b></div><div><span>DONE A FULL LAP</span><b>${my.filter(o => o.totalLaps).length}</b></div><div><span>WORLDS LEFT</span><b>${world.bodies.filter(b => b.alive).length}/${world.bodies.length}</b></div><div><span>CHUNKS OF DEBRIS</span><b>${world.objs.length - my.length}</b></div></div>`; const out = my.filter(o => o.dom < 0 || o.dom === world.single);
      if (out.length) h += `<h3>YOURS, ROUND ${esc(sys.centerName.toUpperCase())}</h3>` + out.slice(0, 30).map(it).join(''); h += '<h3>EVERYTHING ELSE</h3>'; for (const b of world.bodies) if (b.p < 0 || b.free) { h += row(b, false); for (const q of world.bodies) if (q.p === b.i && !q.free) h += row(q, true) + my.filter(o => o.dom === q.i).map(it).join(''); if (b.i !== world.single) h += my.filter(o => o.dom === b.i).map(it).join(''); }
      if (tb_.matches(':active')) return; tb_.innerHTML = h;
    } else if (!tb_.firstChild || tb_.dataset.k !== 'rec' + save.thrown) {
      tb_.dataset.k = 'rec' + save.thrown; tb_.innerHTML = `<div class="big3"><div><span>THINGS THROWN</span><b>${fmt(save.thrown)}</b></div><div><span>TOP SPEED</span><b>${fmt(save.top)}</b> <em>km/s</em></div><div><span>PLANET HITS</span><b>${fmt(save.hits)}</b></div><div><span>WORLDS DESTROYED</span><b>${fmt(save.busted)}</b></div><div><span>TOTAL LAPS</span><b>${fmt(save.laps)}</b></div><div><span>DELIVERY RUSH BEST</span><b>${fmt(save.rush)}</b></div></div><h3>TRICKS ${Object.keys(TRICKS).filter(k => save.tricks[k]).length}/${Object.keys(TRICKS).length}</h3>` + Object.keys(TRICKS).map(k => `<div class="tr ${save.tricks[k] ? '' : 'no'}"><span>${TRICKS[k][0]}<small>${TRICKS[k][2]}</small></span><b>${save.tricks[k] ? '\u00d7' + save.tricks[k] : ''}</b></div>`).join('');
    }
  }
  function spark() { const c = $('sp'); if (!c || !hist.length) return; const w = c.width = c.clientWidth * 2, h = c.height = 128, x = c.getContext('2d'), mx = Math.max(...hist, 1) * 1.12; x.beginPath(); hist.forEach((v, i) => x.lineTo(i / 119 * w, h - v / mx * h)); x.strokeStyle = '#ffe600'; x.lineWidth = 3; x.stroke(); x.lineTo((hist.length - 1) / 119 * w, h); x.lineTo(0, h); x.fillStyle = 'rgba(255,230,0,.13)'; x.fill(); x.fillStyle = '#9aa4cc'; x.font = '20px Courier New'; x.fillText('max ' + (mx / 1.12).toFixed(0), 8, 24); }

  // ---- missions & delivery rush ----
  const st = n => '\u2605'.repeat(n) + '\u2606'.repeat(3 - n), total = () => MISSIONS.reduce((a, m) => a + (stars[m.id] || 0), 0);
  function drawMissions() {
    $('pb').innerHTML = `<h2>MISSIONS</h2><p>Optional challenges for when you want one. ${total()} of ${MISSIONS.length * 3} stars. Fewer tries earn more stars.</p>${play ? '<button id="mq">BACK TO FREE PLAY</button>' : ''}<h3>AGAINST THE CLOCK</h3><button class="mi" data-r="1"><b>DELIVERY RUSH <em>${save.rush ? 'BEST ' + save.rush : ''}</em></b>90 seconds. Planets order things, you throw them.</button>` + SYSTEMS.map(s => `<h3>${s.name}</h3>` + MISSIONS.filter(m => m.sys === s.id).map(m => `<button class="mi" data-m="${m.id}"><b>${m.name} <em>${st(stars[m.id] || 0)}</em></b>${esc(m.brief)}</button>`).join('')).join('');
    $('pb').onclick = e => { if (panel !== 'mis') return; const b = e.target.closest('button'); if (!b) return; if (b.id === 'mq') { closePanel(); endPlay(); } else if (b.dataset.m) { closePanel(); startMission(MISSIONS.find(m => m.id === b.dataset.m)); } else if (b.dataset.r) { closePanel(); startRush(); } };
  }
  function lockUI(on) { ['bAgain', 'bClear', 'bFix'].forEach(i => $(i).hidden = on); $('tray').hidden = on; $('grav').style.display = on ? 'none' : ''; }
  async function startMission(m) { ghostPath = null; if (sys.id !== m.sys) { play = null; await enter(m.sys, true); } play = { m, tries: 0 }; setSpeed(1); setMode('launch'); lockUI(true); resetMission(); sfx.click(); }
  function resetMission() {
    const m = play.m; play.judge = null; play.over = null; play.wait = 0; newWorld(missionWorld(m, sys)); detail = false; const b = padOf(); missionBar();
    if (m.pad) focus(home(), null, true), focus({ b: world.body(m.target) }, sfit(world.body(m.target).soi * .62)); else { let R = b.d.a; const pts = m.gates ? m.gates.map(g => Math.hypot(g[0], g[1])) : []; if (m.target) R = Math.max(R, world.body(m.target).d.a); if (m.via) R = Math.max(R, world.body(m.via).d.a); if (m.past) R = Math.max(R, m.past * 1.15); if (m.target === 'moon') { focus({ b }, sfit(9)); cam.gp = 1.1; missionBar(); hint(); return; } if (m.type === 'escape') R = Math.max(R, 150); focus(home(), sfit(Math.max(R, ...pts) * 1.14)); let q = m.target && world.body(m.target); if (!q || !q.d.a) q = b; cam.gy = near(cam.yaw, Math.atan2(q.x - world.cx, q.z - world.cz) + 2.6); }
    cam.gp = 1.15; missionBar(); hint();
  }
  function missionBar(res) {
    const el = $('bar'), m = play.m; el.hidden = false; el.className = res ? (res.win ? 'win' : 'lose') : '';
    if (res && res.win) { const i = MISSIONS.indexOf(m), n = MISSIONS[i + 1]; el.innerHTML = `<div class="big">${st(res.st)}</div><p>${esc(res.text)} ${play.tries === 1 ? 'First try!' : play.tries + ' tries.'}</p><div class="row">${n ? '<button data-a="next">NEXT MISSION</button>' : ''}<button data-a="retry">PLAY AGAIN</button><button data-a="quit">FREE PLAY</button></div>`; }
    else el.innerHTML = `<b>${m.name}</b> <em style="color:#9aa4cc;font-style:normal;font-size:.74rem">try ${play.tries + (play.judge ? 0 : 1)}</em><p>${esc(res ? res.text : m.brief)}</p>${play.tries >= 1 && !play.judge && !res ? `<small>${esc(m.tip)}</small>` : ''}<div class="row"><button data-a="retry">REWIND</button><button data-a="quit">FREE PLAY</button></div>`;
  }
  $('bar').onclick = e => { const a = e.target.dataset.a; if (!a || !play) return; sfx.click(); if (a === 'quit') endPlay(); else if (a === 'retry') { if (play.over && play.over.win) play.tries = 0; play.rush ? startRush() : resetMission(); } else startMission(MISSIONS[MISSIONS.indexOf(play.m) + 1]); };
  function launchMission(s) { play.tries++; const o = send(PAY[play.m.pay], s); play.judge = new Judge(play.m, world, o); play.o = o; play.path = []; missionBar(); hint(); }
  function missionTick() { const j = play.judge; j.tick(); if (j.res && !play.over) { play.over = j.res; ghostPath = { pts: (things.get(play.o.id) || { pts: play.path }).pts.slice() }; if (j.res.win) { const n = play.tries <= 2 ? 3 : play.tries <= 5 ? 2 : 1; j.res.st = n; stars[play.m.id] = Math.max(stars[play.m.id] || 0, n); put(MKEY, stars); sfx.win(); G.burst(play.o.x, play.o.z, ['#ffe600', '#6bffd1', '#ff5ad0'], 160, 18, 1.2, 1.8); ghostPath = null; } else { sfx.lose(); play.wait = 2.2; } missionBar(j.res); } }
  function endPlay() { play = null; ghostPath = null; $('bar').hidden = true; lockUI(false); newWorld(new World(sys)); world.gmul = gv.value / 100; focus(home(), sfit(110)); cam.gp = .85; hint(); }
  async function startRush() { ghostPath = null; if (sys.id !== 'solar') { play = null; await enter('solar', true); } play = { rush: true, time: 90, score: 0, combo: 0, n: 0 }; setSpeed(1); setMode('launch'); lockUI(true); newWorld(new World(sys)); order(); focus(home(), sfit(205)); cam.gp = 1.15; hint(); }
  function order() { const near_ = ['mars', 'venus', 'mars', 'jupiter', 'venus', 'mercury', 'saturn']; let t; do t = play.n < 2 ? near_[play.n] : near_[Math.random() * near_.length | 0]; while (t === play.target); play.target = t; play.item = ['pizza', 'cow', 'duck', 'ball', 'probe', 'disco', 'car'][Math.random() * 7 | 0]; world.catchId = t; world.catchR = Math.max(3, world.body(t).d.a * .035); rushBar(); }
  function rushBar() { const el = $('bar'); el.hidden = false; el.className = ''; if (play.over) { el.className = 'win'; el.innerHTML = `<div class="big">${play.score} POINTS</div><p>${play.n} deliveries. ${play.best ? 'New best!' : 'Best: ' + save.rush}</p><div class="row"><button data-a="retry">AGAIN</button><button data-a="quit">FREE PLAY</button></div>`; return; } el.innerHTML = `<b>DELIVERY RUSH</b><p><span class="big" id="rt"></span> &nbsp; ${play.score} points${play.combo > 1 ? ' &nbsp; combo \u00d7' + play.combo : ''}</p><p>${world.body(play.target).d.name} wants a <b>${PAY[play.item].name.toUpperCase()}</b></p><div class="row"><button data-a="quit">QUIT</button></div>`; }
  function rushHit(o, b) { if (play.over || o.done) return; if (b.d.id === play.target && o.pay.id === play.item) { o.done = true; play.combo++; play.n++; const p = Math.round((60 + Math.abs(b.d.a - 58)) * (1 + (play.combo - 1) * .25)); play.score += p; play.time += 5; pop(b.x, b.z, '+' + p + ' DELIVERED', '#6bffa8', true); sfx.ding(play.combo * 2); order(); } else if (!o.pay.hidden) { play.combo = 0; rushBar(); } }
  function rushTick(dt) { if (play.over) return; play.time -= dt * (aim ? .35 : 1); const e = $('rt'); if (e) e.textContent = Math.max(0, Math.ceil(play.time)) + 's'; if (play.time <= 0) { play.over = true; play.best = play.score > save.rush; if (play.best) { save.rush = play.score; dirty(); } aim = null; sfx.win(); rushBar(); } }

  // ---- galaxy map ----
  let gal = null; $('bMap').onclick = () => mapOn ? closeMap() : openMap();
  function openMap() { sfx.whoosh(); closePanel(); if (play) endPlay(); if (!gal) { gal = { s: new T.Scene(), g: G.galaxy() }; gal.s.add(gal.g); } aim = null; cine = null; mapOn = { yaw: .4, pitch: .75, d: 40, gd: 250 / Math.min(1, W / H * 1.15) }; document.body.classList.add('map'); const m = $('map'); m.hidden = false; m.innerHTML = '<h2>THE MILKY WAY</h2>' + SYSTEMS.map(s => `<button data-s="${s.id}">${s.name}<small>${s.id === sys.id ? 'You are here' : esc(s.blurb)}</small></button>`).join('') + '<button class="x" data-s="">CLOSE MAP</button>'; m.onclick = async e => { const b = e.target.closest('button'); if (!b) return; const id = b.dataset.s; if (id && id !== sys.id) { sfx.whoosh(); closeMap(); await enter(id); hint(); } else closeMap(); }; }
  function closeMap() { mapOn = null; $('map').hidden = true; document.body.classList.remove('map'); }
  function drawMap(dt) { const m = mapOn, c = G.cam; m.d = lerp(m.d, m.gd, 1 - Math.exp(-dt * 2.5)); m.yaw += dt * .03; c.clearViewOffset(); c.near = 1; c.position.set(Math.sin(m.yaw) * Math.cos(m.pitch) * m.d, Math.sin(m.pitch) * m.d, Math.cos(m.yaw) * Math.cos(m.pitch) * m.d); c.lookAt(0, 0, 0); c.updateProjectionMatrix(); c.updateMatrixWorld(); G.r.render(gal.s, c); $('map').querySelectorAll('button[data-s]').forEach(b => { const s = SYSTEMS.find(q => q.id === b.dataset.s); if (!s) return; const p = scr(s.gal[0] * 100, s.gal[1] * 100 * (s.id === 'twin' ? -1 : 1)); const hw = b.offsetWidth / 2 + 4; b.style.left = clamp(p.x, hw, W - hw) + 'px'; b.style.top = p.y + 'px'; }); }

  // ---- main loop ----
  let ovS = 1; function resize() { W = innerWidth; H = innerHeight; G.r.setSize(W, H, false); G.cam.aspect = W / H; G.cam.updateProjectionMatrix(); FPX = H / 2 / Math.tan(21 * Math.PI / 180); G.uH.value = H * G.r.getPixelRatio(); ovS = Math.min(devicePixelRatio || 1, 2); ov.width = W * ovS; ov.height = H * ovS; }
  let t0 = 0, busy = false;
  function frame(now) {
    if (!Q.has('step')) requestAnimationFrame(frame); let dt = Math.min(.05, (now - t0) / 1000 || .016); t0 = now; if (busy || !world || !sys || views.length !== world.bodies.length || !$('load').classList.contains('off')) return;
    if (mapOn) { drawMap(dt); overlay(dt); return; }
    impactWatch(dt); const wait = play && play.m && !play.judge; const k = wait || aim && !(play && play.rush) ? 0 : aim ? .12 : Math.max(slow, .05); let simdt = dt * speed * k; acc += simdt; let n = 0; const lim = performance.now() + 22; while (acc >= DT) { acc -= DT; world.step(); if (play && play.judge && !play.over) missionTick(); if (++n > 90 || performance.now() > lim) { acc = 0; break; } } simdt = n * DT;
    for (const o of world.objs) if (!o.pay.hidden) { const v = kms(o.maxV, Math.max(5, Math.hypot(o.x, o.z))); if (v > 150 && !play) trick('fast', o); if (!play && kms(Math.hypot(o.vx, o.vz), Math.max(5, Math.hypot(o.x, o.z))) > save.top) { save.top = kms(Math.hypot(o.vx, o.vz), Math.max(5, Math.hypot(o.x, o.z))); dirty(); } }
    if (n && world.objs.filter(o => o.totalLaps && !o.pay.hidden).length >= 10 && hero) trick('crowd', hero);
    if (play && play.over && !play.over.win && play.m) { play.wait -= dt; if (play.wait <= 0) resetMission(); } if (play && play.rush) rushTick(dt);
    camStep(dt); drawBodies(dt, simdt); drawThings(dt, simdt); G.shift(dt * (speed === 0 || aim ? 0 : Math.min(1.5, speed) * Math.max(.35, slow))); G.r.render(G.scene, G.cam); overlay(dt);
    const lv = world.objs.some(o => o.pay.boost && o.fuel > 0), fw = world.objs.some(o => o.pay.pop); act.hidden = !(lv || fw) || !!play; act.textContent = lv ? 'BOOST' : 'POP'; $('bFix').classList.toggle('hot', damage && !play); $('bAgain').disabled = !last; $('bAll').classList.toggle('on', detail); $('bRide').classList.toggle('on', cam.ride);
    statT += dt; if (statT > .2) { statT = 0; const f = cam.f, p = fpos(f); hist.push(f.o || f.b.d.e || world.chaos ? kms(Math.hypot(p.vx, p.vz), Math.hypot(p.x, p.z)) : guests(f.b.i)); if (hist.length > 120) hist.shift(); stats(); if (saveT) { saveT = 0; put(KEY, save); } }
  }
  window.SOL = { get world() { return world; }, get cam() { return cam; }, get play() { return play; }, get cine() { return cine; }, get aim() { return aim; }, get pv() { return pv0; }, save, scr, frame, flyTo, startMission, startRush, enter, send, PAY, setSpeed, get hero() { return hero; }, setPay: id => { pay = PAY[id]; } }; // handy for testing

  async function boot() {
    try { G.init(gl, LOW); } catch (e) { $('lt').textContent = 'This game needs WebGL 3D graphics, which this browser has switched off.'; return; }
    resize(); addEventListener('resize', resize); await new Promise(r => { const i = new Image(); i.onload = () => { G.setLevi(i); r(); }; i.onerror = r; i.src = window.LEVI_IMG; });
    await new Promise(r => setTimeout(r, 30)); tray(G.icons(PAYLOADS.filter(p => !p.hidden))); const s = SYSTEMS.find(s => s.id === Q.get('sys')); await enter(s ? s.id : 'solar'); hint(); requestAnimationFrame(frame);
  }
  boot();
})();
