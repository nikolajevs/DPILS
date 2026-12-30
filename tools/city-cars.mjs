#!/usr/bin/env node
/* The places of the cars of the city → server/city-cars.json (server/city-cars.mjs says what for). Run with
   tools/warm.mjs of the whole city in this checkout: the places are sought in the built city (tools/city-cars-page.mjs).
     node tools/city-cars.mjs            find them and write the file (about a minute)
   After a change of the streets, the car parks, the fences or the ground: tools/city-cars-test.mjs (npm test) tells which
   of the places are no good any more. */
import { writeFileSync } from 'node:fs';

const warm = process.env.WARM || 'http://127.0.0.1:8771', stamp = Date.now();
const run = async code => { const { result, error } = await (await fetch(warm + '/__warm/eval', { method: 'POST', body: code })).json(); if (error) throw Error(error); return result; };
let r; do { r = await run(`import('/tools/city-cars-page.mjs?${stamp}').then(m => m.plan(8000))`); console.log(r.left, 'to look at,', r.cars.length ?? r.cars, 'cars', JSON.stringify(r.stat)); } while (r.left);
if (r.cars.length < 50) throw Error('Too few places');
writeFileSync(new URL('../server/city-cars.json', import.meta.url), '[\n' + r.cars.map(c => JSON.stringify(c)).join(',\n') + '\n]\n');
