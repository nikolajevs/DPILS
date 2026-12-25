/* The physics of the shots and the grenades, for the server and for the training game in the page: the same rules over
   the functions the caller brings, which house stands at a point (with its height in .top), how high the ground is and,
   optionally, water(x, z): the surface of a river or a pond at the point, or null on dry land (the grenade plunges in),
   and fences: the fences of the city (src/world/fence-shots.mjs fenceIndex), which the shots and the looks cross and
   the grenades bounce off, and top(x, z): a height the ground round the point does not rise over, cheaper to ask than
   the ground: a look flies above it nearly all the way, and the server takes hundreds of looks a tick. */
import { NADE, RICO, bulletAt, bulletDir, bulletDrop, bulletSpeed, canRicochet, ricochetDir, segToSegment } from './combat.mjs';
import { wallCost } from './gunplay.mjs';
import { pip } from '../src/buildings/warehouses.mjs';
export function makePhysics(buildingAt, ground, water = null, fences = null, top = null, ramp = null) {
  const foot = ramp ? (x, z, y = null) => Math.max(ground(x, z, y), ramp(x, z)) : ground;   // ramp(x, z): the ramp before the door of a shop, or −Infinity — a grenade lies and rolls on it
  // how far from o along d (unit) a shot flies before the ground, a hill slope or a roof line stops it; len if it does
  // not. The scan steps 0.2 m all the way (the old 1.5 m coarse step jumped clean over a half-metre shed at distance,
  // and a wall the shooter leans on must stop the shot too); 0.2 m is the smallest penetration budget, so no punchable
  // wall is skipped. Once a step is blocked, the face is bisected to ~3 mm, so a hit just in front of the wall counts
  // and one just behind it does not (the grace is HIT.grace in combat.mjs). An origin already inside stone returns 0:
  // the shot dies there. The samples are grid lookups (world.mjs), so the fine step costs little.
  // v (m/s), when given, bends the path down by the bullet's gravity and drag (combat.mjs bulletDrop): the scan follows
  // the same arc the bullet flies, so a long shot meets the ground sooner than the straight line would. Sight lines and
  // blast rays pass no v and no budget: for them any wall is solid.
  // pen (m, shotPath only): the weapon's penetration budget. A building is not a solid column — the chord the arc cuts
  // through its outline is measured (walk the contour until buildingAt lets go), and a chord under the budget is punched
  // through: the bullet flies on, its speed cut by (1 − chords/pen). A metre of brick or concrete costs more than a metre
  // of it, boards and sheet steel less (gunplay.mjs wallCost, by the facade of the house at the entry face). Too thick a chord dies at the entry face; the ground
  // always stops. Returns { dist, spent, walls: [{ at, f }] } — at: the exit face, f: the speed factor left after it.
  // The fences (fences.hits: every crossing along the arc that does something) are met in their order among the walls:
  // a shot (mode 1) stops at concrete, brick or stone, punches sheet and boards at their cost of the budget (a fence
  // costing more than is left stops it, so the shotgun's pellets stop at a sheet fence) and passes the wire; a free
  // path (mode 0: the blast, the fire, a reach) stops at what stops a bullet only; a look (mode 2, sightPath) at the
  // opaque ones too (the sheet, the boards). fence: what the shot met last, when a fence ended it ({ mat, nx, nz }).
  function scan(o, d, len, v, k, pen, mode = 1) {
    const walls = []; let spent = 0, budget = pen || 0;
    const dropAt = t => v ? bulletDrop(t, v, k, walls) : 0;
    const yAt = v ? t => o[1] + d[1] * t - dropAt(t) : null;
    let ev = fences ? fences.hits(o, d, len, yAt) : null;
    let ei = 0, fence = null;
    // a punched wall slows the bullet: the arc after it falls more, so the fences still ahead are read again
    const refresh = from => {
      if (!fences || !v) return;
      ev = fences.hits(o, d, len, yAt); ei = 0;
      while (ev && ei < ev.length && ev[ei].t < from - 1e-6) ei++;
    };
    // the fences crossed before lim: the distance where one ends the flight, or −1
    const through = lim => {
      for (; ev && ei < ev.length && ev[ei].t < lim; ei++) {
        const e = ev[ei];
        if (e.stop || (mode === 2 && e.opaque)) { fence = e; return e.t; }
        if (mode !== 1) continue;
        if (e.cost >= budget - 1e-6) { fence = e; return e.t; }   // no budget left for it: dies in it
        spent += e.cost; budget -= e.cost;
        walls.push({ at: e.t, f: 1 - spent / pen, mat: e.mat });
        refresh(e.t);
      }
      return -1;
    };
    const done = dist => fence && fence.t === dist ? { dist, spent, walls, fence, hit: 'fence' } : { dist, spent, walls, hit: 'range' };
    let met = null;   // the house of the last blocked step
    const block = t => {
      const x = o[0] + d[0] * t, y = o[1] + d[1] * t - dropAt(t), z = o[2] + d[2] * t, over = mode === 2 && top && y > top(x, z);
      if (!over && y < ground(x, z, y)) return 1;   // the ground itself, a hill slope included
      const b = met = buildingAt(x, z, y);   // solid at this height: a canopy on posts is open under its plate
      return (b && y < (b.wh ? b.wh.top : b.y != null ? b.y : ground(x, z, y) + (b.top || 12) - (b.prop ? 0 : 1))) ? 2 : 0;   // a hollow hall (warehouses.mjs) or home (houses.mjs) answers exactly: its room, gates, windows, slabs and crates (b.y: the absolute top of a thing in it); a crate has no roof margin
    };
    if (block(0)) return { dist: 0, spent, walls, hit: 'wall' };
    let prev = 0, t = 0.2;
    while (t < len) {
      const bl = block(t);
      if (!bl) { const f = through(t); if (f >= 0) return done(f); prev = t; t += 0.2; continue; }
      let lo = prev, hi = t;
      for (let i = 0; i < 6; i++) { const m = (lo + hi) / 2; if (block(m)) hi = m; else lo = m; }
      { const f = through(hi); if (f >= 0) return done(f); }   // a fence before the face
      if (bl === 1 || !budget || mode !== 1) return { dist: hi, spent, walls, hit: bl === 1 ? 'ground' : 'wall' };   // the ground, or no budget: dies at the face
      const per = block(hi) === 2 ? wallCost(met) : 1;
      // the chord: walk the arc through the outline until it lets go (a touching neighbour is one thick wall)
      let exit = -1, gHit = -1;
      for (let s = hi + 0.25; s < len; s += 0.25) {
        const b2 = block(s);
        if (b2 === 1) { gHit = s; break; }
        if (!b2) { exit = s; break; }
      }
      if (gHit >= 0) {   // the ground catches the arc inside the outline
        let lo2 = gHit - 0.25, hi2 = gHit;
        for (let i = 0; i < 6; i++) { const m = (lo2 + hi2) / 2; if (block(m) === 1) hi2 = m; else lo2 = m; }
        return { dist: hi2, spent, walls, hit: 'ground' };
      }
      if (exit < 0) return { dist: hi, spent, walls, hit: 'wall' };   // the outline holds past the range: no confirmed exit, no punch
      let lo2 = exit - 0.25, hi2 = exit;
      for (let i = 0; i < 6; i++) { const m = (lo2 + hi2) / 2; if (block(m)) lo2 = m; else hi2 = m; }
      const cost = (hi2 - hi) * per;
      if (cost >= budget - 1e-6) return { dist: hi, spent, walls, hit: 'wall' };   // too thick: the bullet dies at the entry face
      spent += cost; budget -= cost;
      walls.push({ at: hi2, f: 1 - spent / pen });
      refresh(hi2);
      prev = hi2; t = hi2 + 0.2;   // out of the wall: scan on, the budget carries to the next house
      while (ev && ei < ev.length && ev[ei].t < hi2) ei++;   // a fence inside the house is the house's
    }
    { const f = through(len); if (f >= 0) return done(f); }
    return { dist: len, spent, walls, hit: 'range' };
  }
  const freePath = (o, d, len, v) => scan(o, d, len, v, 0, 0, 0).dist;
  const shotPath = (o, d, len, v, k, pen) => scan(o, d, len, v, k || 0, pen || 0, 1);
  // the outward normal of the face a stopped shot met: water and a roof look up, a wall looks back along the nearest free side
  function hitNormal(o, d, s, v, k, walls, hit, fence) {
    const p = bulletAt(o, d, s, v, k, [0, 0, 0], walls), dir = bulletDir(d, s, v, k, [0, 0, 0], walls);
    if (fence) { const l = Math.hypot(fence.nx, fence.nz) || 1; return [fence.nx / l, 0, fence.nz / l]; }
    const x = p[0], y = p[1], z = p[2];
    if (hit === 'ground' || (water && water(x, z) != null && y - ground(x, z, y) < 0.35)) {
      const e = 0.45, hx = ground(x + e, z, y) - ground(x - e, z, y), hz = ground(x, z + e, y) - ground(x, z - e, y);
      const n = [-hx / (2 * e), 1, -hz / (2 * e)], L = Math.hypot(...n) || 1; return [n[0] / L, n[1] / L, n[2] / L];
    }
    const b = buildingAt(x, z, y);
    const roof = b && (b.wh ? b.wh.top : b.y != null ? b.y : ground(x, z, y) + (b.top || 12));
    if (roof != null && y > roof - 0.45 && dir[1] < -0.15) return [0, 1, 0];
    const e = 0.12, solid = (px, pz) => !!buildingAt(px, pz, y);
    let nx = (solid(x - e, z) ? 1 : 0) - (solid(x + e, z) ? 1 : 0), nz = (solid(x, z - e) ? 1 : 0) - (solid(x, z + e) ? 1 : 0);
    if (!nx && !nz) { nx = -dir[0]; nz = -dir[2]; }
    const L = Math.hypot(nx, nz) || 1; nx /= L; nz /= L;
    if (nx * dir[0] + nz * dir[2] > 0) { nx = -nx; nz = -nz; }
    return [nx, 0, nz];
  }
  /* One shot, and at most one ricochet. The first leg is shotPath. A hard face (wall, concrete fence, water, roof) throws
     a fast glancing bullet on: the reflected direction, the speed cut by RICO.keep, the rest of the range. Dirt and a
     steep hit stay where they struck. Returns the first leg plus bounce: { at, o, d, speed, walls, dist, hit } or null.
     at is metres from o along the first leg. */
  function shotFlight(o, d, len, v, k, pen) {
    const first = scan(o, d, len, v, k || 0, pen || 0, 1);
    const out = { dist: first.dist, spent: first.spent, walls: first.walls, fence: first.fence, hit: first.hit, bounce: null };
    if (!(v > 0) || first.hit === 'range' || !(first.dist > 0.05) || first.dist >= len - 0.05) return out;
    const p = bulletAt(o, d, first.dist, v, k, [0, 0, 0], first.walls);
    const wet = !!(water && water(p[0], p[2]) != null && p[1] - ground(p[0], p[2], p[1]) < 0.4);
    if (first.hit === 'ground' && !wet) return out;   // earth and a road swallow the bullet
    if (first.hit === 'fence' && first.fence && first.fence.mat !== 'conc' && first.fence.mat !== 'brick' && first.fence.mat !== 'metal') return out;
    const dir = bulletDir(d, first.dist, v, k, [0, 0, 0], first.walls);
    const n = hitNormal(o, d, first.dist, v, k, first.walls, wet ? 'ground' : first.hit, first.fence);
    const spd = bulletSpeed(first.dist, v, k, first.walls);
    if (!canRicochet(dir, n, spd)) return out;
    const nd = ricochetDir(dir, n), spd2 = spd * RICO.keep;
    const o2 = [p[0] + nd[0] * 0.04, p[1] + nd[1] * 0.04, p[2] + nd[2] * 0.04];
    const left = Math.max(0, len - first.dist);
    const pen2 = (pen || 0) * RICO.keep;
    const second = scan(o2, nd, left, spd2, k || 0, pen2, 1);
    out.bounce = { at: first.dist, o: o2, d: nd, speed: spd2, walls: second.walls, dist: second.dist, hit: second.hit, fence: second.fence || null, n };
    out.hit = second.hit;
    return out;
  }
  // a look: as freePath, but the sheet and the boards of a fence hide what is behind too (the bots' eyes, the spawns)
  const sightPath = (o, d, len) => scan(o, d, len, 0, 0, 0, 2).dist;
  // the first edge of the outline r the segment a→b crosses: { t, x, z, nx, nz } (the normal faces the motion), or null
  function ringHit(r, ax, az, bx, bz) {
    const dx = bx - ax, dz = bz - az; let best = null;
    for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
      const cx = r[j], cz = r[j + 1], ex = r[i] - cx, ez = r[i + 1] - cz;
      const den = dx * ez - dz * ex; if (Math.abs(den) < 1e-9) continue;
      const wx = cx - ax, wz = cz - az;
      const t = (wx * ez - wz * ex) / den, s = (wx * dz - wz * dx) / den;
      if (t < 0 || t > 1 || s < 0 || s > 1 || (best && t >= best.t)) continue;
      const L = Math.hypot(ex, ez); let nx = ez / L, nz = -ex / L;
      if (nx * dx + nz * dz > 0) { nx = -nx; nz = -nz; }
      best = { t, x: ax + dx * t, z: az + dz * t, nx, nz };
    }
    return best;
  }
  /* The flight of a grenade n = { p: [x, y, z], v: [vx, vy, vz] } over one step dt (NADE_STEP: the server, the page's
     copy and the aim arc all step by it, so the three fly alike). The step is cut into sub-steps no longer than NADE.sub,
     so the strongest throw (0.8 m a step) meets the corner, the shed, the edge of the roof it would have jumped.
     A sub-step: the air (drag·v²) and gravity; then the touch of a wall, a roof, the ground or the water, and the bodies.
     The touch (touch below) is a ball's: it springs back by NADE.bounce of the speed into the surface and is gripped
     along it (NADE.mu) until it rolls; the spin it takes (n.s, the speed its spin would roll at: ω·r as a vector) it
     keeps through the air, so a grenade that skidded off a wall lands spinning and a rolling one runs on without a skid.
     Slower than NADE.rest into the surface it rolls: down a slope (5/7 of gravity along it, a solid ball) and slowed by
     NADE.roll, so it stops on gentle ground and runs down a rampart. In the water it plunges in, sinks and lies on the
     bottom (n.wet; n.ws the surface).
     A fence (fences.nade: the first the sub-step meets) is touched before the houses: a solid one as a wall, a wire mesh
     and a hedge by their own spring and grip (FENCE_TOUCH); the top of a wall, a pier or a hedge holds it as a roof.
     A real touch sets n.bounce = { sp, kind } (the impact speed and 'ground' | 'roof' | 'wall' | 'fence' | 'body' |
     'water'; a fence adds mat, what it is made of) for the page to clink and splash; n.touch tells any contact in the
     step (the aim arc marks its first), n.on what it rolls on ('ground' | 'roof' | null) and n.rest that it lies still.
     bodies, when given, are the living players the grenade can bounce off: { x, y, z, eye } (y at the eyes), each a
     capsule from the feet to the crown. The caller leaves the thrower out — one's own body does not stop one's own
     grenade. The bounce is physical only: no damage, no push; the server reports it ('nbounce') so the page can resync
     its copy.
     The launcher's round (combat.mjs GL) flies the same step: n.drag is its own air (the thrown grenade's NADE.drag
     otherwise), up to 16 sub-steps keep its 76 m/s to ~0.16 m each (a thrown grenade never needs more than 8), and
     n.impact stops the step at the first touch — the point where it struck is where it goes off. */
  function stepNade(n, dt, g, bodies) {
    if (!n.s) n.s = [0, 0, 0];
    const sp = Math.hypot(n.v[0], n.v[1], n.v[2]), k = Math.max(1, Math.min(16, Math.ceil(sp * dt / NADE.sub)));
    let best = null; n.touch = false;
    for (let i = 0; i < k; i++) {
      subStep(n, dt / k, g, bodies);
      if (n.impact && n.touch) { best = n.bounce || { sp, kind: n.wet ? 'water' : n.on || 'wall' }; break; }   // struck: stop where it hit
      const b = n.bounce;   // the step reports its strongest touch; a body (the server resyncs the copies by it) and the plunge win
      if (b && (!best || (best.kind !== 'body' && (b.kind === 'body' || b.kind === 'water' || (best.kind !== 'water' && b.sp > best.sp))))) best = b;
    }
    n.bounce = best;
  }
  // a touch of a surface whose normal N (unit, out of the surface) the grenade moves into: gives the speed into it. A
  // touch faster than NADE.rest springs back by e of it; the grip works on the skid of the contact point — the speed
  // along the surface plus the spin's own (N × s) — with the force of the touch (Coulomb: mu times the push it takes)
  // and spins the grenade up until it rolls: on a solid ball (I = 2/5·m·r²) a grip j slows it by j and spins it by
  // 5/2·j, so the skid falls 7/2·j and dies at j = 2/7 of it. A slower touch is rolling: no spring, and the roll's drag.
  function touch(n, nx, ny, nz, e, h) {
    const v = n.v, s = n.s, vn = v[0] * nx + v[1] * ny + v[2] * nz;
    if (vn >= 0) return 0;
    const sp = -vn, rolling = sp < NADE.rest, rn = rolling ? 0 : sp * e;
    let tx = v[0] - vn * nx, ty = v[1] - vn * ny, tz = v[2] - vn * nz;
    const kx = tx + ny * s[2] - nz * s[1], ky = ty + nz * s[0] - nx * s[2], kz = tz + nx * s[1] - ny * s[0], kl = Math.hypot(kx, ky, kz);
    const j = Math.min(NADE.mu * (sp + rn), kl * 2 / 7);
    if (j > 0 && kl > 1e-9) {
      const ux = kx / kl, uy = ky / kl, uz = kz / kl;
      tx -= j * ux; ty -= j * uy; tz -= j * uz;
      s[0] += 2.5 * j * (ny * uz - nz * uy); s[1] += 2.5 * j * (nz * ux - nx * uz); s[2] += 2.5 * j * (nx * uy - ny * ux);
    }
    // a grenade is no ball: its lumpy body and the lever scuff off a share of the speed along the surface at every hit,
    // and a rolling one is braked by the ground (a steady drag, which holds it on gentle ground, and one that grows with
    // the speed, the grass and the grit) — the speed and the spin alike, so a rolling grenade rolls on
    const tl = Math.hypot(tx, ty, tz);
    const f = rolling ? (tl > 1e-9 ? Math.max(0, tl - NADE.roll * Math.max(0, ny) * h) / (1 + NADE.rollK * h) / tl : 0) : NADE.scuff;
    tx *= f; ty *= f; tz *= f; s[0] *= f; s[1] *= f; s[2] *= f;
    v[0] = tx + rn * nx; v[1] = ty + rn * ny; v[2] = tz + rn * nz;
    return sp;
  }
  // how a fence takes a grenade by its g (fence-shots.mjs nadeOf): e the spring, keep the share of the slide along it left
  // after the touch — a solid one as a wall; a wire mesh gives (a weak spring, the slide caught in the wire); the leaves
  // of a hedge catch it (next to no spring, the slide all but stopped)
  const FENCE_TOUCH = [{ e: NADE.wallBounce, keep: 1 }, { e: NADE.mesh.bounce, keep: NADE.mesh.keep }, { e: NADE.hedge.bounce, keep: NADE.hedge.keep }];
  const VAULT = 1;   // m: a rise of the ground within a step (a quarter of a metre of flight) that no slope has
  function subStep(n, h, g, bodies) {
    const [px, py, pz] = n.p, v = n.v;
    n.bounce = null;
    if (n.wet) {   // under water: lighter by the water it displaces, braked hard (sinks at NADE.water.sink at most), down to the bottom
      const W = NADE.water, ge = g * (1 - W.lift), sp = Math.hypot(v[0], v[1], v[2]), f = 1 / (1 + ge / (W.sink * W.sink) * sp * h);
      v[0] *= f; v[1] = v[1] * f - ge * h; v[2] *= f;
      const bottom = n.ws - W.depth;
      let y = py + v[1] * h;
      if (y <= bottom) { y = bottom; v[0] = v[1] = v[2] = 0; n.s[0] = n.s[1] = n.s[2] = 0; }
      n.p = [px + v[0] * h, y, pz + v[2] * h]; n.on = null; n.rest = y === bottom && !v[0] && !v[2];
      return;
    }
    { const sp = Math.hypot(v[0], v[1], v[2]), f = 1 / (1 + (n.drag ?? NADE.drag) * sp * h); v[0] *= f; v[1] *= f; v[2] *= f; }   // the air, stepped implicitly
    v[1] -= g * h;
    let x = px + v[0] * h, y = py + v[1] * h, z = pz + v[2] * h, on = null;
    const c = fences && fences.nade ? fences.nade(px, py, pz, x, y, z, NADE.r) : null;
    if (c) {   // a fence: the grenade stands where it touched, about the face, the edge or the top it met
      x = c.x; y = c.y; z = c.z;
      const T = FENCE_TOUCH[c.g] || FENCE_TOUCH[0], sp = touch(n, c.nx, c.ny, c.nz, T.e, h);
      if (sp) {
        n.touch = true;
        if (T.keep < 1) {   // the wire, the leaves: the slide along it caught
          const vn = v[0] * c.nx + v[1] * c.ny + v[2] * c.nz, k = T.keep;
          v[0] = (v[0] - vn * c.nx) * k + vn * c.nx; v[1] = (v[1] - vn * c.ny) * k + vn * c.ny; v[2] = (v[2] - vn * c.nz) * k + vn * c.nz;
          n.s[0] *= k; n.s[1] *= k; n.s[2] *= k;
        }
        if (sp > 1.2) n.bounce = { sp, kind: 'fence', mat: c.mat };
      }
      if (c.top) on = 'roof';   // on the top of a wall, a pier, a hedge: rolls and lies there as on a roof
    }
    const b = buildingAt(x, z, y), gr = foot(x, z, y);
    if (b) {
      const top = b.y != null ? b.y : gr + (b.top || 12);   // a thing in a hall or a home, the slab of a storey: its own top
      if (py >= top - 0.05) {   // lands on the roof (and rolls on it, and off its edge)
        if (y < top + 0.1) {
          y = top + 0.1; on = 'roof';
          const sp = touch(n, 0, 1, 0, NADE.bounce, h); if (sp) n.touch = true; if (sp > 1.2) n.bounce = { sp, kind: 'roof' };
        }
      } else {   // hits a wall: the touch about the normal of the edge actually crossed (the bastion, the diagonal street),
        // not about the world axes
        let N = null;
        if ((b.wh || b.slab || b.base > 0) && !buildingAt(x, z, py)) {   // the ceiling of a hall or a storey, the plate of a canopy, from below: back down
          y = Math.min(py, (b.wh ? b.wh.ceil : b.y0) - 0.05); const sp = touch(n, 0, -1, 0, NADE.wallBounce, h); n.touch = true; if (sp > 1.2) n.bounce = { sp, kind: 'wall' };
        } else {
        const inner = b.wh && pip(px, pz, b.wh.inner), hit = b.ring && !buildingAt(px, pz, py) ? ringHit(inner ? b.wh.inner : b.ring, px, pz, x, z) : null;
        if (hit && v[0] * hit.nx + v[2] * hit.nz < 0) { N = [hit.nx, hit.nz]; x = hit.x + hit.nx * 0.03; z = hit.z + hit.nz * 0.03; }   // stand it just off the face, outside
        else if (!hit && !buildingAt(px, z, y)) { N = [-Math.sign(v[0]) || 1, 0]; x = px; }   // already inside (a fast step jumped the face) or a vertex graze: the axis turn
        else if (!hit && !buildingAt(x, pz, y)) { N = [0, -Math.sign(v[2]) || 1]; z = pz; }
        else { const l = Math.hypot(v[0], v[2]) || 1; N = [-v[0] / l, -v[2] / l]; x = px; z = pz; }   // nowhere clean: straight back
        const sp = touch(n, N[0], 0, N[1], NADE.wallBounce, h);
        n.touch = true; if (sp > 1.2) n.bounce = { sp, kind: 'wall' };
        }
      }
    } else {
      const ws = water && y < gr + 1.5 ? water(x, z) : null;   // near the ground only: the water's surface there, or null
      if (ws != null && gr <= ws + 0.3) {   // the water (not a bank its outline runs up): it plunges in
        if (y < ws + 0.12) {
          const sp = Math.hypot(v[0], v[1], v[2]), K = NADE.water.keep;
          v[0] *= K; v[1] *= K; v[2] *= K; n.s[0] = n.s[1] = n.s[2] = 0;
          n.wet = true; n.ws = ws; y = Math.min(y, ws); n.touch = true; n.bounce = { sp, kind: 'water' };
        }
      } else if (gr - y > VAULT && foot(px, pz, py) <= py) {   // the ground far over a step that was open: the vault or a side of a passage under an embankment (a tunnel, the gate of a rampart)
        const open = (a, c, e) => foot(a, e, c) <= c, back = Math.hypot(v[0], v[2]) || 1;
        const N = open(x, py, z) ? [0, -1, 0] : open(px, y, z) ? [-Math.sign(v[0]) || 1, 0, 0] : open(x, y, pz) ? [0, 0, -Math.sign(v[2]) || 1] : [-v[0] / back, 0, -v[2] / back];
        if (N[1]) y = py; else { if (N[0]) x = px; if (N[2]) z = pz; }
        if (!open(x, y, z)) { x = px; y = py; z = pz; }
        const sp = touch(n, N[0], N[1], N[2], NADE.wallBounce, h);
        n.touch = true; if (sp > 1.2) n.bounce = { sp, kind: 'wall' };
      } else if (y < gr + 0.12) {   // the ground: about its normal, so a slope throws it the way it should and a rampart rolls it down
        y = gr + 0.12; on = 'ground';
        // asked from the height of the grenade (a floor under an embankment or the grass over it); the foot of a wall beside it is no slope
        const e = 0.5, at = (a, c) => { const s = foot(a, c, y); return Math.abs(s - gr) > VAULT ? gr : s; };
        const hx = (at(x + e, z) - at(x - e, z)) / (2 * e), hz = (at(x, z + e) - at(x, z - e)) / (2 * e), L = Math.hypot(hx, 1, hz);
        const sp = touch(n, -hx / L, 1 / L, -hz / L, NADE.bounce, h);
        if (sp) n.touch = true; if (sp > 1.2) n.bounce = { sp, kind: 'ground' };
      }
    }
    if (bodies) for (const bd of bodies) {   // a player: the swept path of the grenade against the body's capsule
      const f = bd.y - (bd.eye || 1.7), R = NADE.bodyR + NADE.r;
      const h = segToSegment([px, py, pz], [x, y, z], [bd.x, f + 0.05, bd.z], [bd.x, bd.y + 0.12, bd.z]);
      if (h.dist >= R) continue;
      let nx, ny, nz;   // the normal points from the body to the grenade
      if (h.dist > 1e-6) { nx = (h.pa[0] - h.pb[0]) / h.dist; ny = (h.pa[1] - h.pb[1]) / h.dist; nz = (h.pa[2] - h.pb[2]) / h.dist; }
      else {   // the step crossed the capsule's axis (a fast throw jumps half a metre): the side it came from is the normal,
        const dx = px - h.pb[0], dy = py - h.pb[1], dz = pz - h.pb[2], l = Math.hypot(dx, dy, dz);   // else it would be pushed on through
        if (l > 1e-6) { nx = dx / l; ny = dy / l; nz = dz / l; }
        else { const vl = Math.hypot(n.v[0], n.v[1], n.v[2]) || 1; nx = -n.v[0] / vl; ny = -n.v[1] / vl; nz = -n.v[2] / vl; }   // dropped right onto the crown: bounce straight back
      }
      x = h.pb[0] + nx * R; y = h.pb[1] + ny * R; z = h.pb[2] + nz * R;
      const vn = n.v[0] * nx + n.v[1] * ny + n.v[2] * nz;
      if (vn < 0) {   // moving into the body: reflect about the normal, the slide along it damped
        const sp = -vn, tx = n.v[0] - vn * nx, ty = n.v[1] - vn * ny, tz = n.v[2] - vn * nz;
        n.v[0] = tx * 0.85 - 0.45 * vn * nx; n.v[1] = ty * 0.85 - 0.45 * vn * ny; n.v[2] = tz * 0.85 - 0.45 * vn * nz;
        if (sp > 1.2) n.bounce = { sp, kind: 'body' };
      }
      n.touch = true; on = null;
    }
    n.p = [x, y, z]; n.on = on; n.rest = !!on && !v[0] && !v[1] && !v[2];
  }
  // where a grenade sent from o (the hand, the eye) to e (where it leaves it: the throw's start, the muzzle) first meets a
  // fence: there, just off it, else e — a throw from against a fence bounces back off it, not through it
  const nadeStart = (o, e) => { const c = fences && fences.nade ? fences.nade(o[0], o[1], o[2], e[0], e[1], e[2], NADE.r) : null; return c ? [c.x, c.y, c.z] : e; };
  // where a person can stand: no house, not in the river, a pond or a moat (the ground more than two metres under the square)
  const walkable = (x, z) => !buildingAt(x, z) && ground(x, z) > -2;   // a standing body: open canopies and passages are walkable
  return { freePath, shotPath, shotFlight, sightPath, stepNade, nadeStart, walkable };
}
