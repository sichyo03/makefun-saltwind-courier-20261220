// missions-sorties.js — 12 sorties, 58 mail rings, 3 aircraft, grading.
// Every sortie has a different goal: threading, cargo drops, a low rescue
// pass, a canyon run, a night landing, a storm crosswind final, and more.
(function () {
  'use strict';
  var KL = window.KL;

  KL.AIRCRAFT = [
    {
      id: 'k2', name: 'K-2 KESTREL', role: 'All-round mail plane',
      maxKt: 148, cruiseKt: 118, stallKt: 54, tank: 100, agility: 1.0,
      bars: { speed: 0.62, tank: 0.66, agility: 0.68 },
      note: 'Forgiving stall, honest tank. The line\'s workhorse.'
    },
    {
      id: 's9', name: 'S-9 SWIFT', role: 'Fast courier, thirsty',
      maxKt: 178, cruiseKt: 142, stallKt: 63, tank: 68, agility: 1.38,
      bars: { speed: 0.95, tank: 0.38, agility: 0.96 },
      note: 'Clean rings at speed pay double — if the tank lasts.'
    },
    {
      id: 'h4', name: 'H-4 HAULER', role: 'Heavy cargo lifter',
      maxKt: 122, cruiseKt: 98, stallKt: 47, tank: 150, agility: 0.72,
      bars: { speed: 0.4, tank: 1.0, agility: 0.42 },
      note: 'Slow, stable, sips fuel. Built for storm finals.'
    }
  ];

  // rings: [x, z, altitude] centres. Counts sum to 58 across the board.
  KL.SORTIES = [
    {
      name: 'Dawn Mail Run', type: 'rings', night: 0.05, windKt: 6, windFrom: 270,
      goal: 'Thread 3 rings up the coast, then land to bank',
      brief: 'First light, calm air. Learn the line: every ring is +6 fuel.',
      start: { x: -150, z: -1500, y: 250, heading: 352, speedKt: 112, fuel: 72 },
      rings: [[-520, -350, 255], [-880, 480, 275], [-640, 1350, 250]],
      par: 620
    },
    {
      name: 'Lighthouse Circuit', type: 'rings', night: 0.22, windKt: 9, windFrom: 250,
      goal: 'Round the lighthouse through 4 rings',
      brief: 'Keep the beam on your left. Clean rings at 90–140 kt pay ×2.',
      start: { x: -200, z: -1600, y: 240, heading: 340, speedKt: 114, fuel: 70 },
      rings: [[-820, -700, 230], [-1180, 180, 255], [-860, 1050, 235], [-260, 620, 210]],
      par: 820
    },
    {
      name: 'Village Post', type: 'rings', night: 0.3, windKt: 8, windFrom: 300,
      goal: 'Low over the lit cottages: 4 rings, gentle hands',
      brief: 'The village watches from below. Low and slow near the roofs.',
      start: { x: 350, z: -2100, y: 300, heading: 335, speedKt: 108, fuel: 68 },
      rings: [[-420, -1500, 185], [-680, -950, 175], [-260, -480, 195], [260, 250, 225]],
      par: 830
    },
    {
      name: 'Cargo Drop: Kestrel Cove', type: 'drop', night: 0.35, windKt: 11, windFrom: 265,
      goal: '5 rings, then SPACE to drop the crate on the flare',
      brief: 'Medicine for the cove. Lead the target — the crate drifts with wind.',
      start: { x: 250, z: -1900, y: 330, heading: 345, speedKt: 116, fuel: 78 },
      rings: [[-300, -1150, 300], [-760, -500, 285], [-980, 250, 270], [-760, 950, 255], [-420, 1500, 240]],
      target: { x: -560, z: 1980, r: 95, label: 'DROP ZONE' },
      par: 1250
    },
    {
      name: 'Low Rescue Pass', type: 'rescue', night: 0.45, windKt: 13, windFrom: 280,
      goal: 'Descend through 4 rings to a low pass over the flare',
      brief: 'A boat is on the rocks. Get low, get slow, mark the spot.',
      start: { x: 100, z: -1700, y: 380, heading: 338, speedKt: 118, fuel: 74 },
      rings: [[-480, -800, 320], [-900, -60, 240], [-1120, 700, 150], [-1180, 1280, 92]],
      target: { x: -1240, z: 1680, r: 110, label: 'RESCUE MARK' },
      par: 1050
    },
    {
      name: 'Canyon Run', type: 'rings', night: 0.4, windKt: 10, windFrom: 90,
      goal: '5 rings threading the north-east canyon',
      brief: 'Walls both sides, river below. Bank early, throttle is life.',
      start: { x: 500, z: -600, y: 430, heading: 38, speedKt: 122, fuel: 82 },
      rings: [[1250, 650, 430], [1750, 1150, 450], [2250, 1600, 475], [2750, 2000, 505], [3250, 2380, 545]],
      par: 1180
    },
    {
      name: 'Mountain Pass', type: 'rings', night: 0.5, windKt: 15, windFrom: 320,
      goal: 'Climb 5 rings over the snow saddle — watch your energy',
      brief: 'Thin air, big peaks. Climbing bleeds speed; dive to buy it back.',
      start: { x: 300, z: -900, y: 420, heading: 25, speedKt: 126, fuel: 88 },
      rings: [[1100, 150, 560], [1750, 950, 700], [2050, 1750, 820], [1500, 2550, 760], [650, 3050, 620]],
      par: 1220
    },
    {
      name: 'Coastal Sprint', type: 'rings', night: 0.28, windKt: 12, windFrom: 240,
      goal: '6 low rings at speed along the surf line',
      brief: 'Flat out over the glitter. Clean and fast is where the money is.',
      start: { x: -350, z: -2600, y: 170, heading: 355, speedKt: 138, fuel: 76 },
      rings: [[-760, -1800, 150], [-980, -1000, 140], [-1080, -200, 145], [-1020, 650, 150], [-820, 1450, 160], [-480, 2150, 190]],
      par: 1450
    },
    {
      name: 'Heavy Haul', type: 'drop', night: 0.55, windKt: 14, windFrom: 290,
      goal: '4 rings and a heavy drop — fuel is tight, plan it',
      brief: 'The Hauler earns its keep here. Every ring is +6 fuel; take them all.',
      start: { x: 450, z: -2200, y: 360, heading: 330, speedKt: 104, fuel: 58 },
      rings: [[-150, -1400, 330], [-700, -700, 310], [-950, 150, 295], [-700, 1000, 280]],
      target: { x: -480, z: 1620, r: 90, label: 'HEAVY DROP' },
      par: 1100
    },
    {
      name: 'Night Landing', type: 'night', night: 0.92, windKt: 8, windFrom: 270,
      goal: '6 rings in the dark, then land on the lights',
      brief: 'Village windows, runway edge lights, PAPI. Trust the instruments.',
      start: { x: -250, z: -2300, y: 420, heading: 350, speedKt: 112, fuel: 84 },
      rings: [[-700, -1400, 380], [-1000, -500, 350], [-900, 500, 330], [-450, 1250, 310], [150, 1500, 300], [420, 700, 280]],
      par: 1400
    },
    {
      name: 'Storm Crosswind Final', type: 'storm', night: 0.62, windKt: 24, windFrom: 262,
      goal: '6 rings in a gale, then a crosswind landing',
      brief: '24 kt across the strip. Crab into it, kick straight at the flare.',
      start: { x: 600, z: -2400, y: 460, heading: 332, speedKt: 124, fuel: 90 },
      rings: [[-100, -1600, 420], [-750, -900, 390], [-1050, -50, 360], [-850, 800, 335], [-300, 1450, 315], [300, 1100, 295]],
      par: 1500
    },
    {
      name: 'Grand Dusk Tour', type: 'drop', night: 0.48, windKt: 16, windFrom: 275,
      goal: '6 rings, one drop, one landing — the whole line',
      brief: 'Coast, canyon mouth, village, home. Bank it all or push for glory.',
      start: { x: 200, z: -2500, y: 400, heading: 345, speedKt: 120, fuel: 92 },
      rings: [[-600, -1650, 360], [-1050, -750, 340], [-1100, 250, 330], [-700, 1150, 360], [250, 1650, 430], [1050, 1150, 470]],
      target: { x: 1500, z: 700, r: 95, label: 'FINAL DROP' },
      par: 1750
    }
  ];

  KL.totalRings = KL.SORTIES.reduce(function (sum, s) { return sum + s.rings.length; }, 0); // 58

  // Build live ring objects with route headings for one sortie.
  KL.buildRings = function (sortie) {
    var prev = { x: sortie.start.x, z: sortie.start.z };
    return sortie.rings.map(function (r) {
      var heading = Math.atan2(r[0] - prev.x, r[1] - prev.z);
      prev = { x: r[0], z: r[1] };
      return { x: r[0], y: r[2], z: r[1], r: 34, heading: heading, done: false };
    });
  };

  // Landing grade from touchdown numbers. S is a greaser on the centreline.
  KL.gradeLanding = function (fpm, centrelineM, fuelLeftPct) {
    var score = 100 - Math.max(0, fpm - 60) * 0.16 - centrelineM * 2.4 + Math.min(12, fuelLeftPct * 0.18);
    var grade = score >= 92 ? 'S' : score >= 78 ? 'A' : score >= 60 ? 'B' : 'C';
    var bonus = grade === 'S' ? 600 : grade === 'A' ? 420 : grade === 'B' ? 260 : 120;
    return { grade: grade, bonus: bonus, quality: Math.round(KL.clamp(score, 0, 110)) };
  };

  KL.starsFor = function (score, par) {
    if (score >= par) return 3;
    if (score >= par * 0.68) return 2;
    if (score >= par * 0.4) return 1;
    return 0;
  };
})();
