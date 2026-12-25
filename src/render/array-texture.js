import * as THREE from 'three';
import { ANISO, renderer } from './renderer.js';

/* ---------- many pictures behind one sampler ----------
   A shader has 16 samplers, and the facades and the land of the city use every one. Pictures of one size can lie in one
   array of textures instead, a layer each, and take a single sampler together: the grain of the ground and the walls
   (src/render/grain.js), the four atlases of the facades (src/render/textures.js) and of the series
   (src/buildings/series.js).

   The video card draws the layers in itself, so no pixel passes through the page's memory. body: the fragment shader of
   that drawing, which writes gl_FragColor for gl_FragCoord of the layer uL, uniforms: what it reads. rt: draw into this
   array again (after a lost context). → the render target; its .texture goes into the uniforms. */
function drawArray(w, h, layers, uniforms, body, wrap = THREE.ClampToEdgeWrapping, rt = null) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...uniforms, uL: { value: 0 } }, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'uniform float uL;\n' + body
  });
  const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); quad.frustumCulled = false; scene.add(quad);
  if (!rt) rt = new THREE.WebGLArrayRenderTarget(w, h, layers, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: wrap, wrapT: wrap, anisotropy: ANISO });
  const was = renderer.getRenderTarget(), nu = renderer.shadowMap.needsUpdate; renderer.shadowMap.needsUpdate = false;
  for (let l = 0; l < layers; l++) { mat.uniforms.uL.value = l; renderer.setRenderTarget(rt, l); renderer.render(scene, cam); }
  renderer.setRenderTarget(was); renderer.shadowMap.needsUpdate = nu; mat.dispose(); quad.geometry.dispose();
  return rt;
}
/* Canvases of one size as the layers of an array, in their order. As with a canvas in a texture of its own, v runs up from
   its bottom edge. */
function canvasArray(canvases) {
  const { width: w, height: h } = canvases[0]; let rt = null;
  const draw = () => {
    const pics = canvases.map(c => { const t = new THREE.CanvasTexture(c); t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.NearestFilter; return t; }), u = {};
    pics.forEach((t, i) => { u['t' + i] = { value: t }; });
    rt = drawArray(w, h, pics.length, u, pics.map((t, i) => `uniform sampler2D t${i};\n`).join('') +
      `void main() { ivec2 p = ivec2(gl_FragCoord.xy); gl_FragColor = ${pics.map((t, i) => (i < pics.length - 1 ? `uL < ${i}.5 ? ` : '') + `texelFetch(t${i}, p, 0)`).join(' : ')}; }`, THREE.ClampToEdgeWrapping, rt);
    for (const t of pics) t.dispose();   // the array has them now
  };
  draw(); renderer.domElement.addEventListener('webglcontextrestored', () => setTimeout(draw, 0));
  return rt.texture;
}

export { canvasArray, drawArray };
