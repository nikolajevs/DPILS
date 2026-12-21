// Local simulation only. Run with node tools/dac-load.mjs.
import { performance, monitorEventLoopDelay } from 'node:perf_hooks';
import { setTimeout as wait } from 'node:timers/promises';
import { loadWorld } from '../server/world.mjs';
import { createGame } from '../server/game.mjs';

const world = loadWorld(), clients = [];
const game = createGame({ world, dac: true, accounts: { byKey: name => ({ name }) } });
let bytes = 0, snaps = 0, corrections = 0;
const delay = monitorEventLoopDelay({ resolution: 10 });
try {
  for (let i = 0; i < 64; i++) {
    let x, z;
    for (let j = 0; j < 5000; j++) {
      x = -1487 + 18*(i%8) + Math.cos(j*2.4)*Math.sqrt(j);
      z = 1263 + 18*Math.floor(i/8) + Math.sin(j*2.4)*Math.sqrt(j);
      if (Array.from({ length: 17 }, (_,k) => x-1.6+k/5).every(px => world.walkable(px,z) && !world.buildingAt(px,z,world.ground(px,z)+1.2))) break;
      if (j === 4999) throw Error('No clear lane');
    }
    const handle = game.attach({ send(s) {
      bytes += Buffer.byteLength(s);
      if (s.startsWith('{"t":"snap"')) snaps++;
      if (s.startsWith('{"t":"correct"')) corrections++;
    }, close() {} });
    handle.message(JSON.stringify({ t:'join', dac:1, key:'Player'+i, name:'Player'+i, x,z,yaw:0 }));
    if (!handle.joined) throw Error('Join failed');
    clients.push({ handle, x, z, y:world.ground(x,z)+1.7, seq:0 });
  }
  bytes = 0; delay.enable();
  const start = performance.now();
  let ticks = 0;
  while (performance.now() - start < 10000) {
    for (const [i,c] of clients.entries()) {
      const yaw = i+ticks*0.1;
      c.handle.message(JSON.stringify({ t:'state', seq:++c.seq, x:c.x+Math.sin(yaw)*1.5, y:c.y, z:c.z, yaw, pitch:0 }));
      if (ticks % 20 === i % 20) c.handle.message(JSON.stringify({ t:'shoot', seq:++c.seq, w:0, aim:[-Math.sin(yaw),0,-Math.cos(yaw)] }));
    }
    ticks++;
    await wait(Math.max(0, start+ticks*50-performance.now()));
  }
  delay.disable();
  const seconds = (performance.now()-start)/1000;
  console.log({ players:clients.length, stateHz:ticks/seconds, snapshotsPerClientHz:snaps/64/seconds,
    outboundMBps:bytes/1e6/seconds, eventLoopP95ms:delay.percentile(95)/1e6, corrections });
} finally { game.stop(); }
