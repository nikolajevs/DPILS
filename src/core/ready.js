import * as THREE from 'three';
import { TOUCH } from '../render/device.js';
import { ask } from './helpers.js';
import { columns, restore, triangles } from './ready-pack.mjs';

/* ---------- parts of the city that come finished ----------
   A phone built the whole city by itself at every visit. A part can come finished instead: tools/ready.mjs opens the page
   it has just built as a phone would, lets it build the part, and writes what the part left behind into a file beside the
   code of the page (assets/ready-<part>-<hash>.bin, src/core/ready-pack.mjs); its address stands in index.html
   (<meta name="ready-streets">). A phone asks for the file at the start, a helper unpacks it while the page paints the
   facades, and at its turn the part is laid from it. The same modules lay it either way, so there is one code for
   the materials, the order in the scene and the flags of the meshes.

   Whatever goes wrong — no address, no file, a slow network (WAIT), an old browser — the page builds the part as before.
   A computer always does. Parts so far: the streets (src/world/streets-ready.js). */
const WAIT = 15000, GOT = {};   // ms: how long the turn of a part waits for its file; about what the phone needs to build it
const NOT = 'dpils-noready';    // set for this tab when a file could not be laid: the next load builds
const refused = () => { try { return !!sessionStorage.getItem(NOT); } catch (e) { return false; } };
function askReady(part, names) {
  const at = TOUCH && !(window.__tool && !window.__tool.ready) && !refused() && typeof DecompressionStream !== 'undefined' && document.querySelector(`meta[name="ready-${part}"]`)?.content;
  if (at) GOT[part] = ask({ do: 'ready', url: new URL(at, document.baseURI).href }).then(r => { names?.(); return restore(r.out); }).catch(e => { console.warn(`ready: ${part}: ${e.message}`); return null; });
}
// the part laid by lay(what its file holds); false: there is none, build it
async function takeReady(part, lay) {
  const got = GOT[part]; delete GOT[part]; let t; if (!got) return false;
  const v = await Promise.race([got, new Promise(r => { t = setTimeout(r, window.__tool?.wait || WAIT, null); })]); clearTimeout(t); if (!v) return false;
  try { await lay(v); return true; }
  catch (e) { console.error(e); try { sessionStorage.setItem(NOT, part); location.reload(); } catch (_) {} throw e; }   // half of it lies already: again from the start, and built
}

/* The floats of a geometry of such a part lie on a grid, so that the file holds them exactly and is small: positions to
   1 / 1024 of a metre, metres along a line and the like to 1 / 4096. Whoever builds one on a phone snaps it, and a city
   built by the phone is the same as a finished one to the bit. A computer keeps its own numbers. */
const FINE = { position: 1024 }, fineOf = name => FINE[name] || 4096;
function snap(a, q) { if (TOUCH) for (let i = 0; i < a.length; i++) a[i] = Math.round(a[i] * q) / q + 0; return a; }   // + 0: no −0
function snapGeo(g) { for (const k in g.attributes) { const a = g.attributes[k].array; if (a instanceof Float32Array) snap(a, fineOf(k)); } return g; }
// a geometry as plain data, and back
const geoOut = g => ({ at: Object.entries(g.attributes).map(([k, a]) => [k, a.itemSize, a.normalized, columns(a.array, a.itemSize, a.array instanceof Float32Array ? fineOf(k) : 0)]), index: triangles(g.index.array) });
function geoIn(v) { const g = new THREE.BufferGeometry(); for (const [k, s, n, a] of v.at) g.setAttribute(k, new THREE.BufferAttribute(a, s, n)); return g.setIndex(new THREE.BufferAttribute(v.index, 1)); }

export { askReady, fineOf, geoIn, geoOut, snap, snapGeo, takeReady };
