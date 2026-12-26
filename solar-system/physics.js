/* Solar System: Gravity Slinger — the physics. No DOM, no graphics.
   Planets ride fixed orbits; everything you launch feels the gravity of every body.
   Launch something heavy (or destroy a planet) and `chaos` switches on: from then on
   the planets are pulled about too. */
(function (root) {
  'use strict';
  const DT = 1 / 120, TAU = Math.PI * 2;
  const wrap = a => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };

  // Closest approach to the origin along a segment (relative motion over one step).
  function segDist(x0, z0, x1, z1) {
    const dx = x1 - x0, dz = z1 - z0, l = dx * dx + dz * dz;
    const t = l ? Math.max(0, Math.min(1, -(x0 * dx + z0 * dz) / l)) : 0;
    return Math.hypot(x0 + dx * t, z0 + dz * t);
  }

  class World {
    constructor(sys) {
      this.sys = sys; this.t = 0; this.chaos = false; this.objs = []; this.nextId = 1; this.gates = []; this.gmul = 1; this.catchId = null; this.catchR = 0; // gmul: the sun-gravity slider
      this.on = () => {};
      const idx = {};
      this.bodies = sys.bodies.map((d, i) => { idx[d.id] = i; return { d, i, alive: true, free: false, x: 0, z: 0, vx: 0, vz: 0, hp: 40 + d.r * 25, ph: d.ph || 0 }; });
      this.idx = idx;
      this.gmC = sys.bodies.filter(b => !b.parent && !b.sat && (b.kind === 'star' || b.kind === 'hole')).reduce((s, b) => s + b.gm, 0);
      this.single = sys.bodies[0].a === 0 ? 0 : -1; // index of the central body, or -1 for a double star
      for (const b of this.bodies) {
        const d = b.d;
        b.p = d.parent ? idx[d.parent] : -1;
        const g = d.parent ? this.bodies[b.p].d.gm : this.gmC;
        b.w = (d.omega || (d.a ? Math.sqrt(g / (d.a * d.a * d.a)) : 0)) * (d.back ? -1 : 1);
        b.soi = d.kind === 'comet' || !d.gm ? 0 : b.i === this.single ? 1e9 : d.omega ? 9.5 : d.a * Math.pow(d.gm / g, 0.4);
      }
      this.place();
    }
    body(id) { return this.bodies[this.idx[id]]; }
    get cx() { return this.single >= 0 && this.bodies[0].alive ? this.bodies[0].x : 0; }
    get cz() { return this.single >= 0 && this.bodies[0].alive ? this.bodies[0].z : 0; }

    // Where a body sits on its fixed orbit at time t, relative to whatever it orbits.
    rail(b, t, o) {
      const d = b.d;
      if (!d.a) { o.x = o.z = o.vx = o.vz = 0; return o; }
      const m = b.ph + b.w * t;
      if (d.e) {
        const e = d.e, M = wrap(m % TAU); let E = M + e * Math.sin(M);
        for (let k = 0; k < 7; k++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
        const s = Math.sqrt(1 - e * e), px = d.a * (Math.cos(E) - e), py = d.a * s * Math.sin(E);
        const Ed = b.w / (1 - e * Math.cos(E)), qx = -d.a * Math.sin(E) * Ed, qy = d.a * s * Math.cos(E) * Ed;
        const c = Math.cos(d.w), n = Math.sin(d.w);
        o.x = px * c - py * n; o.z = -(px * n + py * c); o.vx = qx * c - qy * n; o.vz = -(qx * n + qy * c);
        return o;
      }
      const c = Math.cos(m), s = Math.sin(m);
      o.x = d.a * c; o.z = -d.a * s; o.vx = -d.a * b.w * s; o.vz = -d.a * b.w * c;
      return o;
    }
    // World position at any time while orbits are still fixed.
    at(b, t, o) {
      this.rail(b, t, o);
      if (b.p >= 0) { const q = this.rail(this.bodies[b.p], t, {}); o.x += q.x; o.z += q.z; o.vx += q.vx; o.vz += q.vz; }
      return o;
    }
    place() {
      for (const b of this.bodies) {
        if (!b.alive || b.free) continue;
        if (this.chaos && b.p < 0) continue;
        this.rail(b, this.t, b);
        if (b.p >= 0) { const q = this.bodies[b.p]; b.x += q.x; b.z += q.z; b.vx += q.vx; b.vz += q.vz; }
      }
    }
    pull(x, z, self, out) {
      let ax = 0, az = 0;
      for (const b of this.bodies) {
        if (!b.alive || !b.d.gm) continue;
        const dx = b.x - x, dz = b.z - z, r2 = dx * dx + dz * dz + 0.02, k = b.d.gm * (b.p < 0 && !b.d.sat && (b.d.kind === 'star' || b.d.kind === 'hole') ? this.gmul : 1) / (r2 * Math.sqrt(r2));
        ax += dx * k; az += dz * k;
      }
      for (const h of this.objs) {
        if (!h.gm || h === self || !h.alive) continue;
        const dx = h.x - x, dz = h.z - z, r2 = dx * dx + dz * dz + 0.3, k = h.gm / (r2 * Math.sqrt(r2));
        ax += dx * k; az += dz * k;
      }
      out.ax = ax; out.az = az;
    }
    startChaos() { if (!this.chaos) { this.chaos = true; this.on('chaos', {}); } }

    launch(pay, x, z, vx, vz, extra) {
      const o = Object.assign({ id: this.nextId++, pay, x, z, vx, vz, r: pay.r, gm: pay.gm || 0, alive: true, age: 0, ax: 0, az: 0, dom: -2, sweep: 0, laps: 0, totalLaps: 0, lastA: 0,
        maxV: 0, minC: 1e9, maxC: 0, path: 0, visited: [], bounces: 0, fuel: pay.boost || 0, gates: 0, near: 1e9, vIn: 0, gained: 0 }, extra || {});
      this.pull(x, z, o, o); this.objs.push(o); this.dominant(o);
      if (pay.heavy) this.startChaos();
      return o;
    }

    // Which body is this thing really orbiting? The smallest sphere of influence it is inside.
    domAt(x, z) {
      let best = this.single, bs = 1e8;
      for (const b of this.bodies) {
        if (!b.alive || !b.soi || b.soi >= bs) continue;
        const dx = b.x - x, dz = b.z - z;
        if (dx * dx + dz * dz < b.soi * b.soi) { best = b.i; bs = b.soi; }
      }
      if (best === this.single && best >= 0 && !this.bodies[best].alive) best = -1;
      return best;
    }
    dominant(o) {
      const best = this.domAt(o.x, o.z);
      if (best !== o.dom) {
        const old = o.dom, v = Math.hypot(o.vx, o.vz);
        if (old >= 0 && old !== this.single && this.bodies[old].d.kind !== 'moon' && this.bodies[best]?.d.kind !== 'moon') {
          const b = this.bodies[old];
          this.on('flyby', { o, b, gain: v - o.vIn, ratio: o.vIn > 1 ? v / o.vIn : 1, minD: o.near, fresh: o.age < 6 && o.from === old });
          if (!(o.from === old && o.visited.length === 0) && !o.visited.includes(old)) o.visited.push(old);
          o.gained += Math.max(0, v - o.vIn);
        }
        const cameFromMoon = old >= 0 && this.bodies[old].d.kind === 'moon' && this.bodies[old].p === best, toMoon = best >= 0 && this.bodies[best].d.kind === 'moon' && this.bodies[best].p === old;
        if (toMoon) { o.hold = { sweep: o.sweep, laps: o.laps, vIn: o.vIn, near: o.near }; }
        o.dom = best; o.sweep = 0; o.laps = 0; o.near = 1e9; o.vIn = v;
        if (cameFromMoon && o.hold) { Object.assign(o, o.hold); o.hold = null; }
        const c = this.ref(best); o.lastA = Math.atan2(-(o.z - c.z), o.x - c.x);
      }
      return best;
    }
    ref(i) { return i >= 0 ? this.bodies[i] : { x: 0, z: 0, vx: 0, vz: 0, d: { gm: this.single >= 0 ? 0.001 : this.gmC, r: 0, name: this.sys.centerName } }; }

    kill(o, why, data) { if (!o.alive) return; o.alive = false; this.on(why, Object.assign({ o }, data || {})); }
    killBody(b, why, by) {
      if (!b.alive) return;
      this.startChaos(); b.alive = false;
      for (const m of this.bodies) if (m.p === b.i && m.alive) { m.free = true; m.soi = 0; }
      this.on('bodygone', { b, why, by });
    }

    chaosBodies() {
      const B = this.bodies, heavy = this.objs.filter(o => o.gm && o.alive);
      for (const b of B) {
        if (!b.alive || (b.p >= 0 && !b.free)) continue;
        let ax = 0, az = 0; const star = b.d.kind === 'star' || b.d.kind === 'hole';
        for (const q of B) {
          if (q === b || !q.alive || !q.d.gm || (q.p >= 0)) continue;
          const qs = (q.d.kind === 'star' || q.d.kind === 'hole') && !q.d.sat, f = qs ? 1 : star && !b.d.sat ? 0 : 0.05;
          if (!f) continue;
          const dx = q.x - b.x, dz = q.z - b.z, r2 = dx * dx + dz * dz + 1, k = f * q.d.gm / (r2 * Math.sqrt(r2)); ax += dx * k; az += dz * k;
        }
        for (const h of heavy) { const dx = h.x - b.x, dz = h.z - b.z, r2 = dx * dx + dz * dz + 1, k = h.gm / (r2 * Math.sqrt(r2)); ax += dx * k; az += dz * k; }
        b.vx += ax * DT; b.vz += az * DT;
      }
      for (const b of B) if (b.alive && (b.p < 0 || b.free)) { b.x += b.vx * DT; b.z += b.vz * DT; }
      this.place();
      // things running into things
      const free = B.filter(b => b.alive && (b.p < 0 || b.free));
      for (const b of free) {
        if (!b.alive) continue;
        for (const h of heavy) if (h.alive && b.alive && Math.hypot(h.x - b.x, h.z - b.z) < h.r + b.d.r * 0.8) this.on('crash', { o: h, b });
        for (const q of free) {
          if (q.i <= b.i || !q.alive || !b.alive || q.d.kind === 'comet' || b.d.kind === 'comet') continue;
          if (Math.hypot(q.x - b.x, q.z - b.z) < (q.d.r + b.d.r) * 0.85) {
            const big = q.d.gm > b.d.gm ? q : b, small = big === q ? b : q;
            const eats = big.d.kind === 'star' || big.d.kind === 'hole';
            this.killBody(small, eats ? 'eaten' : 'smash', big);
            if (!eats) this.killBody(big, 'smash', small);
          }
        }
      }
    }

    step() {
      const B = this.bodies;
      for (const b of B) { b.ox = b.x; b.oz = b.z; }
      this.t += DT;
      for (const o of this.objs) {
        if (!o.alive) continue;
        o.vx += o.ax * DT / 2; o.vz += o.az * DT / 2;
        if (o.boosting && o.fuel > 0) { const v = Math.hypot(o.vx, o.vz) || 1; o.vx += o.vx / v * 14 * DT; o.vz += o.vz / v * 14 * DT; o.fuel -= DT; }
        o.px = o.x; o.pz = o.z; o.x += o.vx * DT; o.z += o.vz * DT; o.age += DT;
      }
      if (this.chaos) this.chaosBodies(); else this.place();
      for (const b of B) if (!b.alive && (b.gone = (b.gone || 0) + DT) < 12) { b.x += b.vx * DT; b.z += b.vz * DT; } // the wreck drifts on
      for (const o of this.objs) {
        if (!o.alive) continue;
        this.pull(o.x, o.z, o, o); o.vx += o.ax * DT / 2; o.vz += o.az * DT / 2;
        this.collide(o); if (!o.alive) continue;
        this.track(o);
        if (o.pay.life && o.age > o.pay.life) this.kill(o, 'faded');
      }
      if (this.objs.some(o => o.gm)) this.heavyVsSmall();
      this.objs = this.objs.filter(o => o.alive);
    }
    heavyVsSmall() {
      for (const h of this.objs) {
        if (!h.gm || !h.alive) continue;
        for (const o of this.objs) {
          if (o === h || !o.alive || !h.alive) continue;
          if (Math.hypot(o.x - h.x, o.z - h.z) < h.r + o.r * 0.5) { if (!o.gm || o.gm <= h.gm) this.kill(o, 'gulp', { h }); }
        }
      }
    }
    collide(o) {
      for (const b of this.bodies) {
        if (!b.alive || (b.d.kind === 'comet')) continue;
        const R = b.d.r + (b.d.kind === 'moon' ? 0.25 : 0.1) + (b.d.id === this.catchId && (o.from !== b.i || o.maxC > 79) ? this.catchR : 0);
        const dx = o.x - b.x, dz = o.z - b.z;
        if (Math.abs(dx) > R + 3 || Math.abs(dz) > R + 3) continue;
        if (segDist(o.px - b.ox, o.pz - b.oz, dx, dz) > R) continue;
        if (o.gm) { this.on('crash', { o, b }); return; }
        const solid = b.d.kind !== 'star' && b.d.kind !== 'hole';
        if (solid && o.pay.bounce && o.bounces < o.pay.bounce) {
          const d = Math.hypot(dx, dz) || 1, nx = dx / d, nz = dz / d; let rx = o.vx - b.vx, rz = o.vz - b.vz; const vn = rx * nx + rz * nz;
          if (vn < 0) { rx -= 1.9 * vn * nx; rz -= 1.9 * vn * nz; }
          o.vx = b.vx + rx; o.vz = b.vz + rz; o.x = b.x + nx * (R + 0.05); o.z = b.z + nz * (R + 0.05); o.bounces++;
          this.on('bounce', { o, b }); return;
        }
        this.kill(o, 'hit', { b }); return;
      }
    }
    track(o) {
      const v = Math.hypot(o.vx, o.vz); if (v > o.maxV) o.maxV = v; o.path += v * DT;
      this.dominant(o);
      const c = this.ref(o.dom), rx = o.x - c.x, rz = o.z - c.z, d = Math.hypot(rx, rz);
      if (d < o.near) o.near = d;
      const a = Math.atan2(-rz, rx); o.sweep += wrap(a - o.lastA); o.lastA = a;
      if (Math.abs(o.sweep) >= TAU * (o.laps + 1)) { o.laps++; o.totalLaps++; this.on('lap', { o, b: this.bodies[o.dom] || null, laps: o.laps }); if (!o.alive) return; }
      const rc = Math.hypot(o.x - this.cx, o.z - this.cz); if (rc < o.minC) o.minC = rc; if (rc > o.maxC) o.maxC = rc;
      for (const g of this.gates) if (!g.got && Math.hypot(o.x - g.x, o.z - g.z) < g.r) { g.got = true; o.gates++; this.on('gate', { o, g }); }
      if (rc > this.sys.edge && !o.out) { const e = v * v / 2 - this.gmC * this.gmul / rc; if (e > 0 && (o.x * o.vx + o.z * o.vz) > 0) { o.out = true; this.on('escape', { o }); } }
      if (rc > this.sys.edge * 2.6) this.kill(o, 'lost');
    }

    // Shape of the orbit round whatever it is orbiting right now.
    orbit(o) {
      const c = this.ref(o.dom), x = o.x - c.x, z = o.z - c.z, u = o.vx - c.vx, w = o.vz - c.vz, mu = (c.d.gm || 1) * (o.dom === this.single || o.dom < 0 ? this.gmul : 1);
      const r = Math.hypot(x, z), v2 = u * u + w * w, h = x * w - z * u, E = v2 / 2 - mu / r, e = Math.sqrt(Math.max(0, 1 + 2 * E * h * h / (mu * mu)));
      const a = E < 0 ? -mu / (2 * E) : Infinity, peri = E < 0 ? a * (1 - e) : h * h / mu / (1 + e);
      return { r, v: Math.sqrt(v2), e, a, peri, apo: E < 0 ? a * (1 + e) : Infinity, T: E < 0 ? TAU * Math.sqrt(a * a * a / mu) : Infinity, bound: E < 0, surf: c.d.r };
    }

    // Fly a throw forward without touching the real world. Returns the path and how it ends.
    predict(pay, x, z, vx, vz, secs, opt) {
      const w = Object.create(World.prototype);
      Object.assign(w, this); w.bodies = this.bodies.map(b => Object.assign({}, b)); w.objs = []; w.gates = this.gates.map(g => Object.assign({}, g));
      if (this.chaos) w.objs = this.objs.filter(o => o.gm).map(o => Object.assign({}, o, { visited: o.visited.slice() }));
      let end = null;
      w.on = (k, e) => { if (e.o && e.o !== me) return; if (!end && (k === 'hit' || k === 'gulp' || k === 'escape' || k === 'crash')) end = { k, b: e.b, t: w.t, x: e.o.x, z: e.o.z }; if (!end && k === 'lap') end = { k, b: e.b, t: w.t, x: e.o.x, z: e.o.z }; };
      const wasChaos = w.chaos; const me = w.launch(pay, x, z, vx, vz, opt || {}); if (!wasChaos) w.chaos = false;
      const pts = [], n = Math.round(secs / DT); let last = me;
      for (let i = 0; i < n; i++) {
        w.step();
        if (i % 6 === 0 || !me.alive) pts.push({ x: me.x, z: me.z, t: w.t });
        if (!me.alive || (end && end.k !== 'lap')) break;
      }
      return { pts, end, me: last, world: w };
    }
  }

  // The launch position and velocity for a throw off a planet's launch pad.
  function padShot(b, ang, sp) {
    const c = Math.cos(ang), s = Math.sin(ang), d = b.d.r + 0.9;
    return { x: b.x + c * d, z: b.z + s * d, vx: b.vx + c * sp, vz: b.vz + s * sp };
  }

  // Set a fresh world up for a mission: clock, rings, and a forgiving catch zone round the target.
  function missionWorld(m, sys) {
    const w = new World(sys); w.t = m.t0; w.place();
    w.gates = (m.gates || []).map(g => ({ x: g[0], z: g[1], r: g[2] || 6 }));
    if (m.type === 'hit') { w.catchId = m.target; w.catchR = m.zone != null ? m.zone : Math.max(0.4, w.body(m.target).d.a * 0.018); }
    if (m.type === 'return') { w.catchId = sys.pad; w.catchR = 2.5; }
    return w;
  }

  // Watches one mission attempt. feed() every event, tick() every step; result is null, {win} or {lose}.
  class Judge {
    constructor(m, world, o) { this.m = m; this.w = world; this.o = o; this.res = null; this.via = false; }
    win(t) { if (!this.res) this.res = { win: true, text: t }; }
    lose(t) { if (!this.res) this.res = { win: false, text: t }; }
    feed(k, e) {
      const m = this.m; if (this.res || (e.o && e.o !== this.o)) return;
      if (k === 'flyby' && e.b.d.id === m.via) this.via = true;
      if (k === 'hit' || k === 'bounce') {
        const id = e.b.d.id, nm = e.b.d.name;
        if (m.type === 'hit' && id === m.target) return m.via && !this.via ? this.lose('You hit it, but skipped ' + this.w.body(m.via).d.name + '!') : this.win('Direct hit on ' + nm + '!');
        if (m.type === 'return' && id === (m.pad || this.w.sys.pad)) return this.o.maxC > m.past ? this.win('Out and home again!') : this.lose('Home, but it never got far enough out.');
        if (k === 'hit' || m.type === 'return') return this.lose(id === (m.pad || this.w.sys.pad) ? 'It fell back to ' + nm + '. More power!' : e.b.d.kind === 'star' ? 'Toasted by ' + nm + '.' : e.b.d.kind === 'hole' ? 'Swallowed!' : 'Splat. That was ' + nm + '.');
      }
      if (k === 'lap' && m.type === 'lap' && e.b && e.b.d.id === m.target && e.laps >= m.laps) this.win('All the way round ' + e.b.d.name + '!');
      if (k === 'gate' && m.type === 'gates' && this.w.gates.every(g => g.got)) this.win('Every ring collected!');
      if (k === 'escape') m.type === 'escape' ? this.win('Gone, and never coming back!') : this.lose('It left for good. Less power!');
      if (k === 'lost') this.lose('Lost in space.');
    }
    tick() {
      if (this.res) return;
      if (this.m.type === 'sundive' && this.o.minC < this.m.near && this.o.alive) {
        const pad = this.w.body(this.w.sys.pad).d.a;
        if (Math.hypot(this.o.x, this.o.z) > pad) this.win('In, round and out. Barely singed!');
      }
      if (this.o.age > 45) this.lose('Still drifting... calling it.');
    }
  }

  root.PHYS = { DT, TAU, World, Judge, missionWorld, padShot, wrap };
})(typeof window !== 'undefined' ? window : globalThis);
