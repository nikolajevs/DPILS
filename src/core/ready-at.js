/* The address of a finished part of the city (src/core/ready.js) if this visit takes it: a phone, a site that has the file, a
   browser that can unpack it, a tab where no such file failed yet. Asked before the city data are downloaded too
   (src/boot.js), so the pointer is read here and not in src/render/device.js, which also tries the video card. */
const NOT = 'dpils-noready';   // set for this tab when a file could not be laid: the next load builds
const refused = () => { try { return !!sessionStorage.getItem(NOT); } catch (e) { return false; } };
const refuse = part => { try { sessionStorage.setItem(NOT, part); return true; } catch (e) { return false; } };
const coarse = () => { try { return matchMedia('(pointer: coarse)').matches; } catch (e) { return false; } };
function readyAt(part) {
  if (!coarse() || window.__tool && !window.__tool.ready || refused() || typeof DecompressionStream === 'undefined') return null;
  const at = document.querySelector(`meta[name="ready-${part}"]`)?.content; return at ? new URL(at, document.baseURI).href : null;
}

export { coarse, readyAt, refuse };
