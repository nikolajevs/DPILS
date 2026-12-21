import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createHistory } from '../server/ac-history.mjs';
import { createGame } from '../server/game.mjs';
import { makePhysics } from '../server/physics.mjs';
import { idOf } from '../server/leaderboard.mjs';

let t = 500000;
const now = () => t;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dac-history-'));
const file = path.join(dir,'dac.json');
const ground = () => 0, buildingAt = () => null;
const world = { ground, buildingAt, walkable: () => true, ...makePhysics(buildingAt,ground) };
const pilot = 'a'.repeat(32), target = 'b'.repeat(32);
const accounts = { byKey:key => ({ name:key === pilot ? 'Pilot' : 'Target' }) };
const history = createHistory(file,now);
const games = [1,2].map(id=>createGame({ id, world, accounts, history, dac:true, now, area:{cx:0,cz:0} }));
function join(game,key,z) {
  const out = [];
  const h = game.attach({ send:s=>out.push(JSON.parse(s)),close(){} });
  let seq=0;
  const send = m=>h.message(JSON.stringify({seq:++seq,...m}));
  send({t:'join',dac:1,key,name:accounts.byKey(key).name,x:0,z,yaw:0});
  send({t:'state',x:0,y:1.7,z,yaw:0,pitch:0});
  return { h, send, out, p:h.player };
}
try {
  const [game,other] = games;
  const a = join(game,pilot,0), b = join(game,target,-8);
  t += 3000;
  a.p.dac.flag('speed', t);
  for (let i=0;i<10 && b.p.alive;i++) {
    a.send({t:'shoot', w:0, aim:[0,-0.06,-0.9982]});
    t += 150; game.stepBullets();
  }
  assert.ok(b.out.some(m=>m.t==='reportReady'));
  b.send({t:'report'});
  assert.equal(b.out.at(-1).result,'ok');
  b.send({t:'report'});
  assert.equal(b.out.at(-1).result,'expired');
  const review = game.dacReport(a.p.id,false,true);
  assert.equal(review.other.at(-1)[6],'death');
  assert.equal(review.frames.at(-1)[6],'kill');
  assert.equal(a.p.dac.score,5);
  history.capture(a.p,b.p,1,'test');
  assert.equal(history.report(b.p.dac),'duplicate');
  b.h.close(); a.h.close(); t+=86400000;
  const back = join(other,pilot,0);
  assert.equal(back.p.dac.score,5);
  assert.equal(other.dacReport().rows[0].reports,1);
  assert.ok(other.dacReport(back.p.id,false,true).other.length);
  assert.equal(game.dacReport().rows.length,0);
  back.h.close(); history.save();
  assert.ok(!fs.readFileSync(file,'utf8').includes(pilot));
  const disk = createHistory(file,now);
  const row = disk.rows(2)[0];
  assert.ok(row.offline && row.score===5 && row.reports===1);
  assert.equal(disk.clip(2,row.id).attacker,'Pilot');
  disk.remove(idOf(target));
  assert.equal(disk.rows(2)[0].reports,0);
  assert.equal(disk.rows(2)[0].clip,false);
  t+=15*86400000; disk.save();
  assert.equal(createHistory(file,now).rows(2).length,0);
  console.log('DAC history, two-player evidence, reports, removal, retention and server change passed');
} finally {
  for (const game of games) game.stop();
  fs.rmSync(dir,{recursive:true,force:true});
}
