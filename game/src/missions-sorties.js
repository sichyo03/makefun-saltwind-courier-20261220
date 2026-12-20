'use strict';
/* Saltwind Courier — the nine sorties, three aircraft, and the archipelago.
   Every ring is fuel. Every landing banks your score. A crash loses the sortie. */
window.SW = window.SW || {};
(function (SW) {

  /* Three mail planes. Stats are real: they drive the flight model. */
  SW.AIRCRAFT = [
    { id: 'kestrel', name: 'KESTREL', role: 'balanced courier',
      maxSpeedKt: 178, agility: 1.0, fuelTank: 100, burnRate: 1.0, stallKt: 62,
      body: '#1f8a8c', wing: '#f2e3c2', accent: '#e4572e', spanPx: 356, tail: 'twin' },
    { id: 'dart', name: 'DART', role: 'fast + thirsty',
      maxSpeedKt: 212, agility: 1.35, fuelTank: 78, burnRate: 1.45, stallKt: 71,
      body: '#c73e2e', wing: '#f6f0e2', accent: '#20304f', spanPx: 308, tail: 'single' },
    { id: 'mule', name: 'MULE', role: 'slow + frugal',
      maxSpeedKt: 146, agility: 0.78, fuelTank: 132, burnRate: 0.68, stallKt: 54,
      body: '#e0a51f', wing: '#2e5e4e', accent: '#7a3b1d', spanPx: 398, tail: 'twin' }
  ];

  /* Nine sorties, 45 rings in total, four verbs: rings, cargo, rescue, storm. */
  SW.SORTIES = [
    { n: 1, name: 'First Post',      verb: 'rings',  rings: 9, windKt: 4,  windFrom: 270,
      fuel: 62, par: 1500, brief: 'Nine dusk rings up the home coast. Land to bank.' },
    { n: 2, name: 'Harbour Lights',  verb: 'rings',  rings: 6, windKt: 8,  windFrom: 240,
      fuel: 58, par: 1100, brief: 'Six rings over the lit village. Mind the crosswind.' },
    { n: 3, name: 'Medicine Drop',   verb: 'cargo',  rings: 5, windKt: 10, windFrom: 300,
      fuel: 60, par: 1300, brief: 'Thread five rings, then drop the crate on the beach target.' },
    { n: 4, name: 'Lighthouse Run',  verb: 'rescue', rings: 5, windKt: 12, windFrom: 200,
      fuel: 56, par: 1250, brief: 'Five rings, then a low slow pass by the lighthouse keeper.' },
    { n: 5, name: 'Volcano Circuit', verb: 'rings',  rings: 4, windKt: 14, windFrom: 320,
      fuel: 54, par: 1000, brief: 'Four high rings around the smoking cone. Thin air, fat bonus.' },
    { n: 6, name: 'Ferry Post',      verb: 'cargo',  rings: 4, windKt: 16, windFrom: 250,
      fuel: 58, par: 1150, brief: 'Four rings and a crate for the ferry dock. Wind pushes the chute.' },
    { n: 7, name: 'Night Boat',      verb: 'rescue', rings: 4, windKt: 15, windFrom: 180,
      fuel: 52, par: 1100, brief: 'Four rings, then find the boat flare and pass low and slow.' },
    { n: 8, name: 'Squall Line',     verb: 'rings',  rings: 4, windKt: 22, windFrom: 290,
      fuel: 55, par: 1050, brief: 'Four rings through the squall. Push for fuel or land and bank?' },
    { n: 9, name: 'Storm Final',     verb: 'storm',  rings: 4, windKt: 28, windFrom: 265,
      fuel: 60, par: 1400, brief: 'Rain, a hard crosswind, four rings, one precision landing.' }
  ];

  SW.TOTAL_RINGS = SW.SORTIES.reduce(function (sum, s) { return sum + s.rings; }, 0);

  /* The archipelago in world feet. x east, z north, alt up. Home runway runs
     north from the south shore; two island strips also accept a banking landing. */
  SW.ISLANDS = [
    { name: 'Home Isle',   x: -1900, z: 3000,  r: 3600, h: 460, seed: 11 },
    { name: 'Village Isle', x: -5200, z: 7600, r: 2600, h: 640, seed: 23 },
    { name: 'Lighthouse Point', x: 4300, z: 9200, r: 1900, h: 300, seed: 37 },
    { name: 'Volcano Isle', x: 6200, z: 15600, r: 3400, h: 1650, seed: 41, volcano: true },
    { name: 'Ferry Isle',  x: -4600, z: 14200, r: 2300, h: 420, seed: 53 },
    { name: 'North Cay',   x: 600,   z: 19600, r: 2100, h: 380, seed: 67 }
  ];

  SW.RUNWAYS = [
    { name: 'HOME STRIP', x: 0,     z0: -400,  z1: 7300,  halfWidth: 120 },
    { name: 'FERRY STRIP', x: -4600, z0: 12600, z1: 15600, halfWidth: 105 },
    { name: 'NORTH STRIP', x: 600,   z0: 18300, z1: 20900, halfWidth: 105 }
  ];

  SW.VILLAGE = { x: -4700, z: 7200 };
  SW.LIGHTHOUSE = { x: 4050, z: 9050, heightFt: 260 };
  SW.BOAT = { x: 2600, z: 12400 };
  SW.CARGO_TARGETS = {
    3: { x: -3950, z: 8100, label: 'BEACH TARGET' },
    6: { x: -4250, z: 13350, label: 'FERRY DOCK' }
  };

  /* Deterministic coastline wobble so every visit sees the same islands. */
  function coastRadius(island, angle) {
    var s = island.seed;
    var w = 1
      + 0.16 * Math.sin(angle * 3 + s)
      + 0.11 * Math.sin(angle * 5 + s * 1.7)
      + 0.07 * Math.sin(angle * 8 + s * 0.6);
    return island.r * w;
  }
  SW.coastRadius = coastRadius;

  function islandOutline(island, scale) {
    var pts = [];
    for (var i = 0; i < 42; i++) {
      var a = (i / 42) * Math.PI * 2;
      var r = coastRadius(island, a) * (scale || 1);
      pts.push({ x: island.x + Math.cos(a) * r, z: island.z + Math.sin(a) * r, alt: 0 });
    }
    return pts;
  }
  SW.islandOutline = islandOutline;

  /* Smooth cone height per island; the runway corridor is flattened. */
  function terrainHeightAt(x, z) {
    var best = 0;
    for (var i = 0; i < SW.ISLANDS.length; i++) {
      var isl = SW.ISLANDS[i];
      var dx = x - isl.x, dz = z - isl.z;
      var d = Math.sqrt(dx * dx + dz * dz);
      var r = coastRadius(isl, Math.atan2(dz, dx));
      if (d < r) {
        var t = 1 - d / r;
        var h = isl.h * t * t * (3 - 2 * t);
        if (h > best) best = h;
      }
    }
    for (var j = 0; j < SW.RUNWAYS.length; j++) {
      var rw = SW.RUNWAYS[j];
      if (Math.abs(x - rw.x) < rw.halfWidth + 260 && z > rw.z0 - 300 && z < rw.z1 + 300) {
        best = Math.min(best, 6);
      }
    }
    return best;
  }
  SW.terrainHeightAt = terrainHeightAt;

  function runwayAt(x, z) {
    for (var i = 0; i < SW.RUNWAYS.length; i++) {
      var rw = SW.RUNWAYS[i];
      if (Math.abs(x - rw.x) <= rw.halfWidth && z >= rw.z0 && z <= rw.z1) return rw;
    }
    return null;
  }
  SW.runwayAt = runwayAt;

  /* Ring course for a sortie: a climbing weave north through the islands,
     curving back toward a strip so landing to bank is always a real choice. */
  function buildRingCourse(sortie) {
    var rings = [];
    var spacing = sortie.n === 1 ? 1150 : 1750;
    for (var i = 0; i < sortie.rings; i++) {
      var z = 2400 + i * spacing;
      var weave = Math.sin(i * 0.95 + sortie.n * 0.7) * 820;
      var alt = 620 + (i % 3) * 260 + (sortie.verb === 'storm' ? -120 : 0);
      if (sortie.n === 5) alt = 1500 + (i % 2) * 420; /* volcano circuit flies high */
      rings.push({ x: weave, z: z, alt: alt, radius: 205, done: false, missed: false });
    }
    return rings;
  }
  SW.buildRingCourse = buildRingCourse;

  function sortieObjectiveText(sortie, state) {
    if (state.phase === 'rings') {
      return 'RING ' + (state.ringIndex + 1) + '/' + sortie.rings + '  +6 FUEL';
    }
    if (state.phase === 'cargo') return 'DROP THE CRATE ON THE TARGET  [SPACE]';
    if (state.phase === 'rescue') return 'LOW + SLOW PAST THE MARKER';
    return 'LAND TO BANK ' + state.sortieScore + ' PTS';
  }
  SW.sortieObjectiveText = sortieObjectiveText;

})(window.SW);
