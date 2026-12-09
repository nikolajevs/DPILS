import * as THREE from 'three';
import { LITE } from '../render/device.js';

const $ = id => document.getElementById(id);
const C = window.CITY;
const progress = $('progress');
if (!C || !THREE) { progress.textContent = 'Не удалось загрузить ' + (!THREE ? 'графическую библиотеку (нужен интернет).' : 'данные города (файл citydata.js должен лежать рядом со страницей).'); throw new Error('the city cannot be built'); }
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const NAMES = C.names, HX = C.hx, HY = C.hy;
/* building tile, tree tile (m), water level. The detail of the houses (and the small houses) shows by building tiles
   within GFX.det of the eye (updateLod, src/render/post.js): a touch screen and the built-in Intel graphics (LITE,
   src/render/device.js) take tiles of 400 m, so at «низкая» they draw the detail of about a quarter of the area a tile
   of 800 m put up, and cull the houses behind the eye finer. */
const TILE = LITE ? 400 : 800, TTILE = 500, WL = -1.7;

export { $, C, HX, HY, NAMES, TILE, TTILE, WL, progress, reduceMotion };
