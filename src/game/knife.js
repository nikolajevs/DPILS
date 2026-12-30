import { KNIVES, W_KNIFE, isKnife } from '../../server/combat.mjs';

/* ---------- the knife in the hand ----------
   A knife (KNIVES of combat.mjs) is a weapon like the guns: it lies in a slot or in the pack, and MP.weapon is its index
   while it is in the hand. The left button slashes, the right one stabs, a held one goes on. Here is the player's own
   hand: when a blow may begin, when the blade arrives (the page tells the server then: server/melee.mjs judges) and the
   pose for the arms (viewmodel.js) and for the figure in the glass; and the same for the hand of another player, from
   the weapon of the snapshot and the 'knife' messages. mp.js holds the keys, the panel and the sounds. w: the index. */
const KN = { at: 0, k: '', side: 1, t: 0, landed: false, held: '', want: '', wantAt: 0 };
const DRAW = 180, KEEP = 260;   // ms until the first blow after it is taken; how long a click made too early is remembered
export function takeKnife(now) { KN.at = now; KN.k = KN.held = KN.want = ''; }
export const holdBlow = (k, now) => { KN.held = KN.want = k; KN.wantAt = now; }, letBlow = k => { if (KN.held === k) KN.held = ''; };   // a button of the mouse down, up
/* every frame: free — the hands may strike now. swing(k) as a blow begins, land(k) as the blade arrives */
export function knifeTick(w, now, free, swing, land) {
  const A = KNIVES[w - W_KNIFE];
  if (KN.k) {
    if (!KN.landed && now - KN.t >= A[KN.k].hitMs) { KN.landed = true; if (free) land(KN.k); }
    if (now - KN.t >= A[KN.k].gapMs) KN.k = '';
  }
  const next = KN.held || (now - KN.wantAt < KEEP ? KN.want : '');
  if (!KN.k && next && free && now - KN.at >= DRAW) { KN.k = next; KN.want = ''; KN.t = now; KN.landed = false; if (KN.k === 'slash') KN.side ^= 1; swing(KN.k); }
}
export const knifeView = (w, now) => (isKnife(w) ? { kind: w - W_KNIFE, t: (now - KN.at) / 1000, k: KN.k, side: KN.side, ms: now - KN.t } : null);

/* the others: r — a player of mp.js, w — the weapon of his blow, of his row now */
export function seenBlow(r, w, heavy, now) {
  r.knK = heavy ? 'stab' : 'slash'; r.knSide = heavy ? 0 : (r.knSide || 0) ^ 1;
  r.knT = now - KNIVES[w - W_KNIFE][r.knK].hitMs * 0.4;   // the word comes as the blade arrives: his arm starts in the middle of the swing
}
export function knifeSeen(r, w, now) {
  if (r.knW !== w) { r.knW = w; r.knAt = now; }
  if (!isKnife(w)) return null;
  const v = r.knView || (r.knView = {}), ms = now - (r.knT || -1e9), k = r.knK && ms < KNIVES[w - W_KNIFE][r.knK].gapMs ? r.knK : '';
  v.kind = w - W_KNIFE; v.t = (now - r.knAt) / 1000; v.k = k; v.side = r.knSide || 0; v.ms = ms;
  return v;
}
