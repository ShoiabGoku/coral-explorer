/* RATNAKAR page content: parts, senses, spectra, signatures, resources, archives and build data.
   Text lives here; numbers that come from the physics model are filled in by app.js through D. */
(function (root) {
  'use strict';

  /* Cutaway parts. a = leader anchor on the drawing (viewBox units); side t/b = label above/below; row 0 is nearer the drawing. */
  const PARTS = [
    { k: 'foam', name: 'Syntactic foam', a: [460, 124], side: 't', row: 0, lx: 460,
      spec: D => `${D.f(D.foamM3, 2)} m³ at ${D.f(D.foamRho)} kg/m³, lifting ${D.f(D.foamLift)} kg`,
      text: `Billions of hollow glass microspheres, tens of micrometres across, set in epoxy. Each one survives 6,000 m, yet the block is about half as dense as seawater, so it carries the titanium, battery and steel that would otherwise sink. Deeper ratings need thicker-walled spheres, so the foam gets denser and lifts less.` },
    { k: 'sphere', name: 'Control sphere', a: [528, 180], side: 't', row: 1, lx: 530,
      spec: D => `406 mm inside, ${D.f(D.sph.t * 1000, 1)} mm titanium wall; collapses at ${D.f(D.sph.pCollapse / 1e6)} MPa, 1.5× the ${D.f(D.pMPa, 1)} MPa at 6,000 m`,
      text: D => `A sphere is the strongest shape against outside pressure: every part of the wall is squeezed equally and nothing bends. It holds the computers, power switching, navigation processor and 8 TB of storage. At full depth the sea pushes on its surface with a combined ${D.f(D.sphForceT, -1)} tonnes-force, and its diameter shrinks by just ${D.f(D.sphShrinkMm, 1)} mm.` },
    { k: 'sci', name: 'Laser lab housing', a: [330, 182], side: 't', row: 1, lx: 330,
      spec: D => `Titanium cylinder, ${D.f(D.sci.t * 1000, 1)} mm wall; sapphire window ${D.f(D.win, 1)} mm thick`,
      text: `Holds the pulsed infrared laser for LIBS, the green Raman laser, the spectrometers and the X-ray electronics. Light reaches the head on the arm through optical fibres. A long cylinder fails by buckling, like a can crushed from the side, so its wall is thicker than the sphere's at the same depth.` },
    { k: 'ms', name: 'Mass spectrometer', a: [632, 197], side: 't', row: 1, lx: 632,
      spec: D => `Membrane inlet for CH₄, H₂, H₂S, CO₂, O₂ and Ar; ${D.f(D.ms.t * 1000, 1)} mm titanium housing`,
      text: `Dissolved gases seep through a thin membrane into a vacuum and are sorted by mass. Methane and hydrogen are the freshest signs of a vent, and hydrogen with little methane points to serpentinising mantle rock: the chemistry that may have started life.` },
    { k: 'batt', name: 'Battery', a: [760, 284], side: 'b', row: 1, lx: 794,
      spec: D => `${D.kWh} kWh lithium-ion in oil, ${D.f(D.battKg)} kg, no pressure housing`,
      text: D => `The cells sit in oil that carries the full sea pressure, which they tolerate, so no heavy titanium case is needed. A typical ${D.f(D.mission.h)}-hour vent-field dive uses ${D.f(100 * D.mission.kWh / D.kWh)}% of the charge; the safety governor will not spend the last 20% on science.` },
    { k: 'vbs', name: 'Buoyancy engine', a: [822, 199], side: 't', row: 0, lx: 860,
      spec: D => `${D.vbsL} L stroke of oil, a ${D.f(D.vbsKg)} kg lift range; ${D.f(D.vbs50)} Wh per full stroke at 50 m, ${D.f(D.vbs2000)} Wh at 2,000 m`,
      text: `Pumps oil between a reservoir inside and a bladder outside, changing the robot's volume but not its mass, so Archimedes changes the lift. Pumping against the sea costs energy in proportion to depth, so it is nearly free on reefs and used there instead of drop weights.` },
    { k: 'weights', name: 'Drop weights', a: [645, 306], side: 'b', row: 1, lx: 646,
      spec: D => `${D.descentKg} kg descent and ${D.ascentKg} kg ascent weights, plain steel; three independent releases`,
      text: D => `The descent weight makes the robot ${D.f(D.dNet)} kg heavy, so it sinks at ${D.f(D.vd, 2)} m/s on no power, and is dropped near the bottom. The ascent weight goes at the end: ${D.f(D.aNet)} kg of lift carries it home at ${D.f(D.va, 2)} m/s. Burn-wire, galvanic-timer and depth releases each work alone. Weights fall only on sediment, where steel slowly rusts away.` },
    { k: 'thr', name: 'Tunnel thrusters', a: [218, 124], side: 't', row: 0, lx: 218,
      spec: '4 vertical and 2 sideways, 300 W each, rim drives with potted, canned stators',
      text: `Move the robot up, down and sideways without moving forward, so it can hover centimetres from a rock face. Over reefs the robot trims itself light, so these thrusters only ever push down and their jets blow upward, away from the coral.` },
    { k: 'main', name: 'Main thrusters', a: [985, 170], side: 't', row: 0, lx: 988,
      spec: D => `2 × 1 kW ducted propellers; survey at 1.0 m/s, top speed ${D.f(D.vMax, 1)} m/s`,
      text: D => `Thrust, and steering by running one faster than the other. Drag power rises with the cube of speed, so range is best at a gentle ${D.f(D.vBest, 2)} m/s: ${D.f(D.rangeBest)} km on one charge. Going twice as fast takes eight times the propulsion power.` },
    { k: 'ins', name: 'Inertial navigation', a: [582, 249], side: 'b', row: 1, lx: 533,
      spec: 'Fibre-optic gyros with a 300 kHz Doppler log; drift about 0.1% of distance travelled',
      text: `GPS dies within centimetres of seawater, so the robot dead-reckons: gyros and accelerometers feel every turn, and a Doppler sonar measures speed over the seafloor. Acoustic fixes from the relay boat reset the slow drift.` },
    { k: 'mast', name: 'Surface mast', a: [700, 86], side: 't', row: 0, lx: 700,
      spec: 'GNSS, Iridium satellite link, radio beacon and strobe',
      text: `Works only at the surface, where radio can travel. It reports the robot's position by satellite every two minutes until the boat recovers it, and the strobe finds it at night.` },
    { k: 'modem', name: 'Acoustic modem', a: [802, 85], side: 't', row: 1, lx: 802,
      spec: D => `12 kHz, about ${D.f(D.link3.practical / 1000, 1)} kb/s at 3 km; blue-light optical modem up close`,
      text: `Sound is the only signal that crosses kilometres of seawater. The modem sends status and small images to the boat and receives new orders. Within tens of metres, a blue-light modem moves bulk data over a thousand times faster.` },
    { k: 'mbes', name: 'Multibeam sonar', a: [515, 303], side: 'b', row: 0, lx: 479,
      spec: '400 kHz, 512 beams in a 140° fan, with water-column imaging',
      text: `Maps the depth across a swath several times its own height in one pass. From 50 m up it resolves features half a metre across, and it hears rising plumes and gas bubbles as echoes in the water.` },
    { k: 'sas', name: 'Imaging sonar', a: [592, 272], side: 'b', row: 0, lx: 593,
      title: 'Synthetic-aperture sonar',
      spec: 'Two side-looking arrays; about 3 cm resolution out to 150 m on each side',
      text: `Uses the robot's own motion to build an acoustic lens tens of metres long, so the seafloor image stays equally sharp out to its full range. It spots chimneys, lava flows, cracks and nodules long before the cameras can.` },
    { k: 'sbp', name: 'Sub-bottom profiler', a: [708, 301], side: 'b', row: 0, lx: 716,
      spec: 'Chirp sonar, 2–16 kHz; sees 10–50 m into sediment',
      text: `Low-pitched sound passes into soft sediment and echoes off buried layers: volcanic ash, buried sulfides, gas pockets and the base of methane-hydrate zones.` },
    { k: 'fls', name: 'Obstacle sonar', a: [140, 176], side: 't', row: 1, lx: 145,
      spec: 'Forward-looking, 100 m range',
      text: `Watches ahead for chimneys, cliffs and lava pillars in total darkness, and triggers the safety governor's climb if anything comes too close.` },
    { k: 'cam', name: 'Cameras and lights', a: [458, 299], side: 'b', row: 1, lx: 402,
      spec: 'Two stereo pairs, strobes, a hyperspectral imager and a laser scanner',
      text: `Overlapping photos build 3-D models at centimetre scale. The hyperspectral imager reads coral health from the colour of its algae, and machine learning sorts live coral, bleached coral, rubble and rock into the no-touch map. Red light dies first in water, so true colour needs the strobes within a few metres.` },
    { k: 'chem', name: 'Chemical nose', a: [150, 230], side: 'b', row: 1, lx: 150,
      spec: 'CTD, Eh (redox), turbidity, pH, oxygen, methane and hydrogen',
      text: `Vents are smelled before they are seen. Turbidity sees the plume's mineral particles; a drop in Eh, the redox potential, shows chemically reduced fluid only hours old, which means the source is near.` },
    { k: 'mag', name: 'Magnetometer boom', a: [80, 196], side: 't', row: 0, lx: 69,
      spec: 'Fluxgate and scalar magnetometers, 1.2 m ahead of the motors',
      text: `Fresh lava is strongly magnetised; hot vent fluid destroys its magnetite and leaves a magnetic hole over the vent field. The boom keeps the sensors away from the motors' own magnetic noise.` },
    { k: 'sp', name: 'Self-potential streamer', a: [984, 261], side: 'b', row: 1, lx: 984,
      spec: 'Silver–silver chloride electrodes on a cable towed behind',
      text: `A buried sulfide body is a natural battery: its top oxidises, its bottom does not, and current flows through it and the sea around. The electrodes read the voltage, −20 to −100 mV, even over dead mounds that no plume betrays.` },
    { k: 'gamma', name: 'Gamma spectrometer', a: [778, 301], side: 'b', row: 0, lx: 866,
      spec: 'Lanthanum bromide crystal; potassium, uranium and thorium lines',
      text: D => `Counts natural radioactivity with the robot's skids resting on sediment, never on coral. Water stops gamma rays fast: just 30 cm absorbs ${D.f(D.gam30)}% of those from potassium-40, so it cannot work in flight. Uranium marks phosphorite; thorium marks monazite sands.` },
    { k: 'arm', name: 'Electric arm', a: [252, 272], dep: [174, 340], side: 'b', row: 1, lx: 253,
      spec: '5 functions (4 joints and a gripper), 1.15 m reach, 15 kg lift at full reach',
      text: `Carries the analytical head: LIBS and Raman optics, an X-ray fluorescence shoe and a 450 °C temperature probe, plus a micro-core drill; the gripper picks up loose rock chips. Its joint motors are current-limited, so it presses the head onto rock with a set force instead of crushing it.` },
    { k: 'samples', name: 'Sample carousel', a: [350, 288], side: 'b', row: 0, lx: 348,
      spec: D => `${D.samples.coral} micro-cores, ${D.samples.rock} rock chips, ${D.samples.push} push cores, ${D.samples.fluid} gas-tight fluid bottles, ${D.samples.edna} eDNA filters`,
      text: `Every sample is sealed in its own numbered tube, with position, time and photos logged. Gas-tight titanium bottles keep vent fluid at seafloor pressure, so its dissolved gases, primordial helium-3 included, survive the trip up.` }
  ];
  // Order of chips and numbers: by system
  const PART_ORDER = ['foam', 'sphere', 'sci', 'ms', 'batt', 'vbs', 'weights', 'thr', 'main', 'ins', 'mast', 'modem', 'mbes', 'sas', 'sbp', 'fls', 'cam', 'chem', 'mag', 'sp', 'gamma', 'arm', 'samples'];

  /* Six senses, 31 instruments */
  const SENSES = [
    { name: 'Hearing: sonar', what: 'Sound crosses kilometres of seawater, so most of the map is made by ear.', items: [
      ['Multibeam echosounder', '400 kHz depth map and water-column echoes; 0.5 m detail from 50 m up'],
      ['Synthetic-aperture sonar', 'Seafloor images at about 3 cm, 150 m out on each side'],
      ['Sub-bottom profiler', '2–16 kHz chirp, 10–50 m into sediment'],
      ['Forward-looking sonar', 'Obstacles out to 100 m'],
      ['Doppler velocity log', '300 kHz; speed over the seafloor to a few mm/s'],
      ['Acoustic modem and USBL beacon', 'Messages to the boat, which fixes the robot’s position'],
      ['Hydrophone', 'Reef soundscape, marine mammals, vents and earthquakes']] },
    { name: 'Smell: water chemistry', what: 'Finds plumes kilometres from their source, then follows them in.', items: [
      ['CTD', 'Conductivity, temperature and depth, so salinity and density'],
      ['Eh (redox) electrode', 'Millivolt drops mark fresh vent fluid'],
      ['Turbidity sensor', 'Plume particles, to 0.001 NTU'],
      ['pH electrode', 'Acid vent fluid, alkaline serpentinite fluid, reef carbonate chemistry'],
      ['Oxygen optode', 'Respiration, bleaching stress, oxygen-poor seeps'],
      ['Methane sensor', 'Seeps, vents and hydrates'],
      ['Hydrogen sensor', 'Young vents and serpentinising rock'],
      ['Mass spectrometer', 'Dissolved gases sorted by mass: CH₄, H₂, H₂S, CO₂, Ar']] },
    { name: 'Field sense: magnetism, voltage, radioactivity', what: 'Feels what is buried, where no camera can see.', items: [
      ['Fluxgate magnetometer', 'Three-axis field to 1 nT: magnetic stripes and alteration lows'],
      ['Scalar magnetometer', 'Total field, the absolute reference for the fluxgate'],
      ['Self-potential streamer', 'Natural voltages of sulfide bodies, −20 to −100 mV'],
      ['Transient-EM loop', 'Pulses a magnetic field and listens for conductive ore tens of metres down'],
      ['Gamma spectrometer', 'Potassium, uranium and thorium, with the skids on sediment']] },
    { name: 'Sight: cameras and lasers', what: 'Close up, light gives colour, texture and life.', items: [
      ['Stereo cameras and strobes', '3-D photomosaics at millimetre to centimetre scale'],
      ['Hyperspectral imager', 'Hundreds of colours per pixel: coral health, mineral stains, microbial mats'],
      ['Laser line scanner', 'Shape to the millimetre, even in murky water']] },
    { name: 'Touch: the lab on the arm', what: 'Analyses rock in place, so only the best samples come home.', items: [
      ['LIBS', 'A laser plasma shows the elements: Cu, Zn, Fe, Mn, Co, Ni, Ti, Li and more'],
      ['Raman spectrometer', 'Crystal vibrations name the mineral: pyrite, aragonite, zircon and more'],
      ['X-ray fluorescence shoe', 'Pressed onto rock for metals such as Fe, Cu, Zn, Pb and As'],
      ['450 °C temperature probe', 'Vent fluid temperature, at the orifice']] },
    { name: 'Taste, ashore: samples for the lab', what: 'Ages, isotopes and DNA still need a shore laboratory.', items: [
      ['Gas-tight fluid samplers', 'Vent fluid kept at seafloor pressure for helium-3 and dissolved gases'],
      ['Rock chipper and micro-corer', 'Chips from dead rock; small cores from big coral colonies, under permit'],
      ['Push corer', '30 cm sediment cores: microfossils, ash, rare-earth mud'],
      ['eDNA water sampler', '12 filters: which species live nearby, from the DNA they shed']] }
  ];

  /* Spectra. LIBS lines: [element, wavelength nm (air), relative intensity]. Raman: [mineral, shift cm-1, intensity, half-width]. */
  const SEA = [['Na', 588.99, 0.45], ['Na', 589.59, 0.28], ['H', 656.28, 0.3], ['O', 777.42, 0.3]];
  const FE = k => [['Fe', 371.99, 0.55 * k], ['Fe', 373.49, 0.45 * k], ['Fe', 374.56, 0.3 * k], ['Fe', 385.99, 0.35 * k], ['Fe', 404.58, 0.4 * k], ['Fe', 406.36, 0.25 * k], ['Fe', 438.35, 0.3 * k], ['Fe', 259.94, 0.3 * k], ['Fe', 238.2, 0.2 * k]];
  const SAMPLES = [
    { k: 'chim', name: 'Inactive chimney',
      libs: [...FE(1), ['Cu', 324.75, 1], ['Cu', 327.4, 0.85], ['Cu', 510.55, 0.35], ['Cu', 515.32, 0.4], ['Cu', 521.82, 0.5], ['Zn', 330.26, 0.35], ['Zn', 334.5, 0.45], ['Zn', 472.22, 0.3], ['Zn', 481.05, 0.4], ['Ba', 455.4, 0.45], ['Ba', 493.41, 0.3], ['Pb', 405.78, 0.18], ['Ca', 393.37, 0.22], ['Ca', 396.85, 0.18], ['S', 921.29, 0.09], ['S', 922.81, 0.08], ['S', 923.75, 0.07], ...SEA],
      els: [['Cu', '8.7 wt%'], ['Zn', '5.9 wt%'], ['Fe', '27 wt%'], ['Ba', '1.6 wt%'], ['Pb', '0.3 wt%'], ['S', 'about 30 wt%']],
      raman: [['Chalcopyrite', 293, 1, 7], ['Chalcopyrite', 318, 0.22, 7], ['Chalcopyrite', 353, 0.16, 7], ['Pyrite', 343, 0.42, 5], ['Pyrite', 379, 0.7, 5], ['Pyrite', 430, 0.1, 7], ['Sphalerite', 350, 0.28, 8], ['Barite', 988, 0.55, 4], ['Barite', 462, 0.14, 5]],
      mins: [['Chalcopyrite CuFeS₂', '293'], ['Pyrite FeS₂', '343, 379'], ['Sphalerite ZnS', '350'], ['Barite BaSO₄', '988']],
      note: 'A copper-rich chimney from a vent that died: the main mining target, and a record of the fluid that once flowed.' },
    { k: 'crust', name: 'Cobalt crust',
      libs: [...FE(0.8), ['Mn', 403.08, 1], ['Mn', 403.31, 0.85], ['Mn', 403.45, 0.7], ['Mn', 257.61, 0.6], ['Mn', 259.37, 0.5], ['Mn', 260.57, 0.4], ['Mn', 279.48, 0.5], ['Mn', 279.83, 0.45], ['Mn', 280.11, 0.38], ['Mn', 482.35, 0.22], ['Co', 345.35, 0.22], ['Co', 340.51, 0.18], ['Ni', 341.48, 0.12], ['Ni', 352.45, 0.14], ['Ca', 393.37, 0.3], ['Ca', 396.85, 0.25], ['Si', 288.16, 0.15], ['Ti', 334.94, 0.1], ...SEA],
      els: [['Mn', '22 wt%'], ['Fe', '18 wt%'], ['Co', '0.6 wt%'], ['Ni', '0.4 wt%'], ['Te', 'about 50 ppm, in the lab'], ['Rare earths', 'about 0.2 wt%, in the lab']],
      raman: [['Vernadite', 575, 0.55, 38], ['Vernadite', 640, 0.8, 34], ['Goethite', 243, 0.2, 9], ['Goethite', 299, 0.25, 9], ['Goethite', 385, 0.5, 9], ['Goethite', 550, 0.14, 12], ['Apatite', 965, 0.18, 6]],
      mins: [['Vernadite δ-MnO₂', '575, 640, broad'], ['Goethite FeO(OH)', '385'], ['Carbonate fluorapatite', '965']],
      note: 'Grows 1–5 mm per million years from seawater. Rich in cobalt, tellurium and rare earths, and a layer-by-layer record of ocean chemistry.' },
    { k: 'coral', name: 'Dead coral',
      libs: [['Ca', 393.37, 1], ['Ca', 396.85, 0.9], ['Ca', 422.67, 0.55], ['Ca', 445.48, 0.15], ['Ca', 849.8, 0.3], ['Ca', 854.21, 0.5], ['Ca', 866.21, 0.4], ['Sr', 407.77, 0.3], ['Sr', 421.55, 0.22], ['Sr', 460.73, 0.25], ['Mg', 279.55, 0.15], ['Mg', 280.27, 0.1], ['Mg', 285.21, 0.08], ['C', 247.86, 0.12], ...SEA],
      els: [['Ca', '39 wt%'], ['Sr', '0.79 wt%'], ['Mg', '0.1 wt%'], ['Sr/Ca', '9.0 mmol/mol, a thermometer']],
      raman: [['Aragonite', 1085, 1, 3.5], ['Aragonite', 701, 0.12, 3], ['Aragonite', 705, 0.15, 3], ['Aragonite', 206, 0.3, 6], ['Aragonite', 153, 0.35, 6]],
      mins: [['Aragonite CaCO₃', '153, 206, 1085'], ['Not calcite', 'no 282 or 712 peak']],
      note: 'Skeleton bands record sea temperature (from Sr/Ca) and rainfall (from oxygen isotopes) year by year. The laser fires only on dead rubble.' },
    { k: 'basalt', name: 'Pillow basalt',
      libs: [...FE(0.45), ['Si', 251.61, 0.45], ['Si', 288.16, 0.55], ['Al', 308.22, 0.25], ['Al', 309.27, 0.35], ['Al', 394.4, 0.4], ['Al', 396.15, 0.55], ['Mg', 279.55, 0.5], ['Mg', 280.27, 0.4], ['Mg', 285.21, 0.4], ['Mg', 518.36, 0.2], ['Ca', 393.37, 0.6], ['Ca', 396.85, 0.5], ['Ca', 422.67, 0.35], ['Ti', 334.94, 0.2], ['Ti', 336.12, 0.18], ['K', 766.49, 0.12], ['K', 769.9, 0.08], ...SEA],
      els: [['Si', '23 wt%'], ['Al', '8 wt%'], ['Fe', '8 wt%'], ['Ca', '8 wt%'], ['Mg', '5 wt%'], ['Ti', '0.9 wt%']],
      raman: [['Plagioclase', 508, 0.7, 9], ['Plagioclase', 480, 0.4, 9], ['Augite', 665, 0.5, 11], ['Augite', 1010, 0.45, 11], ['Augite', 325, 0.15, 10], ['Olivine', 824, 0.5, 7], ['Olivine', 856, 0.6, 7], ['Glass', 500, 0.22, 110], ['Glass', 980, 0.18, 110]],
      mins: [['Plagioclase feldspar', '508'], ['Augite pyroxene', '665, 1010'], ['Olivine', '824, 856'], ['Volcanic glass', 'broad']],
      note: 'New ocean floor. As it cools, its magnetite locks in the direction of the Earth’s field, writing the magnetic stripes.' },
    { k: 'serp', name: 'Serpentinite',
      libs: [...FE(0.3), ['Mg', 279.55, 1], ['Mg', 280.27, 0.85], ['Mg', 285.21, 0.7], ['Mg', 383.83, 0.3], ['Mg', 382.94, 0.2], ['Mg', 518.36, 0.4], ['Mg', 517.27, 0.3], ['Si', 288.16, 0.5], ['Si', 251.61, 0.4], ['Ni', 341.48, 0.1], ['Ni', 352.45, 0.12], ['Cr', 425.43, 0.12], ['Cr', 427.48, 0.1], ['Ca', 393.37, 0.2], ['Ca', 396.85, 0.16], ...SEA],
      els: [['Mg', '23 wt%'], ['Si', '19 wt%'], ['Fe', '5 wt%'], ['Cr', '0.3 wt%'], ['Ni', '0.25 wt%'], ['Water', 'about 12 wt%, locked in the crystals']],
      raman: [['Serpentine', 690, 1, 9], ['Serpentine', 388, 0.6, 9], ['Serpentine', 233, 0.35, 9], ['Serpentine', 1096, 0.1, 10], ['Magnetite', 668, 0.3, 18], ['Brucite', 443, 0.25, 7], ['Brucite', 280, 0.12, 7]],
      mins: [['Serpentine (lizardite)', '233, 388, 690'], ['Brucite Mg(OH)₂', '443'], ['Magnetite Fe₃O₄', '668']],
      note: 'Mantle rock that met seawater. The reaction makes hydrogen and methane without life, and may have fed life’s first metabolism.' },
    { k: 'sand', name: 'Mineral sand',
      libs: [...FE(0.5), ['Ti', 334.94, 0.8], ['Ti', 336.12, 0.7], ['Ti', 337.28, 0.5], ['Ti', 498.17, 0.45], ['Ti', 499.11, 0.4], ['Zr', 339.2, 0.45], ['Zr', 343.82, 0.5], ['Zr', 349.62, 0.4], ['Zr', 360.12, 0.35], ['Ce', 413.38, 0.12], ['Ce', 418.66, 0.1], ['La', 408.67, 0.1], ['La', 433.37, 0.08], ['Th', 401.91, 0.08], ['Si', 288.16, 0.35], ['Si', 251.61, 0.3], ...SEA],
      els: [['Ti', '22 wt%'], ['Fe', '20 wt%'], ['Zr', '4 wt%'], ['Ce', '0.5 wt%'], ['Th', '0.4 wt%'], ['La', '0.25 wt%']],
      raman: [['Zircon', 1008, 1, 5], ['Zircon', 974, 0.25, 5], ['Zircon', 439, 0.35, 6], ['Zircon', 356, 0.4, 6], ['Zircon', 225, 0.2, 6], ['Ilmenite', 680, 0.5, 16], ['Rutile', 612, 0.3, 14], ['Rutile', 447, 0.3, 12], ['Monazite', 970, 0.35, 5], ['Garnet', 916, 0.22, 7]],
      mins: [['Zircon ZrSiO₄', '1008'], ['Ilmenite FeTiO₃', '680'], ['Rutile TiO₂', '447, 612'], ['Monazite (Ce,La,Th)PO₄', '970']],
      note: 'Waves concentrate heavy grains: titanium, zirconium, rare earths and thorium. Single zircon grains can be 4.4 billion years old.' },
    { k: 'fluid', name: 'Vent fluid', range: [900, 4300],
      libs: [['Na', 588.99, 1], ['Na', 589.59, 0.62], ['K', 766.49, 0.35], ['K', 769.9, 0.25], ['Li', 670.78, 0.35], ['Ca', 393.37, 0.45], ['Ca', 396.85, 0.35], ['Ca', 422.67, 0.2], ['Mn', 403.08, 0.15], ['Fe', 371.99, 0.1], ['Ba', 455.4, 0.08], ['Sr', 407.77, 0.06], ['H', 656.28, 0.6], ['O', 777.42, 0.4]],
      els: [['Li', '30× seawater'], ['K', '2× seawater'], ['Ca', '3× seawater'], ['Mn', 'about 100,000× seawater'], ['Mg', 'almost none: hot rock removes it']],
      raman: [['Sulfate', 981, 0.2, 5], ['CO₂', 1285, 0.15, 6], ['CO₂', 1388, 0.25, 6], ['Water', 1640, 0.2, 55], ['H₂S', 2590, 0.35, 12], ['Methane', 2917, 0.6, 9], ['Water', 3250, 0.9, 170], ['Water', 3420, 1, 170], ['Hydrogen', 4155, 0.3, 10]],
      mins: [['Methane', '2917'], ['Hydrogen sulfide', '2590'], ['Carbon dioxide', '1285, 1388'], ['Hydrogen', '4155'], ['Sulfate from seawater', '981']],
      note: 'Read from a distance and bottled gas-tight; its helium-3, left from the Earth’s formation, is measured ashore.' }
  ];

  /* Signature matrix. Columns: sonar, chemistry, magnetics, voltage (SP and EM), gamma, eyes, laser lab. 0 to 3. */
  const MX_COLS = [['Sonar', 'Sonar: multibeam, imaging sonar, sub-bottom profiler'], ['Chem', 'Water chemistry: turbidity, Eh, gases'], ['Mag', 'Magnetometers'], ['Volt', 'Self-potential and transient electromagnetics'], ['Gamma', 'Gamma spectrometer'], ['Eyes', 'Cameras, hyperspectral imager, laser scanner'], ['Laser', 'LIBS, Raman and XRF on the arm']];
  const MATRIX = [
    { name: 'Active vent sulfides', v: [2, 3, 3, 2, 1, 3, 3],
      what: '350 °C fluid builds chimneys of copper, zinc and iron sulfides, often with gold and silver.',
      clues: ['Chimneys 5–40 m tall on sonar images; plumes as echoes in the water column', 'Turbidity up 0.01–0.3 NTU, Eh down 10–100 mV, methane and hydrogen up 10–1,000 times, water 0.01–0.1 K warmer', 'A 200–1,000 nT magnetic low where hot fluid has destroyed the magnetite', '−10 to −50 mV of self-potential; strongly conductive', 'A little extra radium, in barite', 'Black smoke, white bacterial mats, tubeworms and swarms of shrimp', 'LIBS Cu 324.8, Zn 334.5, Fe 372.0 nm; Raman chalcopyrite 293 cm⁻¹'],
      value: 'Copper, zinc, gold and silver. But active vents are looked at, not mined: their animals live nowhere else.' },
    { name: 'Inactive sulfide mounds', v: [2, 1, 2, 3, 1, 2, 3],
      what: 'Vents that died hundreds to thousands of years ago leave sulfide mounds. No plume betrays them, so they are the hardest to find, and the main future mining target.',
      clues: ['Rounded mounds and toppled chimneys', 'At most a faint Eh signal from diffuse seepage', 'The magnetic low outlives the vent', 'The strongest clue: −20 to −100 mV as the sulfides slowly oxidise, and very conductive', 'Slight, from barite', 'Rust-red oxidised surfaces', 'The same copper and zinc lines, plus goethite at 385 cm⁻¹'],
      value: 'Copper 2–10 wt%, zinc, and gold at grams per tonne. India explores this deposit type on the Central and Southwest Indian Ridges.' },
    { name: 'Cobalt-rich crusts', v: [3, 0, 1, 0, 2, 2, 3],
      what: 'Black pavements up to 25 cm thick on seamount flanks at 800–2,500 m, grown from seawater at 1–5 mm per million years.',
      clues: ['Hard, bright-backscatter pavement; thickness from high-frequency sound', '', 'Weak, mostly from the seamount below', '', 'Raised: crusts collect thorium and radium from seawater', 'Smooth black pavements and knobbly surfaces', 'LIBS Mn 403.1, Co 345.4, Ni 341.5 nm; Raman vernadite near 640 cm⁻¹'],
      value: 'Cobalt, nickel, tellurium, platinum and rare earths, and a record of ocean chemistry including supernova iron-60.' },
    { name: 'Manganese nodules', v: [3, 0, 1, 0, 1, 3, 3],
      what: 'Potato-sized lumps on abyssal plains at 4,000–6,000 m, growing a few millimetres per million years around a shark tooth or a chip of rock.',
      clues: ['Strong backscatter; imaging sonar shows each nodule', '', 'Weak', '', 'Weak, from thorium in the outer layers', 'Photos count nodules per square metre, which gives tonnes per square kilometre', 'LIBS manganese, nickel, copper and cobalt lines'],
      value: 'Nickel, copper, cobalt and manganese for batteries. India’s seabed contract covers 75,000 km² of the Central Indian Ocean Basin.' },
    { name: 'Rare-earth muds', v: [2, 0, 0, 0, 1, 0, 1],
      what: 'Deep red clay with fish-bone fragments that soak up rare earths from seawater, up to about 0.5%.',
      clues: ['The sub-bottom profiler maps the rich layers', '', '', '', 'Slight, from thorium and uranium', '', 'LIBS sees the calcium and phosphorus of fish-bone apatite; rare earths need the shore lab'],
      value: 'Neodymium, dysprosium and terbium for the magnets in motors and wind turbines.' },
    { name: 'Phosphorite', v: [2, 0, 0, 0, 3, 1, 3],
      what: 'Phosphate rock on shelves and seamount tops, formed where cold, nutrient-rich water wells up.',
      clues: ['Hard, nodular gravel beds', '', '', '', 'Strong: phosphorite holds 50–300 ppm uranium (bismuth-214 at 1.76 MeV)', 'Brown nodular crusts', 'LIBS phosphorus 253.6 nm and calcium; Raman apatite at 965 cm⁻¹'],
      value: 'Phosphorus for fertiliser, which no farm can do without, with uranium as a by-product.' },
    { name: 'Heavy-mineral sands', v: [2, 0, 3, 0, 3, 1, 3],
      what: 'Dense grains sorted by waves on beaches and shelves: ilmenite, rutile, zircon, monazite and garnet, sometimes gold, tin or diamonds.',
      clues: ['Ripples and channels on imaging sonar', '', 'Magnetite and ilmenite give magnetic highs', '', 'Strong: monazite thorium (thallium-208 at 2.61 MeV)', 'Dark streaks in the sand', 'LIBS Ti 334.9, Zr 343.8 nm; Raman zircon at 1008 cm⁻¹'],
      value: 'Titanium, zirconium, rare earths and thorium. India’s Kerala and Odisha coasts hold some of the richest.' },
    { name: 'Methane hydrates and seeps', v: [3, 3, 0, 2, 0, 2, 2],
      what: 'Ice that cages methane, stable in cold, high-pressure sediment below about 500 m. Seeps leak methane and feed chemosynthetic life.',
      clues: ['Bubble flares in the water column; a bright reflector at the base of the hydrate on the sub-bottom profiler', 'Methane up 100–10,000 times; oxygen down', '', 'Hydrate is electrically resistive', '', 'White bacterial mats, clam beds, carbonate crusts', 'Raman: methane in hydrate cages at 2,905 and 2,915 cm⁻¹'],
      value: 'A possible fuel, and a climate risk. The Krishna–Godavari basin off eastern India holds thick deposits.' },
    { name: 'Hydrogen and serpentinite', v: [1, 3, 2, 1, 0, 2, 3],
      what: 'Where mantle rock meets seawater it turns into serpentinite and releases hydrogen and methane without life, as at the Lost City vent field.',
      clues: ['White carbonate towers, up to 60 m tall', 'High hydrogen and methane, pH 9–11, little particle plume', 'A magnetic high: the reaction makes magnetite', 'Weak', '', 'White towers, no black smoke', 'Raman serpentine 690 and brucite 443 cm⁻¹; LIBS high magnesium'],
      value: 'Perhaps clean hydrogen one day, and the best natural laboratory for how life began.' },
    { name: 'Living reefs and vent life', v: [2, 1, 0, 0, 0, 3, 0],
      what: 'Reefs hold about a quarter of marine species on under 1% of the seafloor; vents host animals and microbes found nowhere else.',
      clues: ['Healthy reefs are loud with snapping shrimp and fish; the hydrophone scores reef health by sound', 'Oxygen, pH and temperature warn of bleaching', '', '', '', 'Photomosaics and hyperspectral images map live, bleached and dead coral', 'Lasers never touch life; eDNA filters list species from the DNA they shed'],
      value: 'Food and coastal protection for about half a billion people; medicines such as cytarabine (from a sponge) and ziconotide (from a cone snail); heat-proof enzymes from vent microbes.' }
  ];

  /* Resources by depth: lo..hi full range, clo..chi where most is found (m) */
  const RES = [
    { name: 'Coral reefs', short: ['Coral', 'reefs'], kind: 'life', lo: 0, hi: 150, clo: 0, chi: 40, dep: '0–150 m',
      what: 'Living limestone built by coral animals and the algae in their tissue. Reefs feed and shelter about half a billion people, break storm waves and yield medicines.',
      earth: 'Skeleton bands log sea temperature and rainfall year by year; reefs drowned at about 120 m mark the sea level of the last ice age.' },
    { name: 'Heavy-mineral sands', short: ['Mineral', 'sands'], kind: 'metal', lo: 0, hi: 150, clo: 0, chi: 40, dep: '0–150 m, beaches and shelves',
      what: 'Waves sort out dense grains of ilmenite, rutile, zircon, monazite and garnet, sometimes with gold, tin or diamonds. Titanium for pigments and aircraft, zirconium for reactors, rare earths for magnets.',
      earth: 'Zircon survives erosion for billions of years. The oldest grains known, 4.4 billion years old, show that the young Earth already had liquid water.' },
    { name: 'Phosphorite', short: ['Phos-', 'phorite'], kind: 'fert', lo: 50, hi: 1500, clo: 150, chi: 600, dep: '50–1,500 m, shelves and seamount tops',
      what: 'Phosphate rock formed where cold, nutrient-rich water wells up. Phosphorus is the fertiliser no farm can do without, and the rock carries uranium.',
      earth: 'Phosphorite beds track past upwelling, the ocean’s breathing over millions of years.' },
    { name: 'Methane hydrates and seeps', short: ['Methane', 'hydrate'], kind: 'energy', lo: 500, hi: 3500, clo: 800, chi: 2000, dep: '500–3,500 m, continental margins',
      what: 'Methane caged in ice, stable only where it is cold and the pressure is high. A possible fuel and a climate risk; the Krishna–Godavari basin off eastern India holds thick deposits.',
      earth: 'Seep carbonates record past methane releases, which may have helped warm the climate 56 million years ago.' },
    { name: 'Cobalt-rich crusts', short: ['Cobalt', 'crusts'], kind: 'metal', lo: 400, hi: 7000, clo: 800, chi: 2500, dep: '800–2,500 m, seamount flanks',
      what: 'Black pavements up to 25 cm thick that grow from seawater at 1–5 mm per million years. Cobalt, nickel, tellurium, platinum and rare earths for batteries, solar panels and magnets.',
      earth: 'Grown layer by layer, they hold tens of millions of years of ocean chemistry, including iron-60 dust from a supernova 2–3 million years ago.' },
    { name: 'Seafloor massive sulfides', short: ['Sulfides'], kind: 'metal', lo: 500, hi: 4000, clo: 1500, chi: 3700, dep: '500–4,000 m, ridges and volcanic arcs',
      what: 'Copper, zinc, lead, gold and silver sulfides built by hot springs at plate boundaries. India explores them under a seabed contract on the Central and Southwest Indian Ridges.',
      earth: 'Each mound records how seawater circulates through hot new crust, a process that helps set the chemistry of the whole ocean.' },
    { name: 'Serpentinite and natural hydrogen', short: ['Hydrogen', 'rock'], kind: 'energy', lo: 700, hi: 4500, clo: 2000, chi: 3500, dep: '700–4,500 m, slow-spreading ridges',
      what: 'Where mantle rock meets seawater it turns green and releases hydrogen and methane; the rock also carries nickel and chromium. Hydrogen is a clean fuel, if it can ever be tapped.',
      earth: 'Warm alkaline vents such as Lost City make the molecules of metabolism without life: a leading candidate for where life began.' },
    { name: 'Manganese nodules', short: ['Nodules'], kind: 'metal', lo: 3500, hi: 6500, clo: 4000, chi: 5800, dep: '4,000–6,000 m, abyssal plains',
      what: 'Potato-sized lumps of manganese and iron oxide, rich in nickel, copper and cobalt for batteries. India’s seabed contract covers 75,000 km² of the Central Indian Ocean Basin.',
      earth: 'Growing a few millimetres per million years, nodules are among the slowest-forming things on Earth, and record the chemistry of bottom water.' },
    { name: 'Rare-earth muds', short: ['Rare-earth', 'mud'], kind: 'metal', lo: 3500, hi: 6500, clo: 4500, chi: 6000, dep: '4,500–6,000 m, deep basins',
      what: 'Red clay with fish-bone fragments that soak up rare earths from seawater, up to about 0.5%. Neodymium, dysprosium and terbium for motor and wind-turbine magnets.',
      earth: 'Layers of fish debris track how productive the open ocean was over tens of millions of years.' }
  ];
  const KINDS = { life: ['Living resource', '#5fd6c8'], metal: ['Metals', '#ffd27a'], energy: ['Energy', '#ff8a7c'], fert: ['Fertiliser', '#b7a4ff'] };

  /* Earth archives: span of time each can read (years before present) */
  const ARCHIVES = [
    { name: 'Living coral cores', sub: 'temperature and rain, year by year', a: 1, b: 1000 },
    { name: 'Vent chimneys and mounds', sub: 'when vents switched on and off', a: 1, b: 2e5, hot: 1 },
    { name: 'Push cores of sediment', sub: 'microfossils, volcanic ash, dust', a: 10, b: 3e5 },
    { name: 'Drowned fossil reefs', sub: 'sea level through the ice ages', a: 1e4, b: 6e5 },
    { name: 'Iron–manganese crusts', sub: 'ocean chemistry, supernova dust', a: 1e4, b: 7e7 },
    { name: 'Magnetic stripes in lava', sub: 'every reversal of the field', a: 100, b: 1.8e8 },
    { name: 'Microbes from vents and seeps', sub: 'genes reaching back to the first cells', a: 1e6, b: 4.2e9 },
    { name: 'Zircon grains in sand', sub: 'the first continents and oceans', a: 1e6, b: 4.4e9 },
    { name: 'Helium-3 in vent fluid', sub: 'gas from the cloud the Earth formed from', a: 4.3e9, b: 4.57e9, hot: 1 }
  ];
  const EVENTS = [[2e4, 'Ice age: sea 120 m lower'], [2.6e6, 'Supernova dust'], [6.6e7, 'Asteroid ends the dinosaurs'], [1.8e8, 'Oldest ocean floor'], [4.57e9, 'Earth forms']];
  const DISC = [
    { t: 'The seafloor spreads', p: 'In 1963 Vine and Matthews explained the stripes of magnetised lava on either side of mid-ocean ridges: new crust records the Earth’s field as it cools, and the field keeps flipping. It proved plate tectonics, and showed that no ocean floor is older than about 180 million years.', r: 'Ratnakar’s magnetometers map the stripes, and the holes that vents burn into them.' },
    { t: 'Helium from the birth of the Earth', p: 'In 1969 Clarke, Beg and Craig found excess helium-3 in seawater, leaking from the mantle. The Earth makes almost none; it was trapped from the cloud of gas the solar system formed from, 4.57 billion years ago, and is still escaping at ridges and hotspots.', r: 'Gas-tight bottles bring vent fluid home at full pressure for helium isotopes.' },
    { t: 'A supernova’s dust in the crusts', p: 'Iron-60 is radioactive, with a half-life of 2.6 million years, and is made in exploding stars, so any found on Earth must be recent. In 2004 Knie and colleagues found it in a Pacific iron–manganese crust, in a layer about 2.8 million years old.', r: 'Ratnakar finds and cores crusts; the layers are dated ashore.' },
    { t: 'Sea level 120 metres lower', p: 'In 1989 Fairbanks dated drowned corals off Barbados and showed that 20,000 years ago, at the height of the last ice age, so much water was locked in ice sheets that the sea stood about 120 m below today’s level.', r: 'Drowned reef terraces lie on Ratnakar’s path down the slope, at 100–150 m.' },
    { t: 'Our ancestors’ cousins', p: 'In 2015 Spang and colleagues found Asgard archaea in seafloor mud near Loki’s Castle, a vent field in the Arctic Ocean. They carry genes once thought unique to complex cells, and are the closest known relatives of the microbe that gave rise to plants, animals and us.', r: 'eDNA filters and push cores catch the next ones.' },
    { t: 'Chemistry that may have started life', p: 'In 2000 scientists found Lost City, white carbonate towers up to 60 m tall on the Mid-Atlantic Ridge. Its warm alkaline fluid, made by seawater reacting with mantle rock, carries hydrogen and methane made without life: a strong candidate for where life began.', r: 'Hydrogen and methane sensors find such fields; Raman confirms the serpentinite.' }
  ];

  /* Build */
  const FMEA = [
    ['Housing leak', 'Flooded electronics, loss of the robot', 'Leak sensors in every housing', 'Drop weights and surface. Every housing is proof-tested at 1.25× depth each season'],
    ['Battery cell fault', 'Heat, gas, lost power', 'Voltage and temperature of every cell string', 'Disconnect the string and finish on the rest; the 20% reserve is never spent on science'],
    ['Thruster failure', 'Poor control near rock or coral', 'Motor current and speed against command', 'Fly on the other seven; if a vertical thruster fails over a reef, climb away'],
    ['Navigation drift', 'Wrong position, risk to no-touch zones', 'Inertial track against terrain map and acoustic fixes', 'Hold, climb to regain fixes; keep-out zones grow while position is uncertain'],
    ['Trapped or tangled', 'Stuck on the bottom', 'Thrust but no motion', 'Reverse, cut the streamer free at its weak link, then drop weights'],
    ['Total power loss', 'No thrust, no computer', 'Independent safety processor', 'Galvanic timers dissolve and drop the weights with no power; strobe and beacon have their own cells'],
    ['Software fault', 'Wrong decision or freeze', 'Watchdogs; the governor checks every command', 'Governor overrides the planner; repeated faults trigger ascent'],
    ['Lost at the surface', 'Robot not recovered', 'Missed check-in', 'Satellite position every 2 minutes, radio beacon, strobe, 30-day acoustic pinger']
  ];
  const ROAD = [
    { t: 'Reef robot', d: '300 m', p: 'Aluminium housings, buoyancy engine, cameras, hyperspectral imager and chemical nose.', w: 'Proves reef mode, the no-touch coral map and gentle jets on a fringing reef.' },
    { t: 'Deep explorer', d: '3,000 m', p: 'Titanium housings, syntactic foam, inertial navigation, multibeam and the plume-tracking software.', w: 'Proves the three-tier search on a known Indian Ocean vent field, such as Kairei at 2,450 m.' },
    { t: 'Laboratory on the arm', d: 'pressure tank, then sea', p: 'LIBS, Raman and XRF head, tested first in a pressure tank and then on rock beside lab assays of the same samples.', w: 'Proves the laser numbers can be trusted.' },
    { t: 'Full Ratnakar', d: '6,000 m', p: 'Proof test at 1.25× depth, independent design review, then a first campaign on a vent field and a nodule field under national and seabed-authority permits.', w: 'Reaches 98% of the seafloor.' }
  ];
  const REFS = [
    'Fofonoff, N. P. &amp; Millard, R. C. (1983) Algorithms for computation of fundamental properties of seawater. UNESCO Technical Papers in Marine Science 44 (EOS-80).',
    'Saunders, P. M. (1981) Practical conversion of pressure to depth. <i>Journal of Physical Oceanography</i> 11, 573–574.',
    'Mackenzie, K. V. (1981) Nine-term equation for sound speed in the oceans. <i>Journal of the Acoustical Society of America</i> 70, 807–812.',
    'Francois, R. E. &amp; Garrison, G. R. (1982) Sound absorption based on ocean measurements, part II. <i>JASA</i> 72, 1879–1890.',
    'Thorp, W. H. (1967) Analytic description of the low-frequency attenuation coefficient. <i>JASA</i> 42, 270.',
    'Wenz, G. M. (1962) Acoustic ambient noise in the ocean: spectra and sources. <i>JASA</i> 34, 1936–1956.',
    'Stojanovic, M. (2007) On the relationship between capacity and distance in an underwater acoustic communication channel. <i>ACM SIGMOBILE Mobile Computing and Communications Review</i> 11(4), 34–43.',
    'Young, W. C., Budynas, R. G. &amp; Sadegh, A. M. (2012) <i>Roark’s Formulas for Stress and Strain</i>, 8th ed. McGraw-Hill (spheres, flat plates).',
    'Windenburg, D. F. &amp; Trilling, C. (1934) Collapse by instability of thin cylindrical shells under external pressure. <i>Transactions of the ASME</i> 56, 819–825.',
    'Morton, B. R., Taylor, G. I. &amp; Turner, J. S. (1956) Turbulent gravitational convection from maintained and instantaneous sources. <i>Proceedings of the Royal Society A</i> 234, 1–23.',
    'German, C. R. et al. (2008) Hydrothermal exploration with the Autonomous Benthic Explorer. <i>Deep-Sea Research I</i> 55, 203–219.',
    'Caratori Tontini, F. et al. (2012) Crustal magnetization of Brothers volcano, New Zealand, measured by autonomous underwater vehicles. <i>Economic Geology</i> 107, 1571–1581.',
    'Pope, R. M. &amp; Fry, E. S. (1997) Absorption spectrum (380–700 nm) of pure water. <i>Applied Optics</i> 36, 8710–8723.',
    'Morel, A. et al. (2007) Optical properties of the “clearest” natural waters. <i>Limnology and Oceanography</i> 52, 217–229.',
    'Hubbell, J. H. &amp; Seltzer, S. M. (2004) X-ray mass attenuation coefficients. NIST Standard Reference Database 126.',
    'Kramida, A. et al. NIST Atomic Spectra Database (LIBS line wavelengths).',
    'Lafuente, B. et al. (2015) The power of databases: the RRUFF project (Raman peak positions).',
    'Thornton, B. et al. (2015) Development of a deep-sea laser-induced breakdown spectrometer for in situ multi-element chemical analysis. <i>Deep-Sea Research I</i> 95, 20–36.',
    'Brewer, P. G. et al. (2004) Development of a laser Raman spectrometer for deep-ocean science. <i>Deep-Sea Research I</i> 51, 739–753.',
    'Hein, J. R. et al. (2013) Deep-ocean mineral deposits as a source of critical metals for high- and green-technology applications. <i>Ore Geology Reviews</i> 51, 1–14.',
    'Petersen, S. et al. (2016) News from the seabed: geological characteristics and resource potential of deep-sea mineral resources. <i>Marine Policy</i> 70, 175–187.',
    'Kato, Y. et al. (2011) Deep-sea mud in the Pacific Ocean as a potential resource for rare-earth elements. <i>Nature Geoscience</i> 4, 535–539.',
    'Vine, F. J. &amp; Matthews, D. H. (1963) Magnetic anomalies over oceanic ridges. <i>Nature</i> 199, 947–949.',
    'Clarke, W. B., Beg, M. A. &amp; Craig, H. (1969) Excess ³He in the sea: evidence for terrestrial primordial helium. <i>Earth and Planetary Science Letters</i> 6, 213–220.',
    'Knie, K. et al. (2004) ⁶⁰Fe anomaly in a deep-sea manganese crust and implications for a nearby supernova source. <i>Physical Review Letters</i> 93, 171103.',
    'Fairbanks, R. G. (1989) A 17,000-year glacio-eustatic sea level record. <i>Nature</i> 342, 637–642.',
    'Corliss, J. B. et al. (1979) Submarine thermal springs on the Galápagos Rift. <i>Science</i> 203, 1073–1083.',
    'Kelley, D. S. et al. (2001) An off-axis hydrothermal vent field near the Mid-Atlantic Ridge at 30° N. <i>Nature</i> 412, 145–149.',
    'Spang, A. et al. (2015) Complex archaea that bridge the gap between prokaryotes and eukaryotes. <i>Nature</i> 521, 173–179.',
    'Takai, K. et al. (2008) Cell proliferation at 122 °C and isotopically heavy CH₄ production by a hyperthermophilic methanogen under high-pressure cultivation. <i>PNAS</i> 105, 10949–10954.',
    'Hughes, T. P. et al. (2017) Global warming and recurrent mass bleaching of corals. <i>Nature</i> 543, 373–377.',
    'Sigwart, J. D. et al. (2019) Red Listing can protect deep-sea biodiversity. <i>Nature Ecology &amp; Evolution</i> 3, 1134.',
    'United Nations Convention on the Law of the Sea (1982); Nagoya Protocol (2010); Agreement on Marine Biological Diversity of Areas beyond National Jurisdiction (2023); CITES Appendix II.'
  ];

  /* The detailed 3D CAD model (a separate artifact), read off its mass tab on 6 December 2026 and grouped
     like the concept budget. Working state: descent weights dropped. [kg, litres displaced]
     Served from the repository (GitHub Pages or a local server), the model sits beside this page in cad/
     and the links go there; anywhere else they go to the hosted copy. */
  const inRepo = typeof location !== 'undefined' && /(^|\.)github\.io$|^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  const CAD = {
    url: inRepo ? 'cad/' : 'https://claude.ai/artifact/9EWfo7havU2rEqcozbQwT6',
    parts: 2042, assemblies: 57, launchKg: 2000.0, launchL: 1834.9, descentKg: 121.0, workNet: 4.1,
    length: 4.97, beam: 1.32, height: 1.18, mastTop: 1.79,
    groups: {
      Structure: [274.8, 146.8], 'Navigation and comms': [76.8, 32.7], Propulsion: [95.0, 34.8],
      'Survey sensors': [180.3, 82.5], Sampling: [68.0, 20.1], 'Buoyancy control': [198.0, 78.2],
      'Pressure housings': [153.5, 117.4], Energy: [184.2, 89.5], Buoyancy: [648.2, 1217.6]
    }
  };

  root.RTKC = { PARTS, PART_ORDER, SENSES, SAMPLES, MX_COLS, MATRIX, RES, KINDS, ARCHIVES, EVENTS, DISC, FMEA, ROAD, REFS, CAD };
})(typeof self !== 'undefined' ? self : this);
