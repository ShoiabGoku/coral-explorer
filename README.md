# Coral Explorer: RATNAKAR

RATNAKAR is a concept design for a 6,000 m autonomous underwater vehicle that can hover. It surveys coral reefs, follows volcanic slopes down to hydrothermal vents, finds and analyses minerals, and brings back the samples that record how the seafloor formed. Ratnākara, "mine of jewels", is a Sanskrit name for the ocean.

**Live:** the [design dossier](https://shoiabgoku.github.io/coral-explorer/) and the [3D CAD model](https://shoiabgoku.github.io/coral-explorer/cad/), on GitHub Pages.

The repository holds two pages:

- **Design dossier** (`index.html`): the design worked out from first principles. Hull sizing against pressure, buoyancy and trim, power and range, acoustics and navigation, the sensor suite and a mission simulator, all driven by one physics engine.
- **3D CAD model** (`cad/`): the whole machine as an assembly of 2,042 parts in 57 assemblies. Every part has a real engineering material and a datasheet, including the internals of each sensor. The model computes its own mass and trim, runs a stress analysis of the pressure housings, draws A1 sheets with section views, and exports a bill of materials, STEP, STL, OBJ and glTF.

## Key numbers

| | |
|---|---|
| Depth rating | 6,000 m (61.2 MPa), which reaches 98% of the seafloor |
| Size | 4.16 m body, 4.97 m with the magnetometer boom; 1.32 m beam; 1.18 m high |
| Mass | 2,000 kg at launch, 1.83 m³ displaced; 4.1 kg buoyant while working |
| Energy | 30 kWh battery; 173 km range at 0.73 m/s |
| Main pressure sphere | Ti-6Al-4V ELI; peak von Mises stress 551.5 MPa at 6,000 m, safety factor 1.50 on yield |
| Proof test and collapse depths | 7,500 m and 8,900 m |

## Running it locally

Serve the folder with any local web server, for example:

```
python -m http.server 8811
```

Then open `http://localhost:8811/` for the dossier and `http://localhost:8811/cad/` for the CAD model. The dossier is one self-contained file and also opens straight from disk. The CAD model loads its scripts as modules, so it needs the server. It fetches three.js r169 from jsDelivr and fonts from Google Fonts, so it needs an internet connection.

Served from GitHub Pages or a local server, the dossier's **Open the full 3D CAD model** button opens `cad/`. Anywhere else it opens a hosted copy.

In the CAD model:

- Click a part, or search the tree for a part number such as `RTK-410`, to open its datasheet: what it does, how it works, specifications, the design calculation, comparable real equipment, how it is tested, and its internal parts.
- The toolbar cuts sections, explodes the assembly, makes the outer panels see-through, shows labels and measures.
- The tabs give the mass and trim, the pressure analysis, the drawings, the parts list and the exports.

It builds all 2,042 parts when it opens, so the first view takes a few seconds.

## Building and checking

All scripts run on Node 18 or later with no dependencies.

Dossier:

| Command | What it does |
|---|---|
| `node tools/build.mjs` | Inlines `src/` into the single file `index.html` |
| `node tools/verify.mjs` | Checks the physics engine against published values |
| `node tools/simcheck.mjs` | Runs the mission simulator headless for several vents and currents |

CAD model:

| Command | What it does |
|---|---|
| `node cad/tools/check.cjs` | Checks the topology of every solid, reports mass properties and runs a full clash check (about 4 minutes) |
| `node cad/tools/watertight.cjs` | Checks that every part mesh is closed and its volume matches the mass model |
| `node cad/tools/trim.cjs` | Solves the aft foam keel for buoyancy and level trim |
| `node cad/tools/cadgroups.cjs` | Gives the CAD mass by system, as used in the dossier's comparison table |
| `node cad/tools/boxes.cjs` | Prints bounding boxes, for placing parts |
| `node cad/tools/export.cjs` | Writes STEP AP214, STL, OBJ with MTL, GLB, the BOM as CSV, and a zip of all of them to `cad/out/` |

The exported files total about 190 MB, so they are not in the repository. Run `export.cjs` or use the CAD model's Export tab to make them. The STEP file passes the exporter's own topology check (2,042 solids, no errors). It has not yet been opened in a commercial CAD package.

The model uses ship coordinates in millimetres: FS is measured aft from the nose, BL to starboard, and WL up from the bottom of the skids.

## Layout

```
index.html            built dossier, one file
src/                  dossier sources: page.html, physics.js, sim.js, content.js, app.js
tools/                dossier build and checks
cad/index.html        CAD application
cad/src/kernel.js     geometry kernel: revolves, extrusions, lofts, sweeps, shells, triangulation, mass properties
cad/src/materials.js  material library: standards, density, modulus, yield and ultimate strength
cad/src/model/        the assemblies, one file per system
cad/src/mass.js       mass, buoyancy and trim from the geometry
cad/src/fea.js        axisymmetric finite-element solver for the pressure housings
cad/src/step.js       STEP AP214 writer
cad/src/exportfmt.js  STL, OBJ, GLB, CSV and zip writers
cad/src/app/          viewer, datasheets, and the analysis, drawing and export panels
cad/tools/            checks and export, run in Node
```

## Limits

- This is a detailed concept design, not a manufacturing package. It has no tolerances or GD&T, no classification-society review and no pressure testing.
- Bought-in internals, such as motor windings, circuit boards and battery cells, are modelled as representative solids.
- The sensors follow how real instruments of each type are built. They are not copies of any particular product.
- The finite-element solver matches the Lamé thick-shell solution to within 0.02%. It covers the pressure housings only; the frame and brackets have not been analysed.
- The simulator's terrain and the spectrum intensities in the dossier are illustrative.
