import * as THREE from 'three';
import { STATE } from './core/state.js';
import { PHASE, loading } from './ui/loading.js';
import { warmHud } from './ui/warm-hud.js';
import { SB } from './landmarks/schools.js';
import { SHV } from './landmarks/shops.js';
// every module, latest first: a module is evaluated after the earlier ones it needs (see tools/check.js)
import { frame } from './game/loop.js';
import { PERF } from './game/perf.js';
import './game/mirror-self.js';
import { MP, enablePlay, loadModels, modelSamples, prepareUi, warmSamples } from './game/mp.js';
import { wearSoon } from './game/wardrobe.js';
import { soundsSoon } from './game/sfx.js';
import { carSoon } from './game/vehicles.js';
import { askPics, makePics } from './game/inv-icons.js';
import { stormMapSample, stormState } from './game/storm.js';
import './ui/start.js';
import { lobbyState, warmLobby } from './ui/lobby.js';
import { stashState } from './game/stash.js';
import { garageState } from './game/garage-view.js';
import './ui/team.js';
import { ambProbe, ambStatus } from './game/ambience.js';
import { statEvent, statsOf } from './game/stats.js';
import './game/input.js';
import './game/mobile.js';
import { padProbe } from './game/gamepad.js';
import './ui/auth.js';
import './ui/hud.js';
import './ui/map.js';
import { PP, askShaders, renderFrame, updateLod, warmUp } from './render/post.js';
import { captureProbes, probeState } from './render/cityprobe.js';
import { MIRROR_CITY } from './render/mirror-city.js';
import { MIRROR } from './render/mirror.js';
import { PUDDLES } from './render/puddles.js';
import { STREET } from './render/street-mirror.js';
import { TURNS } from './core/turns.mjs';
import { RAIN_COVER } from './render/rain-cover.js';
import { STATIC_WORLD, freezeWorld } from './render/static-world.js';
import { finishFirstDraw, inBatches, shortLine } from './render/programs.js';
import { BATCH, TERRAIN_MARGIN, batchStatic } from './render/batch.js';
import { STILL, coverStill } from './render/culling.js';
import { SUN_MAPS } from './render/sun-cascades.js';
import { OCC, openOcclusion } from './render/occlusion.js';
import { ORDER } from './render/order.js';
import { KEPT } from './render/kept.js';
import { PACE } from './render/gputime.js';
import { UNITS } from './render/units.js';
import { UPLOADS } from './render/uploads.js';
import { RELEASE, releaseCanvases, sendGeometry } from './render/release.js';
import { SHRINK, shrinkCanvases } from './render/shrink.js';
import { PACK } from './render/pack.js';
import { vram } from './render/vram.js';
import { PACK_CITY, askPack, packCity } from './render/pack-city.js';
import { cutEarly, cutting, splitBigMeshes } from './render/chunks.js';
import { GFX, QUALITY, TIMES, applyGfx, dayInfo, gfxState, relight, setCycle, setGfx, setQuality, setTime } from './render/lighting.js';
import { P } from './game/player.js';
import './ui/places.mjs';
import { TX, buildTransit, setClock, startRoutes } from './transit/transit.js';
import { LIDAR_STATS, buildTrees, treeShapes } from './world/trees.js';
import { GRASS, askGrass, buildGrass, firstMap } from './world/grass.js';
import { LITTER, buildLitter, litterFloors } from './world/litter.js';
import { PSTAT } from './landmarks/parking.js';
import { SER_STAT } from './buildings/series.js';
import { GUB_STAT } from './landmarks/gubisce.js';
import { buildFortress } from './fortress/build.js';
import './fortress/monuments.js';
import './fortress/arsenals.js';
import './fortress/gates.js';
import './fortress/ground.js';
import './fortress/textures.js';
import { fortGround } from './fortress/ground-height.js';
import './fortress/index.js';
import { buildLamps } from './world/lamps.js';
import { buildBuildings, finishBuildings, planHalls } from './buildings/buildings.js';
import { LSTAT, buildLadders } from './buildings/ladders.js';
import { buildBenches } from './landmarks/bench.js';
import { postMeshes } from './world/street-posts.js';
import { LMM, buildLandmarks } from './landmarks/index.js';
import { initFlora, plantFlora } from './landmarks/flora.js';
import './landmarks/unity-square.js';
import './landmarks/air-bridge.js';
import './landmarks/junction.js';
import './landmarks/heat-plant.js';
import './landmarks/culture-palace.js';
import './landmarks/fuel.js';
import './landmarks/service.js';
import './landmarks/speedway.js';
import './landmarks/station.js';
import './landmarks/tv-tower.js';
import './landmarks/vesma.js';
import './landmarks/parades.js';
import './landmarks/valkas.js';
import './landmarks/saules.js';
import './landmarks/imantas.js';
import './landmarks/valdemara.js';
import './landmarks/lacplesa.js';
import './landmarks/rigas.js';
import './landmarks/renesanse.js';
import './landmarks/university.js';
import './landmarks/latgola.js';
import './landmarks/unity-house.js';
import './landmarks/helpers.js';
import './landmarks/tiles.js';
import { buildersDone } from './landmarks/core.js';
import './buildings/walls.js';
import './buildings/series.js';
import './world/tram-wires.js';
import './world/overpass.js';
import './world/bridge-vienibas.js';
import { buildLines } from './world/streets.js';
import { streetNames, streetsDone, streetsIn, streetsOut, streetsSettle } from './world/streets-ready.js';
import { askReady, takeReady } from './core/ready.js';
import { groundIn, groundOut, keepGround } from './world/ground-ready.js';
import { pack } from './core/ready-pack.mjs';
import { buildGround, groundDepth, startDepth, startGround } from './world/ground.js';
import { buildShore } from './world/shore.js';
import { COL, M_ASPH, M_BALLAST, M_DIRT, M_LAND, M_MARK, M_PAVE, M_STREAM, makeMaterials, matFac, matPlain, matRoof } from './world/data.js';
import { keepHouses } from './buildings/houses.mjs';
import { kitMaterials, matKit } from './buildings/kit-material.js';
import './world/palette.js';
import './render/materials.js';
import { askAtlases, askFacades, atlasesHere } from './render/atlases.js';
import './render/textures.js';
import { TERR, terrainH, terrainInit, walkLift } from './world/terrain.js';
import { GPU, U, camera, renderer, scene } from './render/renderer.js';
import { boundSphere } from './core/bounds.js';
import { GB } from './core/geometry.js';
import { closeHelpers, openHelpers } from './core/helpers.js';
import { SPENT, due, pause, rest } from './core/pause.js';
import './core/util.js';
import { TOUCH } from './render/device.js';
import { $, C } from './core/env.js';
import { glassState } from './game/glass.js';
import { invSample } from './game/inventory.js';

/* ---------- build everything ----------
   Each step gets a share of the loading bar by its weight: about how many milliseconds it takes on a reference
   machine (the bar is timed by them, scaled to how fast this machine runs the steps). Measured 2026-11-18 on one
   laptop with both of its GPUs (RTX 3050 and Intel UHD: 25 and 35 s of building), the shares of the two averaged; the
   shaders and lobby are given more than a second visit takes, when the browser has them compiled already (updated
   for the first draw of the models and the separate lobby context on the RTX 3050, 2026-12-13). 2026-12-22: with the
   ground, the routes and most of the shaders worked out beside the build the steps that grew shorter were scaled by what
   they took before and after on one cloud machine (no video card there); 2026-12-30: the panels of a fight went into the lobby's (1.9 s). Re-measure when a step changes much: a step heavier than its weight slows the bar down, a lighter one leaves it behind. */
const W = { materials: 2800, ground: 600, lines: 1600, houses: 1300, blocks: 300, landmarks: 4500, fortress: 1700, trees: 3500, flora: 500, transit: 1500, split: 1200, probes: 2500, models: 1500, shaders: 4000, frame: 5000, lobby: 4000, ...(TOUCH && { pack: 2500 }) };
/* The total of the bar is the sum of W, and a step names its weight by its key (with the part of it that it takes: the
   houses go in parts that add up to one), so the steps and the total cannot part ways. A step without a weight, or a
   weight that no step took by the end, would make the bar stand or jump at the end: both are told in the console. */
const WSUM = Object.values(W).reduce((a, b) => a + b, 0), wLeft = new Set(Object.keys(W));
let wDone = 0;
/* A page opened by the tools that look at the city without a screen (tools/quick.mjs) carries window.__tool; a player's
   has none, and loads as if this were not here. crop (src/boot.js): the data cut to the places looked at; lean: without
   what no view of a place shows (the players and the guns, the pictures of the inventory, the lobby); look: the camera
   put at its first view before the shaders are asked for; sees(object): whether that view can need its shaders. */
const TOOL = window.__tool || {};
loading.aside = () => SPENT.ms;
const step = (key, text, share = 1, reported = false) => {
  if (!(key in W)) console.error(`loading bar: the step «${key}» has no weight in W (src/main.js)`);
  const w = (W[key] || 0) * share, [a, b] = PHASE.build, f0 = a + (b - a) * Math.min(1, wDone / WSUM); wDone += w; wLeft.delete(key);
  return loading.step(text, f0, a + (b - a) * Math.min(1, wDone / WSUM), w, reported);
};
(async () => {
  try {
    const before = new Set(scene.children);   // the lights, the sky and the pools of the game: not the city (src/render/batch.js)
    /* The helpers beside the page (src/core/helpers.js), and the parts of the city that come finished, if the site has them
       (src/core/ready.js): asked for before the hundred megabytes of the models. A helper unpacks them while the page
       paints the textures and plans the houses, which do not stand on the ground, and the heights come after that. Where
       there is no such file they come first: the helpers cut the ground to them meanwhile (src/world/ground-jobs.js) */
    openHelpers(); askReady('streets', streetNames); const groundLast = askReady('ground') || !!TOOL.ready;
    askFacades();   // a job of the helper that has the streets, or of one with nothing to do: the ground is needed first
    // the players and the guns of the game: their files come while the city is built (src/game/mp.js loadModels)
    let modelsF = 0, modelsStep = false;
    const models = TOOL.lean ? Promise.resolve() : loadModels(f => { modelsF = f; if (modelsStep) loading.part(f); });
    initFlora();   // the flowers of the parks: with the models, whose packer (src/render/pack.js) stops when nothing comes for a while
    // the lobby has a context of its own (src/ui/lobby.js): made ready beside the build once those files are here; on a
    // phone after it, when the arrays of the city are let go
    if (!TOOL.lean) models.then(askPics);
    let stage = null;
    const lobby = () => (stage ||= (async () => { prepareUi(); await warmLobby(); })().catch(e => console.error(e)));
    if (!TOUCH && !TOOL.lean) models.then(lobby);
    const did = part => loading.did(part);   // the parts of the steps, for the report of a phone
    const cutGround = async () => {
      const laid = await takeReady('ground', async v => { did('ждал файл'); const made = groundIn(v); await terrainInit(made.heights); await startGround(made); });
      if (!laid) { const kept = TOOL.ready ? keepGround() : null; await terrainInit(null, kept); await startGround(null, kept); }
      did('рельеф'); return laid;
    };
    await step('materials', 'Рисую фасады и крыши…'); let groundLaid = groundLast ? null : await cutGround();
    await makeMaterials(); await kitMaterials(); STATE.goldGB = new GB(false); did('материалы'); await rest();
    setCycle(); did('небо и свет'); await rest();
    await treeShapes(); did('деревья'); sendGeometry(new THREE.PlaneGeometry());   // what draws while the city is built draws for the first time now, before a line of shaders stands there
    applyGfx(true); await rest();   // the level and the player's own choices (src/render/lighting.js): the city is compiled with its shadows
    /* The shaders of what is drawn so far, compiled while the rest is built. The video card has little to do till the
       streets lie, and is behind from then on: so the players and the guns are asked for as soon as they are here, and on a
       phone the longest programs of all, of the houses and the streets, before the first of them stands. */
    const samples = () => (TOOL.lean ? [] : modelSamples()), ask = roots => askShaders(before, loading.frame, roots), shaders = () => ask([scene, ...samples()]);
    shaders(); models.then(() => ask(samples()));
    if (TOUCH) ask([inBatches([matFac, STATE.matSer, matRoof, matKit, matPlain, M_ASPH, M_PAVE, M_LAND, M_DIRT, M_MARK, M_STREAM, M_BALLAST])]);
    did('шейдеры'); await planHalls(); did('планы магазинов');
    await step('ground', 'Заливаю Даугаву и озёра…'); if (groundLast) groundLaid = await cutGround(); await buildGround(); did('земля');
    await TOOL.ready?.('ground', groundLaid, () => pack(groundOut())); askAtlases(); shaders();   // ready: tools/ready.mjs
    await step('lines', 'Прокладываю улицы, тротуары и рельсы…'); const laid = await takeReady('streets', streetsIn); if (!laid) { await buildLines(); streetsSettle(); }
    await TOOL.ready?.('streets', laid, () => pack(streetsOut())); streetsDone(); shaders();
    startRoutes();   // the routes of the buses and trams on the streets laid now, found beside the page (src/transit/transit.js)
    const N = C.b.length;
    for (let i = 0; i < N; i += 4000) { const j = Math.min(N, i + 4000); await step('houses', 'Строю дома: ' + j.toLocaleString('ru') + ' из ' + N.toLocaleString('ru') + '…', (j - i) / N); await buildBuildings(i, j); }
    await step('blocks', 'Собираю кварталы…'); finishBuildings(); shrinkCanvases(scene); shaders();   // a touch screen: the big canvases of the city at half their size (src/render/shrink.js), after each step that draws them
    await step('landmarks', 'Строю Дом Единства, «Латголу», университет и школы…'); await buildLandmarks(); shrinkCanvases(scene); shaders();
    await step('fortress', 'Насыпаю валы и копаю рвы крепости…'); await buildFortress(); did('сетки');
    await buildShore();   // the Daugava shore: shoal, reeds, boulders and the fortress promenade (src/world/shore.js)
    buildBenches(); postMeshes(LMM);   // the signs, lamps and poles a car knocks down (src/world/street-posts.js)
    did('берег'); buildersDone(true);   // the walls of the landmarks are meshes now
    await startDepth(); did('глубина');   // the depth grids under the ground layers, now that all of them are drawn: how deep, worked out beside the page (src/world/ground.js)
    litterFloors(); shaders(); cutEarly(scene);   // from here on nothing is added to the ground, the streets and the landmarks: the helpers cut them into tiles
    keepHouses(400);   // the lamps ask for the rooms of every house near them, once each
    did('комнаты'); await rest(); await buildLamps(); did('фонари'); relight(); shaders(); did('свет фонарей');
    await buildLadders();   // the fire ladders up to the roofs, once every wall, fence and lamp they must keep clear of stands
    await step('trees', 'Сажаю деревья…'); await buildTrees(); shaders();
    await step('flora', 'Сажаю цветы в парках…'); await plantFlora();   // their files were asked for with the models
    await step('transit', 'Выпускаю трамваи и автобусы на линии…'); await buildTransit();
    did('маршруты и машины'); await groundDepth(() => { if (!cutting()) closeHelpers(); }); did('глубина'); shaders();   // their copies of the heights (75 MB each) go before the grids come, if they are done
    buildersDone(); COL.trim();   // what only the building of the city needed (docs/graphics.md «Память»)
    await step('split', 'Делю землю и улицы на участки…'); await splitBigMeshes(scene); did('нарезка'); closeHelpers();   // the meshes over the whole city, cut into tiles that can be culled (src/render/chunks.js)
    shortLine(true); await batchStatic(before); shortLine(false); loading.within('из неё отправка на видеокарту', BATCH.send); did('сборка');   // the still pieces of one material drawn by one call each (src/render/batch.js)
    coverStill(before);   // what stands still outside the batches: drawn when some of it is in view (src/render/culling.js)
    if (TERR.on) {   // what is left is culled by its sphere, which knows nothing of the lift of the terrain
      const ms = []; scene.traverse(o => { if (o.isMesh && o.frustumCulled && o.geometry && o.layers.mask && !Object.hasOwn(o, 'intersectsFrustum')) ms.push(o); });
      for (const o of ms) { if (due()) await pause(); const g = o.geometry; if (!g.boundingSphere) boundSphere(g); if (g.boundingSphere && !g.userData.terrGrown) { g.boundingSphere.radius += TERRAIN_MARGIN; g.userData.terrGrown = true; } }
    }
    buildGrass(); buildLitter();   // the blades around the eye (src/world/grass.js); what lies on the ground (src/world/litter.js)
    if (TOUCH) askPack();   // the programs of packCity below
    openOcclusion(); shaders();   // from now on the houses hide what is behind them (src/render/occlusion.js)
    // the players and the guns join the scene for the warm-up: the game starts with them ready (a minute at most for slow files)
    await step('models', 'Одеваю игроков и раздаю оружие…', 1, true); modelsStep = true; loading.part(modelsF);
    await Promise.race([models, new Promise(r => setTimeout(r, 60000))]); modelsStep = false; await warmSamples(true);
    // the shaders of every material, a few at a time, compiled beside the page (src/render/programs.js) before anything
    // draws the city: the cubes of the reflections, then the first frame (shadow map, environment, post-processing)
    shrinkCanvases(scene);   // a touch screen: the big canvases of the city at half their size, before they are uploaded (src/render/shrink.js)
    if (TOOL.look) { TOOL.look({ P, STATE, camera, scene, terrainH }); updateLod(); }
    await step('shaders', 'Готовлю шейдеры…', 1, true); if (!TOOL.sees) askGrass(); await warmUp(f => loading.part(f), loading.frame, TOOL.sees); firstMap();
    // the pictures of the inventory (src/game/inv-icons.js): shot 5 s into the fight, they compiled ~25 programs there and
    // stopped it for a second and a half
    if (!TOOL.lean) await makePics();
    await atlasesHere();   // painted by a helper (src/render/atlases.js)
    if (TOUCH) { await step('pack', 'Сжимаю картинки города…'); await packCity(true); loading.within('ждал шейдер', PACK_CITY.wait); loading.within('отправлял картинки', PACK_CITY.send); did('всё сжатие'); }   // a phone packs them before the first frame sends them all (src/render/pack-city.js)
    await step('probes', 'Снимаю отражения города…'); await captureProbes();   // the city cubes for water and glass, once per time of day
    await step('frame', 'Рисую первый кадр…'); frame(performance.now(), false);
    await warmSamples(false);
    await finishFirstDraw(loading.frame);
    freezeWorld();   // the built city keeps its matrices: three stops recomputing ~6600 of them every frame (src/render/static-world.js)
    await packCity();   // the video card packs the pictures of the city into a quarter of their size (src/render/pack-city.js)
    releaseCanvases();   // the pixels of the big canvases go now that the video card has them (src/render/release.js)
    requestAnimationFrame(frame);
    // the lobby opens only now (src/ui/start.js): its stage and the chosen figure made ready first, so it opens at once
    // (src/ui/lobby.js warmLobby; 15 s at most — a lobby that cannot come keeps its silhouette, the game goes on)
    await step('lobby', 'Готовлю лобби…');
    if (!TOOL.lean) { await warmHud(loading.frame, { mpInv: invSample, stormMap: stormMapSample }); loading.did('панели боя'); }   // the panels of a fight painted once under this screen (src/ui/warm-hud.js)
    if (!TOOL.lean) await Promise.race([lobby(), new Promise(r => setTimeout(r, 15000))]);
    if (wLeft.size) console.error(`loading bar: weights in W (src/main.js) that no step took: ${[...wLeft].join(', ')}`);
    await loading.done();
    if (document.body.classList.contains('mp')) $('view').classList.add('shown');   // the city fades in only in a fight; src/ui/startfx.js owns the rule
    enablePlay(); if (!TOOL.lean) { if (!TOUCH) { soundsSoon(); carSoon(); } wearSoon(); }
    window.__city = { turns: TURNS, glass: glassState, gamepad: padProbe, GRASS, litter: LITTER, OCC, ORDER, KEPT, PACE, UNITS, UPLOADS, STILL, SUN_MAPS, PERF, ambProbe, ambStatus, statEvent, statsOf, MP, STATE, storm: stormState, SB, SHV, TX, treeStats: LIDAR_STATS, parking: PSTAT, series: SER_STAT, gubisce: GUB_STAT, setClock, P, setTime, setCycle, dayInfo, showTime: t => (/^h/i.test(String(t)) ? setCycle(+String(t).slice(1) / 24, Infinity) : setTime(+t)), fortGround, walkLift, terrainH, setNight: on => setTime(on ? 2 : 0), setQuality, GFX, gfx: gfxState, setGfx, scene, renderer, camera, renderFrame, U, PP, TIMES, QUALITY, GPU, probeState, mirror: MIRROR, street: STREET, puddles: PUDDLES, mirrorCity: MIRROR_CITY, staticWorld: STATIC_WORLD, batch: BATCH, release: RELEASE, shrink: SHRINK, pack: PACK, packCity: PACK_CITY, vram, lobby: lobbyState, stash: stashState, garage: garageState, ladders: LSTAT, rainCover: RAIN_COVER };
  } catch (e) { console.error(e); loading.fail('Ошибка при сборке города: ' + e.message); }
})();
