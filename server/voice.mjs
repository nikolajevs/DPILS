/* The radio: the voices of the players go through the game server, in the same WebSocket as the fight.
   They used to go straight from page to page (WebRTC) with the server passing only the handshake, and the radio was
   dead for many: a phone on mobile data sits behind a carrier's NAT that only a relay (TURN) gets through, and there was
   none; and who came into the fight later was never heard by who was there before him (his microphone hung on a line
   the handshake had not opened). Through the server the voice works wherever the game does, nobody learns the address
   of anybody, and who hears whom is the server's to say.
   This file is for both sides: the page (src/game/voice.js) packs and unpacks the sound, the server (game.mjs) reads
   the frame's size and passes it on.
     The sound: 16 kHz mono, IMA ADPCM, 4 bits a sample — 64 kbit/s for the one who talks, the same for each who
   listens. It is a plain formula, so it sounds in every browser (Opus out of a page needs WebCodecs, which the older
   Safari and Firefox lack). A frame is 60 ms and carries the state of the decoder, so a dropped one spoils nothing.
     page → server: [TAG, flags, sound]            flags: FIRST and LAST frame of a transmission
     server → page: [TAG, flags, gain, 0, id (u32, little-endian), sound]   flags also RADIO: over the radio, not in the street
     sound: [the first sample (i16), the step index, 0, FRAME / 2 bytes of samples] */
const TAG = 0x56, FIRST = 1, LAST = 2, RADIO = 4;
const RATE = 16000, FRAME = 960;   // samples a second, samples in a frame (60 ms)
const SOUND = 4 + FRAME / 2, UP = 2 + SOUND, DOWN = 8 + SOUND;   // bytes: the sound, the frame to the server, the frame from it
const HEAR = 30;   // metres a voice carries in the street (the own team hears at any distance)
const FLOW = { rate: 20, burst: 40, lag: 65536 };   // frames a second a page may send (16.7 are honest) and at once after a stall; a listener whose socket is this many bytes behind misses the voice, not the fight

// how loud a voice is d metres away: 1 beside, 0 from HEAR on
const loudness = d => (d < HEAR ? Math.pow(1 - d / HEAR, 1.5) : 0);

/* ---- the server: a frame of player `id` for a listener, or null when the page sent something else ---- */
const isFrame = b => b.length === UP && b[0] === TAG && b[4] <= 88;
function relay(b, id, radio, gain) {
  const o = Buffer.allocUnsafe(DOWN);
  o[0] = TAG; o[1] = (b[1] & (FIRST | LAST)) | (radio ? RADIO : 0); o[2] = Math.round(gain * 255); o[3] = 0; o.writeUInt32LE(id, 4);
  b.copy(o, 8, 2);
  return o;
}

/* ---- the page: IMA ADPCM ---- */
const STEP = [7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767];
const NEXT = [-1, -1, -1, -1, 2, 4, 6, 8];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
// one 4-bit code moves the state { v: the sample, i: the step index } to the next sample
function step(s, code) {
  const st = STEP[s.i]; let d = st >> 3;
  if (code & 4) d += st; if (code & 2) d += st >> 1; if (code & 1) d += st >> 2;
  s.v = clamp(code & 8 ? s.v - d : s.v + d, -32768, 32767); s.i = clamp(s.i + NEXT[code & 7], 0, 88);
  return s.v;
}
// the coder of one microphone: FRAME samples (−1…1) → a frame for the server
function encoder() {
  const s = { v: 0, i: 0 };
  return (pcm, flags = 0) => {
    const out = new Uint8Array(UP), dv = new DataView(out.buffer);
    out[0] = TAG; out[1] = flags; dv.setInt16(2, s.v, true); out[4] = s.i;
    for (let k = 0; k < FRAME; k++) {
      const st = STEP[s.i]; let d = Math.round(clamp(pcm[k] || 0, -1, 1) * 32767) - s.v, code = 0;
      if (d < 0) { code = 8; d = -d; }
      if (d >= st) { code |= 4; d -= st; } if (d >= st >> 1) { code |= 2; d -= st >> 1; } if (d >= st >> 2) code |= 1;
      step(s, code); out[6 + (k >> 1)] |= k & 1 ? code << 4 : code;
    }
    return out;
  };
}
// a frame from the server (an ArrayBuffer) → { id, radio, first, last, gain, pcm }, or null
function decode(buf) {
  if (buf.byteLength !== DOWN) return null;
  const b = new Uint8Array(buf), dv = new DataView(buf); if (b[0] !== TAG || b[10] > 88) return null;
  const s = { v: dv.getInt16(8, true), i: b[10] }, pcm = new Float32Array(FRAME);
  for (let k = 0; k < FRAME; k++) { const c = b[12 + (k >> 1)]; pcm[k] = step(s, k & 1 ? c >> 4 : c & 15) / 32768; }
  return { id: dv.getUint32(4, true), radio: !!(b[1] & RADIO), first: !!(b[1] & FIRST), last: !!(b[1] & LAST), gain: b[2] / 255, pcm };
}

export { DOWN, FIRST, FLOW, FRAME, HEAR, LAST, RADIO, RATE, TAG, UP, decode, encoder, isFrame, loudness, relay };
