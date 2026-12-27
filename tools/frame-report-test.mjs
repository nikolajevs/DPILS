// src/game/frame-report.mjs: the ticks of the screen, the shares of the frames, the parts and the long frames of a record.
import assert from 'node:assert/strict';
import { EVENTS, report, tickOf } from '../src/game/frame-report.mjs';

assert.ok(Math.abs(tickOf([6.9, 7, 6.94, 6.9, 13.9, 6.95, 6.94]) - 1000 / 144) < 0.01, 'a screen of 144 Hz, one tick missed');
assert.ok(Math.abs(tickOf([16.6, 16.7, 16.7, 16.8, 16.6]) - 1000 / 60) < 0.01);
assert.equal(tickOf([]), 16.7, 'no ticks: a common screen');

const n = 1000, names = ['игра', 'дома', 'тени'], P = 3, tick = 1000 / 144, F = f => Float32Array.from({ length: n }, (_, i) => f(i));
const slow = i => i % 10 === 0, stall = 500;   // every tenth frame takes two ticks; one stands for 200 ms, 150 of them within the game
const cpu = F(i => (i === stall - 1 ? 150 : slow(i + 1) ? 8 : 5)), gap = F(i => (i === stall ? 200 : slow(i) ? 2 * tick : tick)); let t = 0;
const R = { tick, n, gap, cpu, page: F(() => 0.5), told: F(i => (i === stall ? 4 : 0.1)), calls: F(() => 400), tris: F(() => 2e6), at: F(i => (t += gap[i]) / 1000), ev: Uint8Array.from({ length: n }, (_, i) => (slow(i + 1) ? 1 : 0)), progs: Uint8Array.from({ length: n }, (_, i) => (i === stall - 1 ? 3 : 0)), sent: F(i => (i === stall - 1 ? 5e6 : 0)),
  parts: Float32Array.from({ length: n * P }, (_, k) => { const i = Math.floor(k / P), p = k % P; return p === 0 ? 1 : p === 1 ? cpu[i] - 2 : 1; }), names, sumCalls: [0, 300 * n, 100 * n], sumTris: [0, 1.5e6 * n, 0.5e6 * n], gpu: [0, 5 * 250, 1 * 250], cards: 250, card: Array.from({ length: 700 }, (_, i) => (i % 5 ? 6 : 8)), long: [{ at: R0(), ms: 190, text: 'onmessage 40 мс' }], junk: [3.9, 1], probe: [8.2, 1.7], head: ['карта · место', 'Путь', '', 'F3'] };
function R0() { return (stall * tick + stall / 10 * tick) / 1000; }
const text = report(R), has = (re, why) => assert.match(text, re, why + '\n' + text);
has(/^DPILS · запись боя\nкарта · место\n1000 кадров за/, 'what it is and where');
has(/экран 144 Гц, такт 6\.9 мс/, 'the screen');
has(/за 1 такт 90 %, за 2 — 10 %, дольше — 0 %/, 'how many frames came in time');
has(/дольше 50 мс: 1 · худший 200 мс/, 'the worst');
has(/не уложился в такт в 10 % кадров/, 'the processor too late for the tick');
has(/не уложилась в такт в 20 % кадров/, 'the card too late for the tick');
has(/^дома: 3\.\d\d · 5\.00 · 300 · 1500$/m, 'a part: processor, card, calls, triangles');
has(new RegExp(`${EVENTS[0]}: \\d+\\.\\d в секунду, кадр процессора дольше на 3\\.0 мс`), 'what happens in some frames, and what it costs');
has(/^сборка мусора: 0\.3 в секунду$/m, 'how often garbage is collected');
has(/^4\.0 с: 200 мс, из них игра 155, вне игры 46 \(видеокарта, браузер или система\) · дома \+145, сообщения сервера 4\.0 · карта солнца рядом, собрано шейдеров 3, на видеокарту 5 МБ, сборка мусора, onmessage 40 мс$/m, 'the long frame and why');
assert.match(report({ ...R, card: [], cards: 0, probe: null, long: [], junk: [], gap: F(() => tick) }), /Видеокарта: браузер не говорит её время[^]*Долгих кадров не было/, 'a browser without timers, a smooth record');
console.log('frame report: ok');
