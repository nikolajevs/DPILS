/* Functions made of plain data that can say of what they were made. The streets keep some for the time after the build: the
   height of a deck, the walk down the ramp of a crossing. A file of the finished streets (src/core/ready-pack.mjs) cannot
   hold a function, so it holds the name of its maker and what the maker was given, and the function is made again.
     const ramp = maker('ramp', (h, w) => x => …);   // called as before: ramp(1, 2)
     known('flat', flat);                            // a function of a module, always the same one */
const MAKERS = new Map();
const maker = (name, make) => { const f = (...args) => Object.assign(make(...args), { made: [name, args] }); MAKERS.set(name, f); return f; };
const known = (name, fn) => { fn.made = [name, []]; MAKERS.set(name, () => fn); return fn; };
function remake(name, args) { const f = MAKERS.get(name); if (!f) throw new Error(`no maker «${name}»`); return f(...args); }

export { known, maker, remake };
