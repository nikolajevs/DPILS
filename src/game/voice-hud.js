/* The radio line of the fight's HUD (#mpVoice, src/game/voice.js): the key, what the radio is doing — who hears, or why
   nobody does — and who is speaking now. On a phone the key is the button with the microphone (mobile.js). */
import { $ } from '../core/env.js';
import { STATE } from '../core/state.js';
import { onChange } from './settings.js';
import { ctl } from './pad-hint.js';
import { openHush } from './hush.js';
import { HEAR } from '../../server/voice.mjs';

const some = names => names.slice(0, 3).join(', ') + (names.length > 3 ? ' и ещё ' + (names.length - 3) : '');
const hold = () => (STATE.touch ? 'кнопку с микрофоном' : ctl('voice'));
const SAY = {
  ask: () => 'Разрешите игре микрофон' + (STATE.touch ? '' : ' (Esc отпустит мышь)'),
  ready: () => 'Микрофон включён: держите ' + hold() + ' и говорите',
  wait: () => 'Соединяю…',
  air: names => (names.length ? 'В эфире, слышит команда: ' + some(names) : `Слышно только рядом, до ${HEAR} м: своей команды в бою нет`),
  mute: () => 'Голос для вас закрыт администратором',
  denied: () => 'Микрофон запрещён: разрешите его этому сайту в настройках браузера',
  none: () => 'Микрофон не найден',
  busy: () => 'Микрофон занят: закройте звонок или другую программу',
  unsupported: () => 'Этот браузер не даёт игре микрофон: обновите его или откройте игру в Chrome',
};
const BAD = ['mute', 'denied', 'none', 'busy', 'unsupported'], STAYS = ['ask', 'wait', 'air', 'mute'];   // STAYS: as long as it lasts; the rest goes by itself
let timer = 0;

// the state of the radio and the names of the team that hears
function showRadio(state, names = []) {
  const box = $('mpVoice'), msg = $('mpVoiceMsg'); clearTimeout(timer);
  box.dataset.talk = state === 'air' ? '1' : '0'; box.dataset.bad = BAD.includes(state) ? '1' : '0';
  msg.textContent = SAY[state] ? SAY[state](names) : '';
  if (SAY[state] && !STAYS.includes(state)) timer = setTimeout(() => { msg.textContent = ''; }, 6000);
}
function showSpeakers(names) { $('mpVoiceList').textContent = some(names); }

const voiceKey = () => { $('mpVoiceKey').textContent = ctl('voice') + ' — рация'; };
voiceKey(); onChange(voiceKey);
$('mpVoiceList').onclick = openHush;   // a phone only: with a mouse the line takes no clicks (style.css)

export { showRadio, showSpeakers, voiceKey };
