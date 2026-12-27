/* node tools/batch-program-test.mjs: a batch of a phone draws by the program of the meshes with the heights in them
   (src/render/world-space.js, AS_BATCH). That leans on how three asks whether an object is a BatchedMesh: to the letter where
   it writes the shader, loosely where it draws. A new version of three that asks otherwise fails here and not on a phone. */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const dir = path.join(path.dirname(createRequire(import.meta.url).resolve('three')), '..', 'src', 'renderers');
const read = f => fs.readFileSync(path.join(dir, f), 'utf8'), AS_BATCH = Number(/const AS_BATCH = (.+?);/.exec(fs.readFileSync(new URL('../src/render/world-space.js', import.meta.url), 'utf8'))[1]);
let passed = 0, failed = 0;
const ok = (what, yes) => { if (yes) passed++; else { failed++; console.log('FAIL', what); } };
const asks = text => [...text.matchAll(/(!\s*)?object\.isBatchedMesh(\s*[!=]==?\s*\w+)?/g)].map(m => m[0].replace(/\s+/g, ' '));

const programs = read('webgl/WebGLPrograms.js'), renderer = read('WebGLRenderer.js');
ok('the mark is taken for true and is not true', AS_BATCH && AS_BATCH !== true);
ok('the shader is written for a batch only by true itself: ' + asks(programs), asks(programs).join() === 'object.isBatchedMesh === true');
ok('a batch is drawn by any mark that is not false: ' + asks(renderer), asks(renderer).length > 3 && asks(renderer).every(a => /^(! ?)?object\.isBatchedMesh$/.test(a)));
ok('a material that notes "no batch" asks for its program again at every draw, so the twin of a batch notes the opposite', /object\.isBatchedMesh && materialProperties\.batching === false/.test(renderer));
ok('the note is kept in the properties of the material', /materialProperties\.batching = parameters\.batching;/.test(renderer));

console.log(`${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
