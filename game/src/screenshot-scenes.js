'use strict';
/* Saltwind Courier — deterministic screenshot scenes. Each scene is a real
   mid-game state the game itself reaches in play, frozen for the camera:
   #scene=cover, #scene=cockpit, #scene=cargo, #scene=storm, #scene=debrief. */
window.SW = window.SW || {};
(function (SW) {

  function sceneCover(G) {
    /* Sortie 1, ring 4 of 9 ahead, banked over the home strip at dusk,
       ghost rival on the same course, speed inside the clean window. */
    G.sortieIdx = 0; G.aircraftIdx = 0;
    G.startSortie();
    var s = G.state;
    s.x = -160; s.z = 4350; s.alt = 520;
    s.headingDeg = 3; s.bankDeg = -21; s.pitchDeg = 3;
    s.speedKt = 118; s.throttle = 0.78;
    s.fuel = 44; s.hull = 92;
    s.ringIndex = 3; s.ringsHit = 3; s.cleanHits = 2; s.sortieScore = 500;
    G.rings[0].done = true; G.rings[1].done = true; G.rings[2].done = true;
    G.ghost = { x: 210, z: 5780, alt: 730, bankDeg: -16, speedKt: 116 };
    s.message = ''; s.messageUntil = 0;
    G.screen = 'flight'; G.frozen = true;
  }

  function sceneCargo(G) {
    /* Sortie 3: crate under its parachute, falling toward the beach target,
       crosswind pushing it sideways — lead the drop or swim for the post. */
    G.sortieIdx = 2; G.aircraftIdx = 2;
    G.startSortie();
    var s = G.state;
    var target = SW.CARGO_TARGETS[3];
    s.phase = 'cargo'; s.ringIndex = G.sortie.rings; s.ringsHit = 5; s.cleanHits = 3;
    s.sortieScore = 800;
    s.x = target.x - 980; s.z = target.z - 2500; s.alt = 980;
    s.headingDeg = 14; s.bankDeg = 13; s.pitchDeg = -2;
    s.speedKt = 102; s.throttle = 0.58; s.fuel = 31; s.hull = 100;
    G.rings.forEach(function (r) { r.done = true; });
    s.crateDropped = true;
    s.crate = { x: target.x - 430, z: target.z - 1180, alt: 600,
                vx: 18, vz: 96, vy: -34, landed: false, sway: 1.2 };
    G.ghost = { x: target.x + 900, z: target.z + 1500, alt: 1150, bankDeg: 10, speedKt: 108 };
    s.message = ''; s.messageUntil = 0;
    G.screen = 'flight'; G.frozen = true;
  }

  function sceneCockpit(G) {
    /* Sortie 6 on final for the Ferry Strip, from the left seat: flaps down,
       approach speed in the green, a 15 kt crosswind crabbing the nose off
       the centreline, approach lights running in to the threshold. */
    G.sortieIdx = 5; G.aircraftIdx = 0;
    G.startSortie();
    var s = G.state;
    s.phase = 'land'; s.ringIndex = G.sortie.rings; s.ringsHit = 4; s.cleanHits = 3;
    s.sortieScore = 1150;
    s.x = -4650; s.z = 11400; s.alt = 205;
    s.headingDeg = 2; s.bankDeg = -6; s.pitchDeg = -3;
    s.speedKt = 94; s.throttle = 0.46; s.flaps = true;
    s.fuel = 27; s.hull = 91; s.verticalFpm = -390; s.propPhase = 0.7;
    G.rings.forEach(function (r) { r.done = true; });
    G.ghost = { x: -4300, z: 15000, alt: 560, bankDeg: 8, speedKt: 104 };
    G.camera = 'cockpit';
    G.lastInput = { bankAxis: -0.32, pitchAxis: -0.28 };
    s.message = ''; s.messageUntil = 0;
    G.screen = 'flight'; G.frozen = true;
  }

  function sceneStorm(G) {
    /* Sortie 9 in the rain: hull hurt and smoking, fuel low, lighthouse
       abeam, and the decision — land to bank, or push for +6 fuel. */
    G.sortieIdx = 8; G.aircraftIdx = 0;
    G.startSortie();
    var s = G.state;
    s.x = 2950; s.z = 7600; s.alt = 640;
    s.headingDeg = 18; s.bankDeg = 17; s.pitchDeg = 1;
    s.speedKt = 112; s.throttle = 0.84;
    s.fuel = 17; s.hull = 38; s.smoke = 0.85;
    s.ringIndex = 2; s.ringsHit = 2; s.cleanHits = 1; s.sortieScore = 1240;
    G.rings[0].done = true; G.rings[1].done = true;
    G.rings[2].x = 3520; G.rings[2].z = 9550; G.rings[2].alt = 700;
    G.ghost = { x: 3620, z: 8380, alt: 655, bankDeg: 12, speedKt: 110 };
    s.message = ''; s.messageUntil = 0; G.showDecision = true;
    G.screen = 'flight'; G.frozen = true;
  }

  function sceneDebrief(G) {
    /* A silk S-grade arrival: touchdown numbers, the nine-sortie board with
       stars, and the three aircraft with their real stats. */
    G.sortieIdx = 0; G.aircraftIdx = 0;
    G.startSortie();
    var s = G.state;
    s.sortieScore = 1500; s.fuel = 23; s.hull = 92;
    s.ringsHit = 9; s.cleanHits = 6;
    G.bankedTotal = 1500;
    G.stars = [3, 2, 3, 2, 1, 2, 0, 0, 0];
    G.debrief = {
      grade: 'S', score: 94, multiplier: 1.5,
      words: 'SILK. THE POSTMASTER APPLAUDS.',
      vsFpm: 142, centreFt: 18, headingErrDeg: 3, fuelLeft: 23,
      speedKt: 96, runwayName: 'HOME STRIP',
      sortieScore: 1000, bankedPoints: 1500, ringsHit: 9, ringsTotal: 9, cleanHits: 6
    };
    G.screen = 'debrief'; G.frozen = true;
  }

  var SCENES = { cover: sceneCover, cockpit: sceneCockpit, cargo: sceneCargo,
                 storm: sceneStorm, debrief: sceneDebrief };

  function applyScreenshotScene(G, name) {
    if (SCENES[name]) { SCENES[name](G); return true; }
    return false;
  }
  SW.applyScreenshotScene = applyScreenshotScene;
  SW.screenshotSceneNames = Object.keys(SCENES);

})(window.SW);
