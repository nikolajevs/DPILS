import { defineConfig } from 'vite';
import { copyFileSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileList } from './tools/file-list.mjs';

// The city data stay plain scripts that set window.CITY, window.TRANSIT, window.FORTRESS, window.TERRAIN, window.SCHOOLS, window.PARKS, window.LIDAR and window.LIDAR_TREES (written
// by the tools in tools/; src/boot.js downloads them with a progress bar); they are copied next to the bundle as they
// are, with the old address of the page and the textures the page loads at run time.
export const STATIC = ['textures/start-daugavpils.webp', 'textures/team-daugavpils.webp', 'textures/stats-daugavpils.webp', 'textures/settings-daugavpils.webp', 'textures/garage-workshop.webp', 'textures/garage-cars.webp', 'citydata.js', 'transit.js', 'fortress.js', 'fortress-relief.js', 'terrain.js', 'schools.js', 'parks.js', 'lidar.js', 'lidar-trees.js', 'trains.js', 'intercity.js', 'parking.js', 'yards.js', 'fences.js', 'gardens.js', 'sw.js', 'models', 'sounds', 'daugavpils.html', 'favicon.ico', 'favicon.svg', 'apple-touch-icon.png', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'textures/fort_plaster.webp', 'textures/fort_plaster_n.webp', 'textures/fort_stone.webp', 'textures/fort_stone_n.webp', 'textures/fort_cobble.webp', 'textures/fort_cobble_n.webp', 'textures/fort_ashlar.webp', 'textures/fort_ashlar_n.webp', 'textures/fort_brick.webp', 'textures/fort_brick_n.webp', 'textures/fort_planks.webp', 'textures/fort_planks_n.webp', 'textures/fort_paving.webp', 'textures/fort_paving_n.webp', 'textures/fort_land.webp', 'textures/ground_grass.webp', 'textures/ground_dirt.webp', 'textures/kit.webp', 'textures/kit_n.webp', 'textures/detail_grass.webp', 'textures/detail_gravel.webp', 'textures/brick_red.webp', 'textures/bark_birch.webp', 'textures/bark_pine.webp', 'textures/bark_spruce.webp', 'textures/bark_broad.webp', 'textures/facade_wood.webp', 'textures/facade_boards.webp', 'textures/facade_logs.webp', 'textures/facade_metal.webp', 'textures/facade_concrete.webp', 'textures/facade_block.webp', 'textures/facade_plinth.webp', 'textures/facade_plinth_n.webp', 'textures/ballast.webp', 'textures/ballast_n.webp', 'textures/fire.webp', 'textures/grain.webp', 'textures/grain_n.webp', 'textures/small'];

// Incremental copy: the static city data and models weigh ~25 MB, and most builds change only src/. A file is
// copied only when the destination is missing, differs in size, or the source was modified after the last copy
// (a fresh copy is always newer than its source, so an unchanged file is skipped on every next build).
let copied = 0;
function syncStatic(src, dest) {
  const s = statSync(src);
  if (s.isDirectory()) {
    mkdirSync(dest, { recursive: true });
    for (const e of readdirSync(src)) syncStatic(src + '/' + e, dest + '/' + e);
    return;
  }
  let d = null; try { d = statSync(dest); } catch (e) { /* not copied yet */ }
  if (!d || d.size !== s.size || s.mtimeMs > d.mtimeMs) { mkdirSync(dirname(dest), { recursive: true }); copyFileSync(src, dest); copied++; }
}

// «commit pull-request time» of what is built, for the panel of F3 (src/ui/debug-panel.js): in index.html and not in
// the code, so a build of the same src keeps the names of its files and the browsers keep them
function version() {
  try {
    const [commit, at, title] = execFileSync('git', ['log', '-1', '--format=%h%x09%ct%x09%s'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim().split('\t');
    return `${commit} ${(/^Merge pull request #(\d+)/.exec(title) || [])[1] || '-'} ${at}`;
  } catch (e) { return ''; }   // built outside git
}

export default defineConfig({
  base: './',
  publicDir: false,
  // emptyOutDir off keeps the copied static data between builds; only the hashed bundle in dist/assets is cleared
  build: { outDir: 'dist', target: 'es2020', chunkSizeWarningLimit: 1500, emptyOutDir: false },
  plugins: [{ name: 'city-data', apply: 'build',
    buildStart() { rmSync('dist/assets', { recursive: true, force: true }); },
    // the address of the city's code, which src/boot.js asks for with the data (not at once: nothing of the city before the login)
    transformIndexHtml: { order: 'post', handler(html, { bundle }) {
      const f = Object.values(bundle || {}).find(c => c.type === 'chunk' && c.isDynamicEntry && c.name === 'main'), v = version();
      const meta = (name, content) => ({ tag: 'meta', attrs: { name, content }, injectTo: 'head' });
      return [f && meta('city-code', './' + f.fileName), v && meta('build', v)].filter(Boolean);
    } },
    closeBundle() {
      copied = 0; for (const f of STATIC) syncStatic(f, 'dist/' + f); console.log(`city-data: ${copied} changed static file(s) copied`);
      // the versions of the files the phones keep (sw.js), last: until it is written they ask the server. PHONE_CACHE=off: nothing is kept
      writeFileSync('dist/assets/files.json', JSON.stringify(process.env.PHONE_CACHE === 'off' ? { off: true } : { files: fileList(STATIC, 'dist') }));
    } }],
});
