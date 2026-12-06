// Load the browser-side model files into Node (they attach themselves to globalThis.RTK3)
const path = require('path');
const SRC = path.join(__dirname, '..', 'src');
globalThis.RTK3 = { K: require(path.join(SRC, 'kernel.js')) };
const ORDER = ['materials.js', 'model/core.js', 'model/structure.js', 'model/hulls.js', 'model/vbs.js', 'model/power.js', 'model/propulsion.js', 'model/navcom.js', 'model/geo.js', 'model/imaging.js', 'model/chem.js', 'model/sampling.js', 'model/mounts.js', 'mass.js'];
const fs = require('fs');
for (const f of ORDER) { const p = path.join(SRC, f); if (fs.existsSync(p)) require(p); }
module.exports = { RTK3: globalThis.RTK3, ORDER, SRC };
