/* ---------- the radio ----------
   Hold the key (V, on a phone the button with the microphone) and talk: the own team hears at any distance, as over a
   radio, everybody else only within 30 m, as a voice in the street. The sound goes through the game server
   (server/voice.mjs: the frames, the coding, who hears whom), so it works on any network the game itself works on.
   Two processors on the audio thread do the work: 'dpils-mic' cuts the microphone into frames of 60 ms at 16 kHz,
   'dpils-voice' (one for each speaker) puts the frames that came back into a line, waits for a short stock of them,
   because the network brings them in bursts, and plays them. */
import { FIRST, FRAME, LAST, RATE, decode, encoder } from '../../server/voice.mjs';
import { speaker as wayOut } from './speaker.js';

const HANG = 150;      // ms the microphone stays on the air after the key: its sound comes with a delay, the last word would be cut
const REST = 30000;    // ms of silence after which the microphone is let go
const JAM = 32768;     // bytes still waiting in the socket: over that a frame is dropped, the fight's own messages go first

/* the audio thread. The bundle keeps this function's text as it is, and it must not lean on anything outside it */
function processors(RATE, FRAME) {
  class Mic extends AudioWorkletProcessor {
    constructor() {
      super(); this.on = false; this.port.onmessage = e => {
        if (e.data === this.on) return;
        if (this.on) this.flush(true);
        this.on = e.data; this.buf = new Float32Array(FRAME); this.n = 0; this.pos = 0; this.prev = 0; this.first = true;
      };
    }
    flush(last) { this.port.postMessage({ pcm: this.buf, first: this.first, last }, [this.buf.buffer]); this.buf = new Float32Array(FRAME); this.n = 0; this.first = false; }
    process(inputs) {
      const x = inputs[0][0]; if (!this.on || !x) return true;
      const step = sampleRate / RATE;   // samples of the microphone in one of ours; pos: where the next one stands after prev
      for (let i = 0; i < x.length; i++) {
        for (; this.pos < 1; this.pos += step) { this.buf[this.n++] = this.prev + (x[i] - this.prev) * this.pos; if (this.n === FRAME) this.flush(false); }
        this.pos -= 1; this.prev = x[i];
      }
      return true;
    }
  }
  class Voice extends AudioWorkletProcessor {
    constructor() {
      super(); this.q = []; this.at = 0; this.have = 0; this.play = false; this.closing = false; this.dead = false;
      this.stock = 0.12;   // seconds put by before it speaks; grows when the network leaves a hole
      this.port.onmessage = e => {
        const m = e.data; if (m === 'bye') { this.dead = true; return; }
        this.q.push(m.pcm); this.have += FRAME; this.closing = m.last;
        while (this.have > (this.stock + 0.6) * RATE) { this.have -= FRAME - this.at; this.q.shift(); this.at = 0; }   // a burst after a stall: only the end of it
      };
    }
    process(inputs, outputs) {
      const out = outputs[0][0], step = RATE / sampleRate;
      if (!this.play && this.have && (this.closing || this.have >= this.stock * RATE)) this.play = true;
      for (let i = 0; this.play && i < out.length; i++) {
        const a = this.q[0], k = this.at | 0, b = k + 1 < FRAME ? a[k + 1] : this.q[1] ? this.q[1][0] : a[k];
        out[i] = a[k] + (b - a[k]) * (this.at - k); this.at += step; this.have -= step;
        if (this.at < FRAME) continue;
        this.at -= FRAME; this.q.shift(); if (this.q.length) continue;
        this.at = 0; this.have = 0; this.play = false;
        if (this.closing) this.port.postMessage('end'); else this.stock = Math.min(0.36, this.stock + 0.06);
      }
      return !this.dead;
    }
  }
  registerProcessor('dpils-mic', Mic); registerProcessor('dpils-voice', Voice);
}
const READY = new WeakMap();   // the audio context → the promise of the two processors in it
function prepare(ctx) {
  let p = READY.get(ctx);
  if (!p) {
    const url = URL.createObjectURL(new Blob(['(' + processors.toString() + ')(' + RATE + ',' + FRAME + ')'], { type: 'application/javascript' }));
    p = ctx.audioWorklet.addModule(url).finally(() => URL.revokeObjectURL(url)); READY.set(ctx, p); p.catch(() => READY.delete(ctx));
  }
  return p;
}

/* audio(): the audio context of the game; send(bytes); jam(): the bytes still waiting in the socket; muted(id): the
   player switched this voice off (hush.js);
   onState(state): 'ask' (the browser asks for the microphone), 'ready' (allowed, the key is no longer held), 'wait'
   (talking, the server has not answered yet), 'air' (on the air, voice.mates hear), 'mute' (closed by the admin), 'off',
   or what is wrong: 'denied', 'none', 'busy', 'unsupported'; onSpeaking(ids) */
function createVoice({ audio, send, jam, muted, onState, onSpeaking }) {
  const heard = new Map();   // id → { node, radio, near, at: when the last frame came, over: the radio, on }
  let master = null, vol = 1, held = false, live = false, closed = false, opening = null, mic = null, hang = 0, rest = 0, said = '', state = 'off', mates = [];
  const set = s => { if (closed) return; state = s; onState(s); };
  const out = ctx => { if (!master) { master = ctx.createGain(); master.gain.value = vol; master.connect(wayOut(ctx)); } return master; };
  const filter = (ctx, type, f) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = 0.7; return b; };
  const chain = (...n) => { for (let i = 1; i < n.length; i++) n[i - 1].connect(n[i]); };

  // ---- the microphone
  async function open() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.AudioWorkletNode) return 'unsupported';
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
    catch (e) { return e.name === 'NotFoundError' || e.name === 'OverconstrainedError' ? 'none' : e.name === 'NotReadableError' || e.name === 'AbortError' ? 'busy' : 'denied'; }
    const stop = () => { for (const t of stream.getTracks()) t.stop(); };
    try {
      const ctx = audio(); await prepare(ctx); if (closed) { stop(); return 'off'; }
      const src = ctx.createMediaStreamSource(stream), node = new AudioWorkletNode(ctx, 'dpils-mic', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1, channelCountMode: 'explicit' }), code = encoder();
      chain(src, filter(ctx, 'highpass', 90), filter(ctx, 'lowpass', 7000), filter(ctx, 'lowpass', 7000), node, ctx.destination);   // its output is silence: an unconnected node may not be run
      node.port.onmessage = e => { const m = e.data; if (!closed && (m.first || m.last || jam() < JAM)) send(code(m.pcm, (m.first ? FIRST : 0) | (m.last ? LAST : 0))); };
      const track = stream.getTracks()[0], my = mic = { node, close() { stop(); src.disconnect(); node.disconnect(); node.port.onmessage = null; if (mic === my) mic = null; } };
      track.onended = () => { my.close(); live = false; set(held ? 'busy' : 'off'); };   // unplugged, or a call took it
      return '';
    } catch (e) { console.error(e); stop(); return 'unsupported'; }
  }
  function air(on) { live = on; if (mic) mic.node.port.postMessage(on); }
  async function press() {
    if (held || closed) return; held = true; clearTimeout(rest); clearTimeout(hang);
    if (!mic) {
      if (!opening) { set('ask'); opening = open().finally(() => { opening = null; }); }
      const bad = await opening; if (closed) return;
      if (bad) { held = false; set(bad); return; }
      if (!held) { set('ready'); doze(); return; }
    }
    audio(); if (!live) { mates = []; set('wait'); air(true); }
  }
  function release() {
    if (!held) return; held = false; if (!live) return;
    hang = setTimeout(() => { air(false); set('off'); doze(); }, HANG);
  }
  // an open microphone turns a phone's sound down to that of a call, and the browser shows it as listening: after a while
  // without a word it is let go. Only where the permission stays, or the next word would meet the question again
  function doze() {
    clearTimeout(rest);
    rest = setTimeout(async () => {
      try { const p = await navigator.permissions.query({ name: 'microphone' }); if (p.state === 'granted' && !held && !live && mic) mic.close(); } catch (e) { /* the browser does not say: it stays open */ }
    }, REST);
  }
  // the server's answer to the first frame: who of the team hears, or that the admin closed the radio
  function answer(m) { if (!live) return; if (m.mute) { set('mute'); return; } mates = m.mates || []; set('air'); }

  // ---- the others
  function speaker(ctx, id) {
    const node = new AudioWorkletNode(ctx, 'dpils-voice', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [1] }), radio = ctx.createGain(), near = ctx.createGain();
    radio.gain.value = near.gain.value = 0;
    chain(node, filter(ctx, 'highpass', 350), filter(ctx, 'lowpass', 3200), radio, out(ctx)); chain(node, near, out(ctx));   // over the radio the band is narrow
    const p = { node, radio, near, at: 0, over: false, on: false };
    node.port.onmessage = () => { if (p.on && p.over) click(ctx); p.on = false; };
    heard.set(id, p); return p;
  }
  // the end of a transmission: the short hiss of the squelch
  function click(ctx) {
    const n = Math.round(ctx.sampleRate * 0.09), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0), s = ctx.createBufferSource(), g = ctx.createGain();
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    s.buffer = b; g.gain.value = 0.12; chain(s, filter(ctx, 'bandpass', 1800), g, out(ctx)); s.start();
  }
  async function hear(buf) {
    const f = decode(buf); if (!f || muted(f.id) || !window.AudioWorkletNode) return;
    const ctx = audio(); try { await prepare(ctx); } catch (e) { return; } if (closed) return;
    const p = heard.get(f.id) || speaker(ctx, f.id), t = ctx.currentTime;
    p.radio.gain.setTargetAtTime(f.radio ? 1.5 : 0, t, 0.03); p.near.gain.setTargetAtTime(f.radio ? 0 : f.gain, t, 0.03);
    p.at = performance.now(); p.over = f.radio; p.on = true; p.node.port.postMessage({ pcm: f.pcm, last: f.last }, [f.pcm.buffer]);
  }
  // every frame: who is speaking (the end of a transmission may be lost: half a second without a word is one too)
  function update() {
    const now = performance.now(), ids = []; for (const [id, p] of heard) { if (p.on && now - p.at > 500) p.on = false; if (p.on) ids.push(id); }
    const s = ids.join(); if (s !== said) { said = s; onSpeaking(ids); }
  }
  function drop(id) { const p = heard.get(id); if (!p) return; p.node.port.postMessage('bye'); p.node.disconnect(); heard.delete(id); }
  function close() {
    clearTimeout(hang); clearTimeout(rest); if (mic) mic.close(); for (const id of [...heard.keys()]) drop(id);
    if (master) master.disconnect(); if (said) onSpeaking([]); set('off'); closed = true;
  }
  const setVolume = v => { vol = v; if (master) master.gain.value = v; };
  return { answer, close, drop, hear, press, release, setVolume, update, get mates() { return mates; }, get state() { return state; } };
}

export { createVoice };
