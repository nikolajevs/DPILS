import * as THREE from 'three';

/* ---------- the clips of a figure, blended in one loop ----------
   A figure plays up to sixteen clips at once (avatar.js: standing, the crouch, the jump, four steps around at a walk, at
   a run and crouched), most of them with no weight. three's AnimationMixer kept an object for every bone of every clip,
   670 to a figure, and worked out each bone's angles as well as its turn: two thirds of the time of a pose (measured
   2026-12-23 with 24 figures). Half of it went into bones nobody sees move: the arms, which are laid on the gun after
   the clips, and the fingers of figures 23 m away and farther.

   clipBank(scene, clips, arms): the clips of a character as plain numbers, once for all its figures. The files keep the
   turns of all the bones of a clip at the same moments (tools/char-clips.mjs), so the moment is looked up once a clip.
   The bones stand in three parts: the body, the arms (the bones named), the fingers (what hangs on the arms).
   clipPlayer(bank, root): the clips on one figure. take(name, { rate, once }) gives a clip to set the weight and the
   time of (rate 0: its time is set by hand; once: it stops at its end); update(dt, arms, fingers) moves the time on and
   poses the body, and the other two parts if asked. The blend is that of three: each clip turns the bone towards its own
   turn by its share of the weights so far, and what the weights lack of one is taken from the pose of the file. */
const { slerpFlat } = THREE.Quaternion;

function clipBank(scene, clips, arms) {
  const names = new Set(), of = t => t.name.slice(0, t.name.lastIndexOf('.')), turns = c => c.tracks.filter(t => t.name.endsWith('.quaternion'));
  for (const k in clips) for (const t of turns(clips[k])) names.add(of(t));
  const part = n => { if (arms.includes(n)) return 1; for (let o = scene.getObjectByName(n); o; o = o.parent) if (arms.includes(o.name)) return 2; return 0; };
  const parts = [[], [], []]; for (const n of names) parts[part(n)].push(n);
  const bones = parts.flat(), cut = [parts[0].length, parts[0].length + parts[1].length, bones.length], at = new Map(bones.map((n, i) => [n, i])), out = {};
  for (const k in clips) {
    const c = clips[k], list = turns(c).sort((a, b) => at.get(of(a)) - at.get(of(b))), n = list.length, times = c.tracks[0].times, bone = Uint16Array.from(list, t => at.get(of(t)));
    if (c.tracks.some(t => t.times.length !== times.length)) console.warn(`the clip ${k}: its bones are not kept at the same moments`);
    const q = new Float32Array(4 * n * times.length); list.forEach((t, i) => { for (let j = 0; j < times.length; j++) q.set(t.values.subarray(4 * j, 4 * j + 4), 4 * (j * n + i)); });   // moment by moment, all the bones of one together
    const p = c.tracks.find(t => t.name.endsWith('.position'));   // the hips
    out[k] = { dur: c.duration, times, n, bone, q, cut: cut.map(m => bone.filter(b => b < m).length), move: p ? { bone: of(p), v: p.values } : null };
  }
  return { bones, cut, clips: out };
}

function clipPlayer(bank, root) {
  const bones = bank.bones.map(n => root.getObjectByName(n)), n = bones.length, acc = new Float64Array(4 * n), sum = new Float64Array(n), rest = new Float64Array(4 * n), one = new Float64Array(4), list = [];
  bones.forEach((o, i) => o.quaternion.toArray(rest, 4 * i));
  const mover = Object.values(bank.clips).find(c => c.move), hips = mover ? root.getObjectByName(mover.move.bone) : null, home = hips && hips.position.clone(), P = new THREE.Vector3(), PV = new THREE.Vector3(); let pw = 0;
  let key = 0, al = 0;   // the moment of a clip: between its keys `key` and `key` + 1, al of the way
  function find(c, t) {
    const T = c.times, m = T.length - 1; if (m < 1) { key = 0; al = 0; return; }
    let i = Math.min(m - 1, Math.max(0, Math.floor((t - T[0]) / (T[m] - T[0]) * m))); while (i > 0 && t < T[i]) i--; while (i < m - 1 && t >= T[i + 1]) i++;
    key = i; al = Math.min(1, Math.max(0, (t - T[i]) / (T[i + 1] - T[i])));
  }
  function mix(c, w, i, end) {
    const q = c.q, step = 4 * c.n;
    for (; i < end; i++) {
      const b = c.bone[i], u = sum[b] + w, a = key * step + 4 * i;
      if (u === w) slerpFlat(acc, 4 * b, q, a, q, a + step, al);
      else { slerpFlat(one, 0, q, a, q, a + step, al); slerpFlat(acc, 4 * b, acc, 4 * b, one, 0, w / u); }
      sum[b] = u;
    }
  }
  function lay(i, end) {
    for (; i < end; i++) {
      const u = sum[i], o = 4 * i;
      if (u === 0) { bones[i].quaternion.set(rest[o], rest[o + 1], rest[o + 2], rest[o + 3]); continue; }
      if (u < 1 - 1e-9) slerpFlat(acc, o, acc, o, rest, o, 1 - u);
      bones[i].quaternion.set(acc[o], acc[o + 1], acc[o + 2], acc[o + 3]);
    }
  }
  return {
    take(name, { rate = 1, once = false } = {}) { const a = { clip: bank.clips[name], weight: 0, time: 0, rate, once }; list.push(a); return a; },
    update(dt, arms, fingers) {
      sum.fill(0); pw = 0;
      for (const a of list) {
        const c = a.clip, w = a.weight;
        if (a.rate) { const t = a.time + dt * a.rate; a.time = a.once ? Math.min(t, c.dur) : t - c.dur * Math.floor(t / c.dur); }
        if (!(w > 0)) continue;
        find(c, a.time); mix(c, w, 0, c.cut[0]); if (arms) mix(c, w, c.cut[0], c.cut[1]); if (fingers) mix(c, w, c.cut[1], c.n);
        if (c.move && hips) { const v = c.move.v, i = 3 * key, j = Math.min(i + 3, v.length - 3); PV.set(v[i] + (v[j] - v[i]) * al, v[i + 1] + (v[j + 1] - v[i + 1]) * al, v[i + 2] + (v[j + 2] - v[i + 2]) * al); pw += w; if (pw === w) P.copy(PV); else P.lerp(PV, w / pw); }
      }
      lay(0, bank.cut[0]); if (arms) lay(bank.cut[0], bank.cut[1]); if (fingers) lay(bank.cut[1], n);
      if (hips) { if (pw < 1 - 1e-9) P.lerp(home, 1 - pw); hips.position.copy(P); }
    },
  };
}

// the turns of the bones named in one moment of a clip: { name: Quaternion }
function clipPose(clip, names, t) {
  const out = {}; for (const k of clip ? clip.tracks : []) { const i = k.name.lastIndexOf('.'), n = k.name.slice(0, i); if (names.includes(n) && k.name.slice(i) === '.quaternion') out[n] = new THREE.Quaternion().fromArray(k.createInterpolant().evaluate(t)); }
  return out;
}

export { clipBank, clipPlayer, clipPose };
