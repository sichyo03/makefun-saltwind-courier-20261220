// world-terrain.js — coastline, heightfield, peaks, runway, village, lighthouse.
// One analytic height function drives both the rendered mesh and collisions,
// so what you see is exactly what you can hit.
(function () {
  'use strict';
  var KL = window.KL = window.KL || {};

  KL.clamp = function (v, a, b) { return v < a ? a : (v > b ? b : v); };
  KL.lerp = function (a, b, t) { return a + (b - a) * t; };
  KL.smooth = function (a, b, v) {
    var t = KL.clamp((v - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  // Deterministic hash -> [0,1). Same world every load, every screenshot.
  KL.hash = function (x, z) {
    var n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
    return n - Math.floor(n);
  };
  KL.deg = function (r) { return r * 180 / Math.PI; };
  KL.rad = function (d) { return d * Math.PI / 180; };

  // ---- geography -------------------------------------------------------
  // Sea is west (negative x). Coastline wanders with z. A mountain wall
  // guards the east and north; a canyon cuts through it to the north-east.
  // The home strip sits on a flattened plateau at the origin, heading north.
  var PEAKS = [
    // x, z, height, radius
    [2600, 1400, 720, 1500], [3400, 300, 820, 1700], [2900, -1200, 640, 1400],
    [1800, 2900, 780, 1600], [600, 3600, 700, 1500], [-700, 3900, 560, 1400],
    [4200, 1900, 900, 1900], [1500, -2600, 520, 1300], [3300, -2600, 760, 1600],
    [-1900, 3300, 430, 1200], [900, 2100, 380, 900], [2100, 600, 420, 950]
  ];
  KL.PEAKS = PEAKS;
  KL.SEA_Y = 0;
  KL.RUNWAY = { x: 0, z: 0, y: 18, halfW: 23, halfL: 720, headingDeg: 360 };

  KL.shoreX = function (z) {
    return -1050 + 320 * Math.sin(z * 0.00055 + 1.1) + 140 * Math.sin(z * 0.0016);
  };

  function rawHeight(x, z) {
    var shore = KL.shoreX(z);
    var inland = x - shore; // metres east of the waterline
    // rolling coastal hills
    var h = 26
      + 34 * Math.sin(x * 0.0011 + 2.0) * Math.cos(z * 0.0009)
      + 20 * Math.sin(x * 0.0027 - z * 0.0019)
      + 9 * Math.sin(x * 0.008 + z * 0.006);
    // land rises away from the shore
    h += 112 * KL.smooth(0, 2600, inland);
    // mountain peaks (gaussian) — tallest peak wins, they don't stack
    var peakH = 0;
    for (var i = 0; i < PEAKS.length; i++) {
      var p = PEAKS[i], dx = x - p[0], dz = z - p[1], r = p[3];
      var d2 = (dx * dx + dz * dz) / (r * r);
      if (d2 < 4) peakH = Math.max(peakH, p[2] * Math.exp(-d2 * 1.9));
    }
    h += peakH;
    // canyon: a carved valley running north-east between the peaks
    var canyonDist = Math.abs((z - 900) - 0.55 * (x - 1200));
    var canyonMask = KL.smooth(500, 1500, x) * KL.smooth(4300, 2600, z);
    h -= 430 * Math.exp(-(canyonDist * canyonDist) / (2 * 430 * 430)) * canyonMask;
    // seabed falls away west of the shore
    if (inland < 0) h = KL.lerp(14, -46, KL.smooth(0, -900, inland)) + 4 * Math.sin(z * 0.004);
    else h = Math.max(h, 6 + inland * 0.012);
    return h;
  }

  KL.terrainHeight = function (x, z) {
    var h = rawHeight(x, z);
    // flatten the airfield plateau (runway + apron + village shelf)
    var dx = Math.max(Math.abs(x - KL.RUNWAY.x) - 270, 0);
    var dz = Math.max(Math.abs(z - KL.RUNWAY.z) - 1280, 0);
    var d = Math.sqrt(dx * dx + dz * dz);
    var t = KL.smooth(0, 680, d);
    return KL.lerp(KL.RUNWAY.y, h, t);
  };

  KL.slopeAt = function (x, z) {
    var e = 26;
    var dx = KL.terrainHeight(x + e, z) - KL.terrainHeight(x - e, z);
    var dz = KL.terrainHeight(x, z + e) - KL.terrainHeight(x, z - e);
    return Math.sqrt(dx * dx + dz * dz) / (2 * e);
  };

  // ---- placed features (deterministic) ---------------------------------
  // Pine forest: jittered grid, kept off the strip, shore and high rock.
  KL.trees = [];
  (function plantForest() {
    for (var gx = -700; gx < 4600; gx += 150) {
      for (var gz = -3400; gz < 4400; gz += 150) {
        var x = gx + (KL.hash(gx, gz) - 0.5) * 120;
        var z = gz + (KL.hash(gz, gx * 1.7) - 0.5) * 120;
        if (Math.abs(x) < 330 && Math.abs(z) < 1150) continue;      // airfield
        if (x < KL.shoreX(z) + 130) continue;                        // beach/sea
        var h = KL.terrainHeight(x, z);
        if (h < 24 || h > 430) continue;
        if (KL.slopeAt(x, z) > 0.55) continue;
        if (KL.hash(x * 3.1, z * 2.3) < 0.34) continue;              // clearings
        KL.trees.push({ x: x, z: z, y: h, s: 0.75 + KL.hash(x, z * 5) * 0.9, tone: KL.hash(z, x) });
      }
    }
  })();

  // Village of lit cottages on the shelf south-west of the strip.
  KL.houses = [];
  (function buildVillage() {
    for (var i = 0; i < 46; i++) {
      var a = KL.hash(i * 7.3, 3.1) * Math.PI * 2;
      var r = 60 + KL.hash(i * 3.7, 9.4) * 330;
      var x = -520 + Math.cos(a) * r * 1.25;
      var z = -1250 + Math.sin(a) * r;
      if (Math.abs(x) < 300 && Math.abs(z) < 1050) continue;
      KL.houses.push({
        x: x, z: z, y: KL.terrainHeight(x, z),
        w: 13 + KL.hash(i, 1) * 9, d: 11 + KL.hash(i, 2) * 7,
        h: 8 + KL.hash(i, 3) * 5, rot: KL.hash(i, 4) * Math.PI,
        lit: 0.55 + KL.hash(i, 5) * 0.45
      });
    }
  })();

  // Lighthouse on the headland west of the field.
  KL.lighthouse = (function () {
    var z = 620, x = KL.shoreX(z) + 60;
    return { x: x, z: z, y: Math.max(KL.terrainHeight(x, z), 10), h: 62 };
  })();

  // Soft cloud billboards drifting over coast and peaks.
  KL.clouds = [];
  (function seedClouds() {
    for (var i = 0; i < 34; i++) {
      KL.clouds.push({
        x: -3200 + KL.hash(i * 11, 1) * 7600,
        z: -3200 + KL.hash(i * 13, 2) * 7800,
        y: 780 + KL.hash(i * 17, 3) * 460,
        r: 190 + KL.hash(i * 19, 4) * 300,
        puffs: 4 + Math.floor(KL.hash(i, 8) * 4),
        seed: i * 3.7
      });
    }
  })();

  // Water glitter sparkles, anchored to the sea surface.
  KL.glitter = [];
  (function seedGlitter() {
    for (var i = 0; i < 520; i++) {
      var z = -4200 + KL.hash(i * 23, 6) * 8800;
      var x = KL.shoreX(z) - 60 - KL.hash(i * 29, 7) * 3600;
      KL.glitter.push({ x: x, z: z, ph: KL.hash(i, 9) * 6.28, s: 0.6 + KL.hash(i, 10) });
    }
  })();
})();
