import { F_KNIFE, KNIFE, knifeOf } from '../../server/combat.mjs';
import { SET, save } from './settings.js';

/* ---------- the knife ----------
   Always on the belt: its key takes it and puts it away, a gun's key, the wheel or a grenade brings the hands back to
   that. The left button slashes, the right one stabs, a held one goes on; the reload key takes the next of the four
   knives (SET.knife, KNIFE.kinds — they cut the same). Here is the player's own hand: when a blow may begin, when the
   blade arrives (the page tells the server then: server/melee.mjs judges) and the pose for the arms (viewmodel.js) and
   for the figure in the glass; and the same for the hand of another player, from the flags of the snapshot and the
   'knife' messages. mp.js holds the keys, the panel and the sounds. */
const KN = { on: false, at: 0, k: '', side: 1, t: 0, landed: false, held: '', want: '', wantAt: 0 };
const DRAW = 180, KEEP = 260;   // ms until the first blow after it is taken; how long a click made too early is remembered
export const knifeOn = () => KN.on, knifeName = () => KNIFE.kinds[SET.knife], knifeFlags = () => (KN.on ? F_KNIFE | SET.knife << 2 : 0);
export function takeKnife(now) { KN.on = true; KN.at = now; KN.k = KN.held = KN.want = ''; }
export function dropKnife() { KN.on = false; KN.k = KN.held = KN.want = ''; }
export function nextKnife(now) { SET.knife = (SET.knife + 1) % KNIFE.kinds.length; save(); takeKnife(now); }
export const holdBlow = (k, now) => { KN.held = KN.want = k; KN.wantAt = now; }, letBlow = k => { if (!k || KN.held === k) KN.held = ''; };   // a button of the mouse down, up
/* every frame: free — the hands may strike now. swing(k) as a blow begins, land(k) as the blade arrives */
export function knifeTick(now, free, swing, land) {
  if (!KN.on) return;
  if (KN.k) {
    const B = KNIFE[KN.k];
    if (!KN.landed && now - KN.t >= B.hitMs) { KN.landed = true; if (free) land(KN.k); }
    if (now - KN.t >= B.gapMs) KN.k = '';
  }
  const next = KN.held || (now - KN.wantAt < KEEP ? KN.want : '');
  if (!KN.k && next && free && now - KN.at >= DRAW) { KN.k = next; KN.want = ''; KN.t = now; KN.landed = false; if (KN.k === 'slash') KN.side ^= 1; swing(KN.k); }
}
export const knifeView = now => (KN.on ? { kind: SET.knife, t: (now - KN.at) / 1000, k: KN.k, side: KN.side, ms: now - KN.t } : null);

/* the others: r — a player of mp.js, f — the flags of his row now */
export function seenBlow(r, heavy, now) {
  r.knK = heavy ? 'stab' : 'slash'; r.knSide = heavy ? 0 : (r.knSide || 0) ^ 1;
  r.knT = now - KNIFE[r.knK].hitMs * 0.4;   // the word comes as the blade arrives: his arm starts in the middle of the swing
}
export function knifeSeen(r, f, now) {
  const kind = knifeOf(f || 0); if (kind < 0) { r.knAt = 0; return null; }
  if (!r.knAt) r.knAt = now;
  const v = r.knView || (r.knView = {}), ms = now - (r.knT || -1e9), k = r.knK && ms < KNIFE[r.knK].gapMs ? r.knK : '';
  v.kind = kind; v.t = (now - r.knAt) / 1000; v.k = k; v.side = r.knSide || 0; v.ms = ms;
  return v;
}
