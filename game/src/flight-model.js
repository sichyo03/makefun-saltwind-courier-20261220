'use strict';
/* Saltwind Courier — flight model: energy, stall, wind, fuel, hull.
   Throttle and turn discipline are the game: climb bleeds speed, dive buys it. */
window.SW = window.SW || {};
(function (SW) {

  var KT_TO_FPS = 1.688;

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  SW.clamp = clamp;
  function lerp(a, b, t) { return a + (b - a) * t; }
  SW.lerp = lerp;

  function createFlightState(sortie, aircraft) {
    return {
      x: 0, z: 300, alt: 260,            /* just lifted off the home strip */
      headingDeg: 4, pitchDeg: 4, bankDeg: 0,
      speedKt: 104, throttle: 0.72, flaps: false, flapOverspeed: false,
      fuel: Math.min(sortie.fuel, aircraft.fuelTank),
      hull: 100, verticalFpm: 0,
      stalled: false, overspeed: false, engineOut: false,
      smoke: 0, shake: 0, propPhase: 0,
      sortieScore: 0, ringIndex: 0, ringsHit: 0, cleanHits: 0,
      phase: 'rings', crate: null, crateDropped: false, rescueDone: false,
      message: '', messageUntil: 0, timeSec: 0
    };
  }
  SW.createFlightState = createFlightState;

  /* Wind vector in world feet per second, from the sortie's crosswind. */
  function windVectorFps(sortie) {
    var fromRad = sortie.windFrom * Math.PI / 180;
    var kt = sortie.windKt;
    return { x: -Math.sin(fromRad) * kt * KT_TO_FPS, z: -Math.cos(fromRad) * kt * KT_TO_FPS };
  }
  SW.windVectorFps = windVectorFps;

  /* Crosswind component across the nose, for the HUD readout. */
  function crosswindKt(sortie, headingDeg) {
    var rel = (sortie.windFrom - headingDeg) * Math.PI / 180;
    return Math.round(sortie.windKt * Math.sin(rel));
  }
  SW.crosswindKt = crosswindKt;

  /* Flaps (F) are real aerodynamics, not a label: the wing flies 12 kt
     slower before it stalls and lifts harder at approach speed, but the
     drag bill arrives at once and grows ugly above 150 kt. */
  function effectiveStallKt(aircraft, state) {
    return aircraft.stallKt - (state && state.flaps ? 12 : 0);
  }
  SW.effectiveStallKt = effectiveStallKt;

  function stepFlightModel(state, sortie, aircraft, input, dt) {
    state.timeSec += dt;
    var agility = aircraft.agility;

    /* Throttle: W/S walk it, digits snap it, fuel starvation kills the engine. */
    if (input.throttleUp) state.throttle = clamp(state.throttle + dt * 0.55, 0, 1);
    if (input.throttleDown) state.throttle = clamp(state.throttle - dt * 0.55, 0, 1);
    state.engineOut = state.fuel <= 0;
    var thrust = state.engineOut ? 0 : state.throttle;

    /* Bank and pitch answer at every speed, faster with air over the wings. */
    var authority = clamp(state.speedKt / 120, 0.35, 1.25) * agility;
    var bankTarget = input.bankAxis * 52;
    state.bankDeg += clamp(bankTarget - state.bankDeg, -95 * authority * dt, 95 * authority * dt);
    var pitchTarget = input.pitchAxis * 17;
    state.pitchDeg += clamp(pitchTarget - state.pitchDeg, -42 * authority * dt, 42 * authority * dt);

    /* Stall: below the wing's speed the nose drops whether you ask or not.
       Flaps lower that speed; abusing them fast shakes the airframe. */
    state.stalled = state.speedKt < effectiveStallKt(aircraft, state) && state.alt > 40;
    state.flapOverspeed = !!state.flaps && state.speedKt > 150;
    if (state.flapOverspeed) state.shake = Math.max(state.shake, 0.45);
    if (state.stalled) {
      state.pitchDeg = Math.max(state.pitchDeg - 55 * dt, -24);
      state.shake = Math.max(state.shake, 0.55);
    }
    state.overspeed = state.speedKt > 190;
    if (state.overspeed) state.shake = Math.max(state.shake, 0.4);

    /* Energy: thrust pushes toward the plane's ceiling speed, pitch trades
       speed for height and back, bank drag bleeds a little in hard turns. */
    var ceiling = aircraft.maxSpeedKt * (0.32 + 0.68 * thrust);
    var accel = (ceiling - state.speedKt) * 0.16;
    accel -= Math.sin(state.pitchDeg * Math.PI / 180) * 46;
    accel -= Math.abs(state.bankDeg) * 0.045;
    if (state.flaps) accel -= 7 + Math.max(0, state.speedKt - 110) * 0.22;
    if (state.stalled) accel += 26; /* the dropped nose buys speed back */
    state.speedKt = clamp(state.speedKt + accel * dt, 0, 235);

    /* Turn rate comes from bank, disciplined by speed. */
    var turnRate = Math.tan(clamp(state.bankDeg, -58, 58) * Math.PI / 180)
      * 1091 / Math.max(state.speedKt, 55) * 0.62;
    state.headingDeg = (state.headingDeg + turnRate * dt + 360) % 360;

    /* Move through the air, then let the wind move the air. */
    var hRad = state.headingDeg * Math.PI / 180;
    var fps = state.speedKt * KT_TO_FPS;
    var wind = windVectorFps(sortie);
    state.x += (Math.sin(hRad) * fps + wind.x) * dt;
    state.z += (Math.cos(hRad) * fps + wind.z) * dt;

    var climbFps = Math.sin(state.pitchDeg * Math.PI / 180) * fps;
    if (state.flaps && !state.stalled) {
      climbFps += 6 * clamp(state.speedKt / 90, 0, 1); /* flap lift at approach speed */
    }
    if (state.stalled) climbFps -= 26;
    state.verticalFpm = climbFps * 60;
    state.alt += climbFps * dt;
    if (state.alt > 5200) { state.alt = 5200; state.pitchDeg = Math.min(state.pitchDeg, 0); }

    /* Fuel burn is proportional to throttle; rings are the only refill. */
    if (!state.engineOut) {
      state.fuel = Math.max(0, state.fuel
        - (0.14 + Math.pow(thrust, 1.5) * 0.62) * aircraft.burnRate * dt);
    }

    state.propPhase += dt * (6 + thrust * 46);
    state.smoke = state.hull < 50 ? clamp((50 - state.hull) / 50, 0, 1) : 0;
    state.shake = Math.max(0, state.shake - dt * 1.6);
    return state;
  }
  SW.stepFlightModel = stepFlightModel;

  /* Ring verdict when the plane reaches a ring: clean, through, clipped, missed. */
  function judgeRingPass(state, ring) {
    var dx = state.x - ring.x, dz = state.z - ring.z, dy = state.alt - ring.alt;
    var dist = Math.sqrt(dx * dx + dz * dz + dy * dy);
    if (dist > ring.radius + 90) return null;
    var inWindow = state.speedKt >= 90 && state.speedKt <= 140;
    if (dist <= ring.radius * 0.62) return inWindow ? 'clean' : 'through';
    if (dist <= ring.radius) return 'through';
    return 'clip';
  }
  SW.judgeRingPass = judgeRingPass;

  function applyRingResult(state, verdict) {
    if (verdict === 'clean') {
      state.sortieScore += 200; state.fuel += 6; state.cleanHits++;
      return 'CLEAN x2  +200 PTS  +6 FUEL';
    }
    if (verdict === 'through') {
      state.sortieScore += 100; state.fuel += 6;
      return '+100 PTS  +6 FUEL';
    }
    if (verdict === 'clip') {
      state.hull = Math.max(0, state.hull - 8);
      state.shake = Math.max(state.shake, 0.8);
      return 'CLIPPED THE RING  HULL -8';
    }
    return 'RING MISSED — NO FUEL';
  }
  SW.applyRingResult = applyRingResult;

  /* Cargo crate: inherits the plane's velocity, parachute drag, wind drift. */
  function dropCargoCrate(state) {
    var hRad = state.headingDeg * Math.PI / 180;
    var fps = state.speedKt * KT_TO_FPS;
    return { x: state.x, z: state.z, alt: state.alt - 14,
             vx: Math.sin(hRad) * fps, vz: Math.cos(hRad) * fps, vy: -4,
             landed: false, sway: 0 };
  }
  SW.dropCargoCrate = dropCargoCrate;

  function stepCargoCrate(crate, sortie, dt) {
    if (crate.landed) return crate;
    var wind = windVectorFps(sortie);
    var drag = crate.alt > 60 ? 0.55 : 0.25; /* canopy bites, then settles */
    crate.vx += (wind.x - crate.vx) * drag * dt;
    crate.vz += (wind.z - crate.vz) * drag * dt;
    crate.vy = Math.max(crate.vy - 30 * dt, -34); /* parachute descent cap */
    crate.x += crate.vx * dt;
    crate.z += crate.vz * dt;
    crate.alt += crate.vy * dt;
    crate.sway += dt * 2.2;
    var ground = SW.terrainHeightAt(crate.x, crate.z);
    if (crate.alt <= ground + 4) { crate.alt = ground + 4; crate.landed = true; }
    return crate;
  }
  SW.stepCargoCrate = stepCargoCrate;

  function cargoAccuracyPoints(crate, target) {
    var dx = crate.x - target.x, dz = crate.z - target.z;
    var dist = Math.sqrt(dx * dx + dz * dz);
    if (dist < 120) return { points: 300, label: 'BULLSEYE DROP +300' };
    if (dist < 320) return { points: 200, label: 'ON THE BEACH +200' };
    if (dist < 650) return { points: 100, label: 'CLOSE ENOUGH +100' };
    return { points: 25, label: 'WET POST +25' };
  }
  SW.cargoAccuracyPoints = cargoAccuracyPoints;

})(window.SW);
