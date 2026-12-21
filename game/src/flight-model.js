// flight-model.js — energy flight model: climb bleeds speed, stall drops
// the nose, bank turns the aircraft, crosswind drifts it, throttle burns fuel.
(function () {
  'use strict';
  var KL = window.KL;
  var KT_TO_MS = 0.5144;

  KL.newPlane = function (sortie, aircraft) {
    return {
      x: sortie.start.x, y: sortie.start.y, z: sortie.start.z,
      heading: KL.rad(sortie.start.heading), headingDeg: sortie.start.heading,
      pitch: 0, roll: 0, speedKt: sortie.start.speedKt,
      throttle: 0.62, flaps: 0, fuel: Math.min(sortie.start.fuel, aircraft.tank),
      fuelCap: aircraft.tank, hull: 100, vspeedFpm: 0, altFt: 0,
      stalled: false, smoke: 0, propAngle: 0, onGround: false, agl: 999, crosswindKt: 0
    };
  };

  // input: {roll:-1..1, pitch:-1..1, throttleDelta}  wind: {kt, fromDeg}
  // events: callback(name, data) for stall / damage / touchdown / crash
  KL.stepFlight = function (p, aircraft, input, wind, dt, events) {
    dt = Math.min(dt, 0.05);
    p.throttle = KL.clamp(p.throttle + (input.throttleDelta || 0) * dt, 0, 1);

    // --- attitude -------------------------------------------------------
    var maxBank = KL.rad(58);
    var targetRoll = input.roll * maxBank;
    var rollRate = 1.9 * aircraft.agility;
    p.roll += KL.clamp(targetRoll - p.roll, -rollRate * dt, rollRate * dt);

    var stallKt = aircraft.stallKt * (1 - p.flaps * 0.18);
    p.stalled = p.speedKt < stallKt && !p.onGround;
    var pitchAuthority = KL.clamp(p.speedKt / 90, 0.25, 1.15) * aircraft.agility;
    var targetPitch = input.pitch * KL.rad(24) * pitchAuthority;
    if (p.stalled) targetPitch = KL.rad(-16); // nose drops on its own
    p.pitch += KL.clamp(targetPitch - p.pitch, -1.5 * dt, 1.5 * dt);

    // --- energy: thrust vs drag vs gravity along the flight path --------
    var thrust = p.throttle * 26 * (aircraft.maxKt / 148);
    var drag = 0.00135 * p.speedKt * p.speedKt * (1 + p.flaps * 0.9) + Math.abs(Math.sin(p.roll)) * 1.6;
    var gravity = 19.1 * Math.sin(p.pitch); // kt/s lost in a climb, gained in a dive
    p.speedKt += (thrust - drag - gravity) * dt;
    p.speedKt = KL.clamp(p.speedKt, 0, aircraft.maxKt + 55);
    if (p.speedKt > aircraft.maxKt + 28 && events) events('overspeed', { speedKt: p.speedKt });

    // --- turn from bank ---------------------------------------------------
    if (!p.onGround && p.speedKt > 30) {
      var turnRate = 9.81 * Math.tan(p.roll) / Math.max(28, p.speedKt * KT_TO_MS);
      p.heading += turnRate * dt * 0.62;
    }
    p.headingDeg = ((KL.deg(p.heading) % 360) + 360) % 360;

    // --- velocity, wind drift, sink --------------------------------------
    var ms = p.speedKt * KT_TO_MS;
    var fx = Math.sin(p.heading), fz = Math.cos(p.heading);
    var windTo = KL.rad((wind.fromDeg + 180) % 360);
    var windMs = wind.kt * KT_TO_MS;
    var wx = Math.sin(windTo) * windMs, wz = Math.cos(windTo) * windMs;
    // crosswind component readout (kt, + = from the right)
    p.crosswindKt = Math.round(wind.kt * Math.sin(KL.rad(wind.fromDeg) - p.heading));

    var liftSink = p.speedKt < stallKt + 14 ? (stallKt + 14 - p.speedKt) * 0.34 : 0;
    var vy = ms * Math.sin(p.pitch) - liftSink - (p.flaps * 0.4);
    if (p.onGround) vy = Math.max(0, vy);

    var prevY = p.y;
    p.x += (fx * ms * Math.cos(p.pitch) + wx) * dt;
    p.z += (fz * ms * Math.cos(p.pitch) + wz) * dt;
    p.y += vy * dt;
    p.vspeedFpm = (p.y - prevY) / Math.max(dt, 0.001) * 196.85;
    p.altFt = Math.max(0, p.y * 3.281);

    // --- fuel & prop --------------------------------------------------------
    if (p.fuel > 0) {
      p.fuel = Math.max(0, p.fuel - (0.16 + Math.pow(p.throttle, 1.6) * 1.05) * dt * (100 / aircraft.tank) * 1.35);
    } else {
      p.throttle = Math.max(0, p.throttle - dt * 0.8); // engine starves
    }
    p.propAngle += dt * (6 + p.throttle * 46);
    p.smoke = KL.clamp((62 - p.hull) / 62, 0, 1);

    // --- ground contact -----------------------------------------------------
    var groundY = Math.max(KL.terrainHeight(p.x, p.z), 0);
    p.agl = p.y - groundY;
    var rw = KL.RUNWAY;
    var onStrip = Math.abs(p.x - rw.x) < rw.halfW + 6 && Math.abs(p.z - rw.z) < rw.halfL + 30;
    var gearY = groundY + 2.4;
    if (p.y <= gearY && vy <= 2) {
      var fpm = Math.abs(Math.min(0, p.vspeedFpm));
      if (!onStrip || fpm > 780 || Math.abs(KL.deg(p.roll)) > 26 || p.speedKt > 118) {
        if (events) events('crash', { fpm: Math.round(fpm), onStrip: onStrip, speedKt: Math.round(p.speedKt) });
        p.y = gearY;
        return;
      }
      if (!p.onGround && events) {
        events('touchdown', {
          fpm: Math.round(fpm),
          centrelineM: Math.abs(p.x - rw.x),
          speedKt: Math.round(p.speedKt)
        });
      }
      p.onGround = true;
      p.y = gearY;
      p.pitch = KL.lerp(p.pitch, 0, dt * 4);
      p.roll = KL.lerp(p.roll, 0, dt * 4);
      // rolling drag + braking with throttle closed
      p.speedKt = Math.max(0, p.speedKt - (4 + (1 - p.throttle) * 13) * dt);
      if (p.speedKt > 62 && p.throttle > 0.72) { p.onGround = false; p.y += 1.2; } // touch and go
    } else if (p.agl > 6) {
      p.onGround = false;
    }

    // hard arrival on a ring edge / terrain scrape damages the hull
    if (p.agl < 7 && !p.onGround && !onStrip && p.speedKt > 70) {
      p.hull = Math.max(0, p.hull - dt * 9);
      if (events) events('scrape', { hull: p.hull });
    }
  };

  KL.damageHull = function (p, amount, events) {
    p.hull = Math.max(0, p.hull - amount);
    if (p.hull <= 0 && events) events('crash', { fpm: 0, onStrip: false, speedKt: Math.round(p.speedKt), hull: true });
  };
})();
