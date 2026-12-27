/* Another object with the same fields, what they point to shared: a mesh to ask three for its program with something
   changed, without touching the real one. Not Object.create(o), which looks the same: the browser gives an object that
   others were made of a shape of its own, for good, and three, which reads the same fields of every mesh of the city at
   every frame, has to look each of them up. Walking over 3000 such meshes takes 2.5 ms instead of 0.1 (2026-12-27);
   askEarly (src/render/programs.js) had made one of every mesh. tools/shallow-test.mjs */
const shallow = o => Object.create(Object.getPrototypeOf(o), Object.getOwnPropertyDescriptors(o));
export { shallow };
