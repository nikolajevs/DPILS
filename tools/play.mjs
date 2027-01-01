#!/usr/bin/env node
/* The game played and measured on this machine, by itself: the page of the site in the Chrome installed here, in a window, at the rate of
   the screen, on its own video card; an own server with 63 bots; the autopilot runs, fights, dies and drives with the keys and the mouse
   (tools/pilot.mjs). No scene stands still. Afterwards a report: the frames, the processor, the video card, the late frames and what was
   going on in them, set against the run before.

   Run: node tools/play.mjs                     run, fight, drive, night: 20 s each, the beginning of every event, three deaths; five minutes with the load
        node tools/play.mjs fight drive --sec=60
        node tools/play.mjs --list              the scenes
     --sec=20        so many seconds of each scene (the events take their own time)
     --gfx=max       the sliders of the graphics at their ends, or '{"far":5000}' (src/render/lighting.js KNOBS); without it the choice of the page
     --hidden        Chrome without a window, when somebody works at the machine: the same card, but the way to the screen is not in the numbers
     --src           the sources instead of the built page; the built one is made anew when something has changed since
     --root=<dir>    another worktree (as it is built, or with --src), to hold this one against it
     --against=<run> the run to compare with (a folder of bench-runs or a part of its name); without it the last one of the same kind; --against=no: none
     --cold          Chrome with an empty profile and shaders the driver has never seen: as a new player, or after a new version. The load is longer
     --late=25       ms of a frame that is listed as late
     --trace         a trace of Chrome of each scene (chrome://tracing) and what in it took longer than 20 ms: whose the frames «вне игры» are; it slows the game a little
     --no-f4         without the record of the game itself (its parts of the frame)
     --note=<words>  said in the report and in the name of the folder
   The runs lie in .claude/bench-runs of the main folder, outside of git and of the worktrees: report.md, run.json (every frame), the F4 text and a
   picture of each scene. One run at a time: two would share the card. */
import { execFile, execFileSync, spawn } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { SCENES } from './pilot.mjs';
import { against, causes, heavy, moments, summary } from './pilot-stats.mjs';

const HERE = path.resolve(import.meta.dirname, '..'), argv = process.argv.slice(2), opt = Object.fromEntries(argv.filter(a => a.startsWith('--')).map(a => { const [k, ...v] = a.slice(2).split('='); return [k, v.length ? v.join('=') : true]; })), die = why => { console.error(why); process.exit(1); };
const KNOWN = ['sec', 'gfx', 'hidden', 'src', 'root', 'against', 'cold', 'late', 'trace', 'no-f4', 'note', 'list', 'port']; for (const k of Object.keys(opt)) if (!KNOWN.includes(k)) die(`--${k}? Есть: ${KNOWN.map(k => '--' + k).join(' ')}`);
if (opt.list) { for (const [k, s] of Object.entries(SCENES)) console.log(k.padEnd(8) + s.title); process.exit(0); }
const names = argv.filter(a => !a.startsWith('--')), scenes = names.length ? names : ['run', 'fight', 'drive', 'night', 'events', 'death']; for (const s of scenes) if (!SCENES[s]) die(`Нет сцены «${s}». Есть: ${Object.keys(SCENES).join(', ')}`);
const ROOT = path.resolve(opt.root || HERE), SEC = Math.min(170, +opt.sec || 20), LATE = +opt.late || 25, PORT = +opt.port || 8781;
const GFX = opt.gfx === 'max' ? '{"far":5000,"det":900,"tree":400,"grass":36}' : opt.gfx && opt.gfx !== true ? opt.gfx : ''; if (GFX) try { JSON.parse(GFX); } catch (e) { die('--gfx: max или JSON'); }
const git = (...a) => { try { return execFileSync('git', a, { cwd: ROOT, encoding: 'utf8' }).trim(); } catch (e) { return ''; } };
const MAIN = path.join(path.dirname(path.resolve(ROOT, git('rev-parse', '--git-common-dir') || '.git')), '.claude'), RUNS = process.env.BENCH_RUNS || path.join(MAIN, 'bench-runs'), PROFILE = path.join(MAIN, opt.cold ? 'bench-chrome-cold' : 'bench-chrome');
const sleep = ms => new Promise(r => setTimeout(r, ms)), out = (file, args) => new Promise(r => execFile(file, args, { encoding: 'utf8', windowsHide: true, timeout: 20000 }, (e, o) => r(e ? '' : o)));

/* ---------- the machine: what would spoil the numbers ---------- */
const busy = await new Promise(r => { const s = net.connect(PORT, '127.0.0.1', () => { s.destroy(); r(true); }); s.on('error', () => r(false)); }); if (busy) die(`Порт ${PORT} занят: идёт другой прогон или tools/bench.mjs. Два сразу поделят видеокарту, и оба числа неверны.`);
const warns = [], win = process.platform === 'win32', card = async () => (await out('nvidia-smi', ['--query-gpu=utilization.gpu', '--format=csv,noheader,nounits'])).split('\n').map(Number)[0] || 0;
const [plug, load] = await Promise.all([win ? out('powershell', ['-NoProfile', '-Command', '(Get-CimInstance Win32_Battery).BatteryStatus; (powercfg /getactivescheme)']) : '', card()]);
if (/^\s*1\b/.test(plug)) warns.push('ноутбук работает от батареи: частоты ниже, числа хуже настоящих');
/* The shader cache of the NVIDIA driver is a file that the card's process of Chrome maps and keeps in memory, as large as it has grown. On the
   machine where the game is made it had grown to 8 GB (every version of the shaders, every run with --cold): 6 GB of a laptop's 16 were gone before the
   city was built, and the paging file was read in the middle of the fight (2027-01-01) */
if (win) {
  const big = [process.env.LOCALAPPDATA, path.join(os.homedir(), 'AppData/LocalLow')].flatMap(d => { const c = path.join(d || '', 'NVIDIA/DXCache'); try { return readdirSync(c).map(f => statSync(path.join(c, f)).size); } catch (e) { return []; } }).reduce((m, v) => Math.max(m, v), 0) / 2 ** 30;
  if (big > 2) warns.push(`кэш шейдеров NVIDIA вырос до ${big.toFixed(0)} ГБ, Chrome держит его в памяти, и рывков больше, чем у игроков (docs/tools-and-sources.md)`);
}
if (os.freemem() < 9 * 2 ** 30) warns.push(`свободно всего ${(os.freemem() / 2 ** 30).toFixed(1)} ГБ памяти: игре со стендом нужно 8–9, дальше Windows читает файл подкачки`);
if (load > 40) warns.push(`видеокарта занята ещё до запуска (${load} %): рядом работает другая игра или программа`);

/* ---------- the page as on the site ---------- */
const DIST = !opt.src, page = path.join(ROOT, 'dist/index.html');
function newest(dir) { let t = 0; for (const e of readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); t = Math.max(t, e.isDirectory() ? newest(p) : statSync(p).mtimeMs); } return t; }
if (DIST) {
  const files = readdirSync(ROOT, { withFileTypes: true }).filter(e => e.isFile() && /\.(js|mjs|html|json)$/.test(e.name)).map(e => statSync(path.join(ROOT, e.name)).mtimeMs), since = Math.max(...files, ...['src', 'server', 'models', 'textures', 'sounds'].filter(d => existsSync(path.join(ROOT, d))).map(d => newest(path.join(ROOT, d))));
  if (!existsSync(page) || statSync(page).mtimeMs < since) {
    if (ROOT !== HERE) die(`Сборка в ${ROOT} старая или её нет. Соберите её там (npm run build) или добавьте --src.`);
    console.log('Сборка страницы…'); try { execFileSync(process.execPath, [path.join(ROOT, 'node_modules/vite/bin/vite.js'), 'build', '--logLevel', 'error'], { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] }); } catch (e) { die('Страница не собралась.'); }
  }
}

/* ---------- the bench ---------- */
const stamp = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-'), sha = git('rev-parse', '--short', 'HEAD') + (git('status', '--porcelain', '--untracked-files=no') ? '+' : ''), branch = git('branch', '--show-current') || 'HEAD';
const note = typeof opt.note === 'string' ? opt.note : '', dir = path.join(RUNS, [stamp, sha.replace('+', 'x'), note.toLowerCase().replace(/[^\p{L}\d]+/gu, '-').slice(0, 40)].filter(Boolean).join('-')); mkdirSync(dir, { recursive: true });
const env = { ...process.env, ROOT, BENCH_PORT: String(PORT), CHROME: PROFILE, GFX }; for (const k of ['DIST', 'HIDDEN', 'COLD', 'CAP', 'ENTRY', 'FIRSTS', 'LITE', 'HEADED']) delete env[k]; if (DIST) env.DIST = '1'; if (opt.hidden) env.HIDDEN = '1'; if (opt.cold) env.COLD = '1';
if (opt.trace) for (const d of readdirSync(RUNS)) for (const f of readdirSync(path.join(RUNS, d))) if (f.endsWith('.trace.json')) rmSync(path.join(RUNS, d, f));   // a hundred megabytes each: only those of the last traced run are kept
if (opt.cold) rmSync(PROFILE, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
console.log(`Chrome открывается${opt.hidden ? ' без окна' : ' в окне'}, город грузится…`); const t0 = Date.now(), bench = spawn(process.execPath, [path.join(HERE, 'tools/bench.mjs')], { cwd: HERE, env, stdio: ['ignore', 'pipe', 'pipe'] }); let said = '', ended = false;
for (const s of [bench.stdout, bench.stderr]) s.on('data', d => { said += d; appendFileSync(path.join(dir, 'bench.log'), d); }); bench.on('exit', () => { ended = true; });
const url = `http://127.0.0.1:${PORT}/__bench/`, ask = async (what, body) => { const r = await fetch(url + what, body === undefined ? {} : { method: 'POST', body: JSON.stringify(body) }), j = await r.json(); if (j.error) throw new Error(j.error); return j; };
// the sampler of the card: a line a second
const cardLog = [], smi = spawn('nvidia-smi', ['--query-gpu=utilization.gpu,clocks.gr,temperature.gpu,power.draw,memory.used', '--format=csv,noheader,nounits', '-l', '1'], { stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true }); smi.on('error', () => {});
smi.stdout?.on('data', d => { for (const l of String(d).split('\n')) { const v = l.split(',').map(Number); if (v.length === 5 && v[0] >= 0) cardLog.push({ t: Date.now(), use: v[0], clock: v[1], temp: v[2], power: v[3], mem: v[4] }); } });
let quitting = null; const quit = () => quitting ||= (async () => { smi.kill(); if (!ended) { await Promise.race([ask('quit', {}).catch(() => {}), sleep(8000)]); for (let i = 0; i < 20 && !ended; i++) await sleep(200); if (!ended) bench.kill(); } })();
process.on('SIGINT', async () => { await quit(); process.exit(130); });

const run = { at: stamp, sha, branch, note, page: DIST ? 'сборка' : 'исходники', hidden: !!opt.hidden, cold: !!opt.cold, trace: !!opt.trace, gfx: GFX, sec: SEC, machine: `${os.cpus()[0].model.trim()} · ${Math.round(os.totalmem() / 2 ** 30)} ГБ`, warns, scenes: [] };
try {
  while (!/bench: ready/.test(said)) { if (ended) throw new Error('стенд не запустился:\n' + said.slice(-1500)); if (Date.now() - t0 > 420000) throw new Error('город не загрузился за 7 минут'); await sleep(300); }
  const st = await ask('status'); Object.assign(run, { chrome: st.chrome, card: st.renderer.replace(/^ANGLE \((.*)\)$/, '$1').replace(/ \(0x.*$/, ''), loaded: +(st.loaded / 1000).toFixed(1), steps: st.steps });
  if (/Intel|SwiftShader|Basic Render/i.test(st.renderer) && cardLog.length) warns.push('Chrome рисует не на видеокарте NVIDIA: ' + run.card);
  console.log(`Chrome ${run.chrome}, ${run.card}, город за ${run.loaded} с`);
  let tick = Infinity;   // the busiest moment shows only the double of it
  for (const s of scenes) {
    const from = Date.now(); let r; try { r = await ask('pilot', { scene: s, sec: SEC, late: LATE, f4: !opt['no-f4'], trace: !!opt.trace }); tick = Math.min(tick, r.tick); } catch (e) { console.log(`${SCENES[s].title}: не вышло — ${e.message}`); run.scenes.push({ scene: s, title: SCENES[s].title, failed: e.message }); continue; }
    const end = Date.now() - 1000, sum = summary(r.raw, tick, cardLog.filter(c => c.t > end - r.raw.sec * 1000 && c.t < end && c.t > from)); if (r.shot) writeFileSync(path.join(dir, s + '.jpg'), Buffer.from(r.shot, 'base64')); if (r.f4) writeFileSync(path.join(dir, s + '.f4.txt'), r.f4);
    let work = []; if (opt.trace) { const t = await (await fetch(url + 'lasttrace')).text(); writeFileSync(path.join(dir, s + '.trace.json'), t); work = heavy(JSON.parse(t)).slice(0, 12); }
    if (!r.play.taken) warns.push(`в сцене «${r.title}» игрок не получил урона: это не бой`); for (const m of r.missed) warns.push(`ивент не начался: ${m}`);
    run.scenes.push({ scene: s, title: r.title, sum, moments: moments(r.raw), work, play: r.play, cpu: r.cpu, errs: r.errs, level: r.raw.level, size: r.raw.size, clock: r.raw.clock, dark: r.raw.dark, late: r.raw.late, long: r.raw.long, raw: { gap: r.raw.gap, cpu: r.raw.cpu, gpu: r.raw.gpu } }); console.log(line(run.scenes.at(-1))); for (const m of run.scenes.at(-1).moments) console.log('  ' + moment(m));
  }
} catch (e) { await quit(); die(String(e.message || e)); }
await quit();

/* ---------- the report ---------- */
function line({ title, sum: s }) { return `${title}: ${s.fps} FPS (худший процент ${s.low1}), кадр ${s.frame.mid}/${s.frame.p99} мс, процессор ${s.cpu.mid}, видеокарта ${s.gpu.mid}, дольше 50 мс: ${s.over50}, самый долгий ${s.longest} мс, держит ${s.held}`; }
function moment(m) { return `${m.name}: ${m.fps} FPS, самый долгий кадр ${m.longest} мс (в первые 3 с ${m.first}), дольше 50 мс: ${m.over50}${m.dark ? `, под тёмным экраном до ${m.dark} мс` : ''}`; }
const kind = r => JSON.stringify([r.sec, r.page, r.hidden, r.cold, !!r.trace, r.gfx, r.scenes.find(s => s.size)?.size]);
function before() {   // the run to hold this one against
  if (opt.against === 'no') return null; const list = readdirSync(RUNS).filter(d => existsSync(path.join(RUNS, d, 'run.json')) && path.join(RUNS, d) !== dir).sort().reverse();
  for (const d of list) { if (typeof opt.against === 'string' && !d.includes(path.basename(opt.against))) continue; const r = JSON.parse(readFileSync(path.join(RUNS, d, 'run.json'), 'utf8')); if (typeof opt.against === 'string' || kind(r) === kind(run) && r.scenes.some(s => s.sum && scenes.includes(s.scene) && !SCENES[s.scene]?.fight)) return { ...r, dir: d }; }
  return null;
}
const was = before(), md = [`# Прогон ${stamp}${note ? ': ' + note : ''}`, '', `Ветка ${branch}, ${sha}, ${run.page}. Chrome ${run.chrome}${run.hidden ? ' без окна' : ''}, ${run.card}, ${run.machine}. Город загрузился за ${run.loaded} с${DIST ? ' (на сайте быстрее: землю и улицы он отдаёт готовыми)' : ''}.`, '', 'Загрузка, самое долгое: ' + run.steps.map(([w, t], i) => [w.replace(/(:.*)?…$/, ''), +((run.steps[i + 1]?.[1] ?? run.loaded) - t).toFixed(1)]).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([w, t]) => `${w} ${t} с`).join(', ') + '.', ...warns.map(w => `\n**Внимание:** ${w}.`), ''], ok = run.scenes.filter(s => s.sum);
md.push('| Сцена | FPS | Худший 1 % | Кадр: середина / p95 / p99, мс | Процессор, мс | Видеокарта, мс | > 25 / 50 / 100 мс | Самый долгий | Держит |', '|---|---|---|---|---|---|---|---|---|', ...ok.map(({ title, sum: s }) => `| ${title} | ${s.fps} | ${s.low1} | ${s.frame.mid} / ${s.frame.p95} / ${s.frame.p99} | ${s.cpu.mid} (p95 ${s.cpu.p95}) | ${s.gpu.mid} (p95 ${s.gpu.p95}) | ${s.over25} / ${s.over50} / ${s.over100} | ${s.longest} мс | ${s.held} |`), '');
for (const f of run.scenes.filter(s => s.failed)) md.push(`**${f.title}: сцена не сыграна.** ${f.failed}`, '');
for (const s of ok) {
  const p = s.play, c = s.sum.card, k = s.cpu; md.push(`## ${s.title}`, '', `${s.clock} · ${s.level} · ${s.size.join('×')}, экран ${s.sum.screen} Гц · ${p.way} м${SCENES[s.scene].fight ? `, убил ${p.kills}, погиб ${p.deaths}, выстрелов ${p.shots} (попал ${p.hits}), гранат ${p.nades}, перезарядок ${p.reloads}` : ''}, в него попали ${p.struck} раз на ${p.taken} HP, застревал ${p.stuck}`,
    `Вызовов ${s.sum.calls}, треугольников ${(s.sum.tris / 1e6).toFixed(1)} млн, собрано шейдеров ${s.sum.built}, память страницы ${s.sum.heap} МБ, видеопамять игры ${s.sum.vram} МБ`,
    `Ядер процессора занято: страница ${k.page ?? 0}, процесс видеокарты ${k.card ?? 0}, сам Chrome ${k.chrome ?? 0}, сервер с ботами ${k.server}${c ? `. Видеокарта: загрузка ${c.use} %, ${c.clock} МГц, до ${c.temp} °C, ${c.power} Вт, занято ${c.mem} МБ` : ''}`, '');
  if (s.moments.length) md.push('| Начало | FPS | Самый долгий кадр, мс | В первые 3 с, мс | > 50 мс | Под тёмным экраном, мс |', '|---|---|---|---|---|---|', ...s.moments.map(m => `| ${m.name} | ${m.fps} | ${m.longest} | ${m.first} | ${m.over50} | ${m.dark || '—'} |`), '');
  if (s.work?.length) md.push('Дольше 20 мс в трассе Chrome:', '', '| Кто | Что | Раз | Самое долгое, мс |', '|---|---|---|---|', ...s.work.map(w => `| ${w.join(' | ')} |`), '');
  if (s.late.length) md.push(`Поздние кадры (дольше ${LATE} мс), ${s.late.length}: ` + causes(s.late).slice(0, 8).map(([w, n, ms]) => `${w} — ${n}, до ${ms} мс`).join('; ') + '.', '', '| Секунда | Кадр, мс | Процессор, мс | Место | Что происходило |', '|---|---|---|---|---|', ...[...s.late].sort((a, b) => b.ms - a.ms).slice(0, 8).sort((a, b) => a.at - b.at).map(l => `| ${l.at} | ${l.ms} | ${l.cpu} | ${l.x}, ${l.z} | ${l.doing || '—'}${l.built > 0 ? `, собрано шейдеров ${l.built}` : ''} |`), '');
  if (s.dark.frames) md.push(`Под тёмным экраном возрождения: ${s.dark.frames} кадров, самый долгий ${s.dark.longest} мс (в счёт не идут).`, ''); if (s.errs.length) md.push('Консоль:', '', '```', ...s.errs.slice(0, 10), '```', '');
}
if (was) {
  md.push(`## Против прогона ${was.at} (${was.branch}, ${was.sha}${was.note ? ', ' + was.note : ''})`, ''); for (const s of ok) { const o = was.scenes.find(q => q.scene === s.scene && q.sum); if (!o || SCENES[s.scene].fight) continue;   // no two fights are alike: only the scenes of one and the same way are compared
    const rows = against(o.sum, s.sum); md.push(`**${s.title}.** ` + rows.map(([n, a, b, pct, w]) => `${n} ${a} → ${b}${w ? ` (${w > 0 ? 'лучше' : 'ХУЖЕ'}, ${pct > 0 ? '+' : ''}${pct} %)` : ''}`).join('; ') + '.', ''); const big = rows.filter(r => r[4]); console.log(`${s.title} против ${was.at}: ` + (big.length ? big.map(([n, a, b, , w]) => `${n} ${a} → ${b} ${w > 0 ? 'лучше' : 'ХУЖЕ'}`).join('; ') : 'без перемен')); }
  md.push('Разница меньше 8 % — шум: ноутбук сам меняет частоты. Бои не сравниваются: каждый раз они другие.', '');
}
writeFileSync(path.join(dir, 'run.json'), JSON.stringify(run)); writeFileSync(path.join(dir, 'report.md'), md.join('\n')); for (const w of warns) console.log('Внимание: ' + w); const errs = ok.flatMap(s => s.errs); if (errs.length) console.log(`Ошибок и предупреждений в консоли: ${errs.length}, первая: ${errs[0]}`);
console.log('Отчёт: ' + path.join(dir, 'report.md')); process.exit(run.scenes.some(s => s.failed) ? 1 : 0);
