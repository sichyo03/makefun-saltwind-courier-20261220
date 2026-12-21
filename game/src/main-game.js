// main-game.js — game loop, state machine, ring/drop/rescue logic,
// LAND TO BANK vs PUSH decision, cameras, and staged screenshot scenes.
(function () {
  'use strict';
  var KL = window.KL;
  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');

  var state = {
    mode: 'board', // board | flying | paused | help | debrief | crash
    time: 0, night: 0.25,
    selectedSortie: 0, selectedAircraft: 0,
    sortie: KL.SORTIES[0], aircraft: KL.AIRCRAFT[0],
    plane: null, rings: [], nextRing: 0, ringsDone: 0,
    target: null, crate: { active: false }, crateUsed: false,
    score: 0, bankedTotal: 0, stars: [], best: [],
    objectiveDone: false, decision: false, objectiveText: '',
    windKt: 6, message: null, debrief: null, crashReason: '',
    camera: 'chase', input: { roll: 0, pitch: 0 },
    touchdown: null, stallHornAt: 0, staged: false
  };
  KL.SORTIES.forEach(function () { state.stars.push(0); state.best.push(0); });

  function say(text, sub, colour, secs) {
    state.message = { text: text, sub: sub, colour: colour, until: state.time + (secs || 2.2) };
  }

  function startSortie(index) {
    state.selectedSortie = index;
    state.sortie = KL.SORTIES[index];
    state.aircraft = KL.AIRCRAFT[state.selectedAircraft];
    state.plane = KL.newPlane(state.sortie, state.aircraft);
    state.rings = KL.buildRings(state.sortie);
    state.nextRing = 0; state.ringsDone = 0;
    state.target = state.sortie.target ? {
      x: state.sortie.target.x, z: state.sortie.target.z,
      r: state.sortie.target.r, label: state.sortie.target.label
    } : null;
    state.crate = { active: false }; state.crateUsed = false;
    state.score = 0; state.objectiveDone = false; state.decision = false;
    state.debrief = null; state.touchdown = null;
    state.night = state.sortie.night;
    state.windKt = state.sortie.windKt;
    state.camera = 'chase';
    state.mode = 'flying';
    updateObjective();
    say(state.sortie.name.toUpperCase(), state.sortie.goal, '#ffc95e', 3.2);
    KL.Input.clearPressed();
  }

  function updateObjective() {
    var s = state.sortie;
    if (state.objectiveDone) {
      state.objectiveText = 'LAND TO BANK ' + state.score.toLocaleString('en-US') + ' — or push for bonus rings';
    } else if (state.nextRing < state.ringsDone + (s.rings.length - state.ringsDone) && state.ringsDone < s.rings.length) {
      state.objectiveText = 'RING ' + (state.ringsDone + 1) + ' OF ' + s.rings.length +
        (s.type === 'drop' ? ' · then drop on the flare' : s.type === 'rescue' ? ' · then the low rescue pass' : '');
    } else if (s.type === 'drop' && !state.crateUsed) {
      state.objectiveText = 'SPACE — DROP THE CRATE ON THE FLARE';
    } else if (s.type === 'rescue') {
      state.objectiveText = 'LOW PASS OVER THE RESCUE FLARE';
    } else {
      state.objectiveText = s.goal;
    }
  }

  function completeObjective(bonusText) {
    if (state.objectiveDone) return;
    state.objectiveDone = true;
    state.decision = true;
    spawnBonusRing();
    updateObjective();
    say('OBJECTIVE COMPLETE', bonusText || 'Land to bank — or push for bonus rings', '#8fe3a8', 3);
    KL.Audio.fanfare();
  }

  function spawnBonusRing() {
    var p = state.plane;
    var ahead = 850;
    var x = p.x + Math.sin(p.heading) * ahead + (KL.hash(state.time, state.score) - 0.5) * 500;
    var z = p.z + Math.cos(p.heading) * ahead;
    var ground = Math.max(KL.terrainHeight(x, z), 0);
    var y = KL.clamp(p.y + (KL.hash(state.score, 7) - 0.5) * 160, ground + 130, 780);
    state.rings.push({ x: x, y: y, z: z, r: 34, heading: p.heading, done: false, bonus: true });
    state.nextRing = state.rings.length - 1;
  }

  function checkRingCrossing(prev) {
    var ring = state.rings[state.nextRing];
    if (!ring || ring.done) return;
    var p = state.plane;
    var fx = Math.sin(ring.heading), fz = Math.cos(ring.heading);
    var dPrev = (prev.x - ring.x) * fx + (prev.z - ring.z) * fz;
    var dNow = (p.x - ring.x) * fx + (p.z - ring.z) * fz;
    if (dPrev === dNow || (dPrev < 0) === (dNow < 0)) return;
    var t = dPrev / (dPrev - dNow);
    var cx = KL.lerp(prev.x, p.x, t), cy = KL.lerp(prev.y, p.y, t), cz = KL.lerp(prev.z, p.z, t);
    var dist = Math.hypot(cx - ring.x, cy - ring.y, cz - ring.z);
    if (dist <= ring.r) {
      ring.done = true;
      var clean = dist < 15 && p.speedKt >= 90 && p.speedKt <= 140;
      var pts = ring.bonus ? 150 : (clean ? 200 : 100);
      state.score += pts;
      p.fuel = Math.min(p.fuelCap, p.fuel + 6);
      KL.Audio.chime(clean);
      if (ring.bonus) {
        say('BONUS RING +' + pts, '+6 fuel — push on, or land to bank ' + state.score.toLocaleString('en-US'), '#ffc95e');
        spawnBonusRing();
      } else {
        state.ringsDone++;
        say(clean ? 'CLEAN RING ×2  +' + pts : 'RING +' + pts,
          '+6 fuel · ' + Math.round(p.speedKt) + ' kt' + (clean ? ' · dead centre' : ''), clean ? '#8fe3a8' : '#ffc95e');
        state.nextRing++;
        if (state.ringsDone >= state.sortie.rings.length) {
          if (state.sortie.type === 'rings' || state.sortie.type === 'night' || state.sortie.type === 'storm') {
            completeObjective();
          } else {
            updateObjective();
          }
        } else updateObjective();
      }
    } else if (dist <= ring.r + 8) {
      KL.damageHull(p, 7, onFlightEvent);
      say('CLIPPED THE RING', 'Hull ' + Math.round(p.hull) + '% — thread the middle', '#ff9a86');
      KL.Audio.thud();
    }
  }

  function dropCrate() {
    if (!state.target || state.crateUsed || state.crate.active) return;
    var p = state.plane;
    state.crateUsed = true;
    state.crate = {
      active: true, x: p.x, y: p.y - 3, z: p.z,
      vx: Math.sin(p.heading) * p.speedKt * 0.5144 * 0.82,
      vz: Math.cos(p.heading) * p.speedKt * 0.5144 * 0.82, vy: -2
    };
    KL.Audio.drop();
    say('CRATE AWAY', 'Watch the chute drift with the wind', '#ffc95e', 1.8);
  }

  function stepCrate(dt) {
    var c = state.crate;
    if (!c.active) return;
    var windTo = KL.rad((state.sortie.windFrom + 180) % 360);
    var windMs = state.windKt * 0.5144;
    c.vy = Math.max(-13, c.vy - 9 * dt);
    c.vx = KL.lerp(c.vx, Math.sin(windTo) * windMs, dt * 0.55);
    c.vz = KL.lerp(c.vz, Math.cos(windTo) * windMs, dt * 0.55);
    c.x += c.vx * dt; c.z += c.vz * dt; c.y += c.vy * dt;
    var ground = Math.max(KL.terrainHeight(c.x, c.z), 0);
    if (c.y <= ground + 2) {
      c.active = false; c.y = ground + 2;
      var d = Math.hypot(c.x - state.target.x, c.z - state.target.z);
      if (d <= state.target.r) {
        var pts = Math.round(220 + 480 * (1 - d / state.target.r));
        state.score += pts;
        completeObjective('Crate down ' + Math.round(d) + ' m from the flare · +' + pts);
      } else {
        state.score += 50;
        completeObjective('Crate missed by ' + Math.round(d - state.target.r) + ' m · +50 for trying');
      }
    }
  }

  function checkRescue() {
    if (state.sortie.type !== 'rescue' || state.objectiveDone) return;
    if (state.ringsDone < state.sortie.rings.length) return;
    var p = state.plane, t = state.target;
    var d = Math.hypot(p.x - t.x, p.z - t.z);
    if (d < t.r && p.agl < 135 && p.speedKt < 112) {
      state.score += 500;
      completeObjective('Rescue marked low and slow · +500');
    }
  }

  function onFlightEvent(name, data) {
    var p = state.plane;
    if (name === 'touchdown') {
      state.touchdown = data;
      KL.Audio.thud();
      say('TOUCHDOWN ' + data.fpm + ' FPM',
        'Centreline ' + data.centrelineM.toFixed(1) + ' m · roll out and stop to bank', '#8fe3a8', 2.6);
    } else if (name === 'crash') {
      state.mode = 'crash';
      state.crashReason = data.hull ? 'The airframe gave up — hull at zero.'
        : !data.onStrip ? 'Off the strip at ' + data.speedKt + ' kt. The coast keeps the mail tonight.'
        : 'Arrived at ' + data.fpm + ' fpm — the gear folded.';
      KL.Audio.thud();
      KL.Audio.update(0, 0, false);
    } else if (name === 'overspeed' && state.time - (state._overAt || 0) > 4) {
      state._overAt = state.time;
      KL.damageHull(p, 4, onFlightEvent);
      say('OVERSPEED — AIRFRAME STRAINING', 'Ease the dive: ' + Math.round(data.speedKt) + ' kt', '#ff9a86', 1.6);
    } else if (name === 'scrape' && state.time - (state._scrapeAt || 0) > 3) {
      state._scrapeAt = state.time;
      say('TERRAIN SCRAPE', 'Hull ' + Math.round(data.hull) + '% — climb away', '#ff9a86', 1.6);
    }
  }

  function finishLanding() {
    var p = state.plane;
    var td = state.touchdown || { fpm: 240, centrelineM: Math.abs(p.x), speedKt: 0 };
    var fuelPct = p.fuel / p.fuelCap * 100;
    var graded = KL.gradeLanding(td.fpm, td.centrelineM, fuelPct);
    var banked = state.score + graded.bonus;
    state.bankedTotal += banked;
    var idx = state.selectedSortie;
    var stars = KL.starsFor(banked, state.sortie.par);
    state.stars[idx] = Math.max(state.stars[idx], stars);
    state.best[idx] = Math.max(state.best[idx], banked);
    state.debrief = {
      grade: graded.grade, fpm: td.fpm, centrelineM: td.centrelineM,
      fuelLeftPct: fuelPct, ringsDone: state.ringsDone,
      ringsTotal: state.sortie.rings.length, score: state.score,
      banked: banked, sortieName: state.sortie.name,
      verdict: graded.grade === 'S' ? 'A greaser — barely a whisper.'
        : graded.grade === 'A' ? 'Firm, centred, professional.'
        : graded.grade === 'B' ? 'Down and banked. Mail forgives.'
        : 'It counts. The crate crew winced.'
    };
    state.decision = false;
    state.mode = 'debrief';
    KL.Audio.fanfare();
    KL.Audio.update(0, 0, false);
  }

  // ---- cameras -------------------------------------------------------------
  var camPos = null, camYaw = 0;
  function angleLerp(a, b, t) {
    var d = ((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    return a + d * t;
  }
  function placeCamera(dt) {
    var p = state.plane;
    if (state.camera === 'cockpit') {
      var fx = Math.sin(p.heading), fz = Math.cos(p.heading);
      KL.Renderer.setCamera(
        [p.x + fx * 1.4, p.y + 1.15, p.z + fz * 1.4],
        p.heading, p.pitch - 0.015, p.roll);
      camPos = null;
      return;
    }
    // rear three-quarter chase: behind, above and offset to starboard,
    // looking past the aircraft toward where it is going
    var dist = 28, height = 7, side = 6;
    var fx = Math.sin(p.heading), fz = Math.cos(p.heading);
    var rx = fz, rz = -fx; // starboard in xz
    var tx = p.x - fx * dist + rx * side;
    var tz = p.z - fz * dist + rz * side;
    var ty = p.y + height;
    var ground = Math.max(KL.terrainHeight(tx, tz), 0) + 4;
    ty = Math.max(ty, ground);
    if (!camPos || dt === 0) { camPos = [tx, ty, tz]; camYaw = p.heading; }
    var k = dt === 0 ? 1 : 1 - Math.exp(-dt * 4.2);
    camPos[0] = KL.lerp(camPos[0], tx, k);
    camPos[1] = KL.lerp(camPos[1], ty, k);
    camPos[2] = KL.lerp(camPos[2], tz, k);
    var lookX = p.x + fx * 48, lookZ = p.z + fz * 48, lookY = p.y + 2;
    var wantYaw = Math.atan2(lookX - camPos[0], lookZ - camPos[2]);
    camYaw = angleLerp(camYaw, wantYaw, dt === 0 ? 1 : 1 - Math.exp(-dt * 3.4));
    var horiz = Math.hypot(lookX - camPos[0], lookZ - camPos[2]);
    var camPitch = Math.atan2(lookY - camPos[1], horiz) + p.pitch * 0.3;
    KL.Renderer.setCamera(camPos, camYaw, camPitch, p.roll * 0.52);
  }

  // ---- per-frame update ------------------------------------------------------
  function update(dt) {
    if (state.staged) return;
    state.time += dt;
    var input = KL.Input.read();
    state.input = input;

    if (state.mode === 'board' || state.mode === 'debrief') {
      if (KL.Input.wasPressed('ArrowRight') || KL.Input.wasPressed('KeyD')) {
        state.selectedSortie = (state.selectedSortie + 1) % KL.SORTIES.length;
      }
      if (KL.Input.wasPressed('ArrowLeft') || KL.Input.wasPressed('KeyA')) {
        state.selectedSortie = (state.selectedSortie + KL.SORTIES.length - 1) % KL.SORTIES.length;
      }
      if (KL.Input.wasPressed('ArrowDown')) state.selectedAircraft = (state.selectedAircraft + 1) % 3;
      if (KL.Input.wasPressed('ArrowUp')) state.selectedAircraft = (state.selectedAircraft + 2) % 3;
      if (KL.Input.wasPressed('Enter')) {
        if (state.mode === 'debrief') {
          state.selectedSortie = (state.selectedSortie + 1) % KL.SORTIES.length;
        }
        state.debrief = null;
        startSortie(state.selectedSortie);
      }
      if (KL.Input.wasPressed('Escape') && state.mode === 'debrief') {
        state.debrief = null; state.mode = 'board';
      }
      return;
    }
    if (state.mode === 'crash') {
      if (KL.Input.wasPressed('Enter')) startSortie(state.selectedSortie);
      if (KL.Input.wasPressed('Escape')) { state.mode = 'board'; }
      return;
    }
    if (KL.Input.wasPressed('KeyH')) {
      state.mode = state.mode === 'help' ? 'flying' : 'help';
      return;
    }
    if (state.mode === 'help') {
      if (KL.Input.wasPressed('Escape')) state.mode = 'flying';
      return;
    }
    if (KL.Input.wasPressed('KeyP')) {
      state.mode = state.mode === 'paused' ? 'flying' : 'paused';
      return;
    }
    if (state.mode === 'paused') {
      if (KL.Input.wasPressed('Escape')) state.mode = 'board';
      return;
    }
    if (KL.Input.wasPressed('Escape')) { state.mode = 'board'; KL.Audio.update(0, 0, false); return; }
    if (KL.Input.wasPressed('KeyF')) {
      var p0 = state.plane;
      p0.flaps = p0.flaps < 0.25 ? 0.5 : p0.flaps < 0.75 ? 1 : 0;
      say('FLAPS ' + Math.round(p0.flaps * 30) + '°', p0.flaps ? 'Slower stall, more drag' : 'Clean wing', '#a8dcf0', 1.2);
    }
    if (KL.Input.wasPressed('KeyC')) {
      state.camera = state.camera === 'chase' ? 'cockpit' : 'chase';
      camPos = null;
    }
    if (KL.Input.wasPressed('Space')) dropCrate();

    var p = state.plane;
    var prev = { x: p.x, y: p.y, z: p.z };
    // storm turbulence: honest bumps, not random death
    var effInput = { roll: input.roll, pitch: input.pitch, throttleDelta: input.throttleDelta };
    if (state.sortie.type === 'storm' && !p.onGround) {
      effInput.roll += Math.sin(state.time * 2.7) * 0.22 + Math.sin(state.time * 6.1) * 0.1;
      effInput.pitch += Math.sin(state.time * 3.4 + 1) * 0.14;
    }
    KL.stepFlight(p, state.aircraft, effInput,
      { kt: state.windKt, fromDeg: state.sortie.windFrom }, dt, onFlightEvent);
    if (state.mode !== 'flying') return;
    checkRingCrossing(prev);
    stepCrate(dt);
    checkRescue();
    if (p.stalled && state.time - state.stallHornAt > 0.9) {
      state.stallHornAt = state.time;
      KL.Audio.stallHorn();
    }
    if (p.fuel <= 0.01 && !state._fuelWarned) {
      state._fuelWarned = true;
      say('TANK DRY', 'Glide for the strip — rings give +6 fuel', '#ff9a86', 3);
    }
    if (p.onGround && state.touchdown && p.speedKt < 26) finishLanding();
    KL.Audio.update(p.throttle, p.speedKt, true);
  }

  function render() {
    if (!state.plane) { // board backdrop: a parked dawn patrol pose
      state.plane = KL.newPlane(KL.SORTIES[0], KL.AIRCRAFT[0]);
      state.plane.x = -260; state.plane.y = 255; state.plane.z = -1250;
      state.plane.heading = KL.rad(352); state.plane.headingDeg = 352;
      state.plane.roll = -0.3; state.plane.speedKt = 118;
      state.rings = [{ x: -40, y: 275, z: -520, r: 34, heading: KL.rad(352), done: false }];
      state.nextRing = 0;
    }
    placeCamera(state.staged || state.mode !== 'flying' ? 0 : 1 / 60);
    KL.Renderer.drawWorld(ctx, state);
    if (state.camera === 'cockpit' && (state.mode === 'flying' || state.staged)) {
      KL.Aircraft.drawCockpit(ctx, state);
    } else if (state.mode !== 'board' && state.mode !== 'debrief') {
      KL.Aircraft.drawChase(ctx, state.plane, state.time, state.night);
    }
    if (state.mode === 'flying' || state.mode === 'paused' || state.mode === 'help' || state.stagedFlight) {
      KL.HUD.drawFlight(ctx, state);
    }
    if (state.mode === 'board' || state.mode === 'debrief') KL.HUD.drawBoard(ctx, state);
    if (state.mode === 'help') KL.HUD.drawHelp(ctx);
    if (state.mode === 'paused') KL.HUD.drawPause(ctx);
    if (state.mode === 'crash') KL.HUD.drawCrash(ctx, state);
  }

  // ---- staged screenshot scenes (?scene=1..4), deterministic ----------------
  function stage(scene) {
    state.staged = true;
    state.time = 12.4;
    if (scene === 1) {
      // Cover: rear three-quarter chase, banking toward a glowing ring over
      // coast + mountains, runway below ahead, slim HUD.
      state.sortie = KL.SORTIES[1]; state.aircraft = KL.AIRCRAFT[0];
      state.night = 0.18; state.windKt = 9;
      state.plane = KL.newPlane(state.sortie, state.aircraft);
      Object.assign(state.plane, {
        x: -210, y: 255, z: -1250, heading: KL.rad(352), headingDeg: 352,
        pitch: 0.03, roll: -0.15, speedKt: 118, throttle: 0.68,
        fuel: 64, hull: 100, vspeedFpm: 240, altFt: 837, agl: 230, propAngle: 0.7,
        crosswindKt: -5
      });
      state.rings = [
        { x: -620, y: 240, z: -1750, r: 34, heading: KL.rad(350), done: true },
        { x: -263, y: 280, z: -874, r: 48, heading: KL.rad(352), done: false },
        { x: 260, y: 300, z: 420, r: 34, heading: KL.rad(15), done: false },
        { x: 120, y: 285, z: 1300, r: 34, heading: KL.rad(350), done: false }
      ];
      state.nextRing = 1; state.ringsDone = 1; state.score = 850;
      state.objectiveText = 'RING 2 OF 4 · CLEAN AT 90–140 KT PAYS ×2';
      state.mode = 'flying'; state.stagedFlight = true; state.camera = 'chase';
    } else if (scene === 2) {
      // Cockpit final approach: PAPI, flaps down, crosswind readout.
      state.sortie = KL.SORTIES[10]; state.aircraft = KL.AIRCRAFT[0];
      state.night = 0.38; state.windKt = 16;
      state.plane = KL.newPlane(state.sortie, state.aircraft);
      Object.assign(state.plane, {
        x: 2, y: 25, z: -835, heading: KL.rad(357), headingDeg: 357,
        pitch: -0.01, roll: 0.06, speedKt: 68, throttle: 0.38, flaps: 1,
        fuel: 41, hull: 96, vspeedFpm: -520, altFt: 82, agl: 7,
        crosswindKt: -14, propAngle: 1.9
      });
      // completed rings are behind the aircraft on final — out of frame
      state.rings = KL.buildRings(state.sortie).map(function (r) {
        r.done = true; r.z = -2800; return r;
      });
      state.nextRing = state.rings.length; state.ringsDone = 6; state.score = 2100;
      state.objectiveDone = true; state.decision = false;
      state.objectiveText = 'LAND TO BANK 2,100 · CRAB INTO THE CROSSWIND';
      state.mode = 'flying'; state.stagedFlight = true; state.camera = 'cockpit';
      state.input = { roll: 0.25, pitch: 0.2 };
    } else if (scene === 3) {
      // Dusk canyon cargo drop: parachute crate mid-air, decision banner.
      state.sortie = KL.SORTIES[5]; state.aircraft = KL.AIRCRAFT[0];
      state.night = 0.38; state.windKt = 11;
      state.plane = KL.newPlane(state.sortie, state.aircraft);
      Object.assign(state.plane, {
        x: 1120, y: 432, z: 480, heading: KL.rad(43), headingDeg: 43,
        pitch: 0.01, roll: 0.40, speedKt: 112, throttle: 0.64,
        fuel: 23, hull: 78, vspeedFpm: -60, altFt: 1417, agl: 400, propAngle: 2.6, smoke: 0,
        crosswindKt: 6
      });
      state.rings = [
        { x: 2250, y: 520, z: 1600, r: 34, heading: KL.rad(44), done: true },
        { x: 2750, y: 560, z: 2000, r: 34, heading: KL.rad(44), done: true },
        { x: 3250, y: 600, z: 2380, r: 34, heading: KL.rad(44), done: true },
        { x: 3650, y: 640, z: 2720, r: 34, heading: KL.rad(44), done: true },
        { x: 1950, y: 660, z: 2450, r: 34, heading: KL.rad(20), done: true },
        { x: 1880, y: 438, z: 1380, r: 34, heading: KL.rad(43), done: false, bonus: true }
      ];
      state.nextRing = 5; state.ringsDone = 5; state.score = 1680;
      state.target = { x: 1680, z: 1180, r: 95, label: 'DROP ZONE' };
      state.crate = { active: true, x: 1295, y: 362, z: 672 };
      state.objectiveDone = true; state.decision = true;
      state.objectiveText = 'LAND TO BANK 1,680 — OR PUSH';
      state.mode = 'flying'; state.stagedFlight = true; state.camera = 'chase';
    } else if (scene === 4) {
      // Debrief: grade S with numbers, 12-sortie board, 3 aircraft cards.
      state.sortie = KL.SORTIES[3]; state.aircraft = KL.AIRCRAFT[0];
      state.night = 0.3; state.windKt = 11;
      state.plane = KL.newPlane(KL.SORTIES[0], KL.AIRCRAFT[0]);
      Object.assign(state.plane, {
        x: -260, y: 255, z: -1250, heading: KL.rad(352), headingDeg: 352,
        roll: -0.3, speedKt: 118, altFt: 837, agl: 230
      });
      state.rings = [{ x: -40, y: 278, z: -520, r: 34, heading: KL.rad(352), done: false }];
      state.nextRing = 0;
      state.bankedTotal = 12480;
      state.stars = [3, 3, 2, 3, 2, 3, 2, 3, 1, 2, 2, 0];
      state.best = [720, 940, 760, 4850, 980, 1310, 1050, 1620, 640, 1180, 1240, 0];
      state.selectedSortie = 3; state.selectedAircraft = 0;
      state.debrief = {
        grade: 'S', fpm: 84, centrelineM: 2.1, fuelLeftPct: 38,
        ringsDone: 5, ringsTotal: 5, score: 4250, banked: 4850,
        sortieName: 'Cargo Drop: Kestrel Cove',
        verdict: 'A greaser — barely a whisper.'
      };
      state.mode = 'debrief'; state.stagedFlight = false; state.camera = 'chase';
    }
  }

  var params = new URLSearchParams(window.location.search);
  var scene = parseInt(params.get('scene') || '0', 10);
  if (scene >= 1 && scene <= 4) stage(scene);
  else state.mode = 'board';

  var last = performance.now();
  function frame(now) {
    var dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    render();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  // expose for screenshot tooling / debugging
  window.KL.state = state;
})();
