'use strict';
/* Saltwind Courier — game loop and screens.
   9 sorties, 45 rings, 3 aircraft. Every ring is fuel, every landing banks
   your score, a crash loses the sortie. Push, or land and bank. */
window.SW = window.SW || {};
(function (SW) {

  var canvas = document.getElementById('game-canvas');
  var ctx = canvas.getContext('2d');

  var G = {
    screen: 'select',           /* select | flight | debrief | crash */
    sortieIdx: 0, aircraftIdx: 0,
    sortie: SW.SORTIES[0], aircraft: SW.AIRCRAFT[0],
    state: null, rings: [], ghost: null,
    stars: [0, 0, 0, 0, 0, 0, 0, 0, 0],
    bankedTotal: 0, debrief: null, crashCause: '', lostScore: 0,
    paused: false, help: false, frozen: false, showDecision: false,
    camera: 'chase',            /* chase | cockpit, toggled with C */
    lastInput: { bankAxis: 0, pitchAxis: 0 },
    timeSec: 0, stallBeepAt: 0, cardRects: [], planeRects: []
  };
  SW.game = G;

  function startSortie() {
    G.sortie = SW.SORTIES[G.sortieIdx];
    G.aircraft = SW.AIRCRAFT[G.aircraftIdx];
    G.state = SW.createFlightState(G.sortie, G.aircraft);
    G.rings = SW.buildRingCourse(G.sortie);
    G.ghost = { x: 420, z: 1500, alt: 760, bankDeg: -10, speedKt: 112, ringIdx: 0 };
    G.paused = false; G.help = false; G.showDecision = false;
    G.camera = 'chase';
    G.lastInput = { bankAxis: 0, pitchAxis: 0 };
    G.state.message = G.sortie.name.toUpperCase() + ' — ' + G.sortie.rings + ' RINGS, LAND TO BANK';
    G.state.messageUntil = 4.5;
  }
  G.startSortie = startSortie;

  function rescueMarker() {
    if (G.sortie.n === 7) return { x: SW.BOAT.x, z: SW.BOAT.z, alt: 60, label: 'BOAT FLARE' };
    return { x: SW.LIGHTHOUSE.x, z: SW.LIGHTHOUSE.z, alt: 320, label: 'LIGHTHOUSE' };
  }

  function currentTarget() {
    var s = G.state;
    if (s.phase === 'rings' && G.rings[s.ringIndex]) return G.rings[s.ringIndex];
    if (s.phase === 'cargo') {
      var t = SW.CARGO_TARGETS[G.sortie.n];
      return { x: t.x, z: t.z, alt: SW.terrainHeightAt(t.x, t.z) + 60 };
    }
    if (s.phase === 'rescue') return rescueMarker();
    /* Landing: nearest strip threshold. */
    var best = SW.RUNWAYS[0], bestD = 1e18;
    SW.RUNWAYS.forEach(function (rw) {
      var d = Math.abs(s.x - rw.x) + Math.abs(s.z - (rw.z0 + rw.z1) / 2);
      if (d < bestD) { bestD = d; best = rw; }
    });
    return { x: best.x, z: (best.z0 + best.z1) / 2, alt: 120, runway: best };
  }

  function toast(text, seconds) {
    G.state.message = text;
    G.state.messageUntil = G.state.timeSec + (seconds || 2.6);
  }

  function finishRingsPhase() {
    var s = G.state;
    if (G.sortie.verb === 'cargo') { s.phase = 'cargo'; toast('RINGS DONE — DROP THE CRATE [SPACE]', 3.4); }
    else if (G.sortie.verb === 'rescue') { s.phase = 'rescue'; toast('RINGS DONE — LOW + SLOW PAST THE MARKER', 3.4); }
    else { s.phase = 'land'; toast('RINGS DONE — LAND TO BANK ' + s.sortieScore + ' PTS', 3.4); }
  }

  function updateRingObjectives(dt) {
    var s = G.state;
    if (s.phase !== 'rings') return;
    var ring = G.rings[s.ringIndex];
    if (!ring) { finishRingsPhase(); return; }
    var verdict = SW.judgeRingPass(s, ring);
    if (verdict) {
      var note = SW.applyRingResult(s, verdict);
      if (verdict === 'clip') { ring.missed = true; SW.playClipClang(); }
      else { ring.done = true; s.ringsHit++; SW.playRingChime(verdict === 'clean'); }
      toast(note);
      s.ringIndex++;
      if (s.ringIndex >= G.rings.length) finishRingsPhase();
      return;
    }
    /* Flown past it: missed, no fuel, keep going — the decision sharpens. */
    var hRad = s.headingDeg * Math.PI / 180;
    var fwd = (ring.x - s.x) * Math.sin(hRad) + (ring.z - s.z) * Math.cos(hRad);
    if (fwd < -650) {
      ring.missed = true;
      toast(SW.applyRingResult(s, 'missed'));
      s.ringIndex++;
      if (s.ringIndex >= G.rings.length) finishRingsPhase();
    }
  }

  function updateCargoObjective(input, dt) {
    var s = G.state;
    if (s.phase === 'cargo' && !s.crateDropped && input.dropCargo) {
      s.crate = SW.dropCargoCrate(s);
      s.crateDropped = true;
      toast('CRATE AWAY — WATCH THE DRIFT');
    }
    if (s.crate && !s.crate.landed) {
      SW.stepCargoCrate(s.crate, G.sortie, dt);
      if (s.crate.landed) {
        var target = SW.CARGO_TARGETS[G.sortie.n];
        var result = SW.cargoAccuracyPoints(s.crate, target);
        s.sortieScore += result.points;
        SW.playCargoThud();
        toast(result.label + ' — LAND TO BANK', 3.6);
        s.phase = 'land';
      }
    }
  }

  function updateRescueObjective() {
    var s = G.state;
    if (s.phase !== 'rescue' || s.rescueDone) return;
    var m = rescueMarker();
    var dx = s.x - m.x, dz = s.z - m.z;
    var dist = Math.sqrt(dx * dx + dz * dz);
    if (dist < 700) {
      if (s.alt < m.alt + 560 && s.speedKt <= 112) {
        s.rescueDone = true;
        s.sortieScore += 250;
        SW.playRingChime(true);
        toast('THEY SAW YOU — +250 PTS — LAND TO BANK', 3.6);
        s.phase = 'land';
      } else if (s.timeSec > (s._rescueHintAt || 0)) {
        s._rescueHintAt = s.timeSec + 3;
        toast(s.speedKt > 112 ? 'TOO FAST — SLOW BELOW 112 KT' : 'TOO HIGH — GET LOW', 2.2);
      }
    }
  }

  function bankLanding(runway, hullLoss) {
    var s = G.state;
    s.hull = Math.max(0, s.hull - hullLoss);
    var grade = SW.gradeTouchdown(s, runway);
    var banked = Math.round(s.sortieScore * grade.multiplier);
    G.bankedTotal += banked;
    var stars = SW.starsForSortie(banked, G.sortie, true);
    G.stars[G.sortieIdx] = Math.max(G.stars[G.sortieIdx], stars);
    G.debrief = {
      grade: grade.grade, score: grade.score, multiplier: grade.multiplier,
      words: grade.words, vsFpm: grade.vsFpm, centreFt: grade.centreFt,
      headingErrDeg: grade.headingErrDeg, fuelLeft: grade.fuelLeft,
      speedKt: grade.speedKt, runwayName: grade.runwayName,
      sortieScore: s.sortieScore, bankedPoints: banked,
      ringsHit: s.ringsHit, ringsTotal: G.sortie.rings, cleanHits: s.cleanHits
    };
    SW.playLandingThud(hullLoss > 0);
    SW.playBankFanfare();
    G.screen = 'debrief';
  }

  function crashSortie(cause) {
    G.crashCause = cause;
    G.lostScore = G.state.sortieScore;
    SW.playCrashBoom();
    G.screen = 'crash';
  }

  function updateGroundContact() {
    var s = G.state;
    var runway = SW.runwayAt(s.x, s.z);
    var ground = SW.terrainHeightAt(s.x, s.z);
    var contactAlt = runway ? 14 : ground + 6;
    if (s.alt > contactAlt || s.verticalFpm > 240) return;
    var contact = SW.judgeGroundContact(s, runway, ground);
    if (contact.outcome === 'landed' || contact.outcome === 'firm' || contact.outcome === 'hard') {
      if (s.sortieScore > 0 || s.phase === 'land') { bankLanding(runway, contact.hullLoss); return; }
      /* Touch-and-go on an empty sortie: bounce back into the circuit. */
      s.alt = 90; s.pitchDeg = 6; s.speedKt = Math.max(s.speedKt, 92);
      toast('TOUCH-AND-GO — NOTHING TO BANK YET');
      return;
    }
    if (contact.outcome === 'scrape') {
      s.hull = Math.max(0, s.hull - contact.hullLoss);
      s.alt = ground + 150; s.pitchDeg = 9; s.shake = 1;
      SW.playClipClang();
      toast(contact.note);
      if (s.hull <= 0) crashSortie(SW.crashCauseName(s, contact));
      return;
    }
    crashSortie(SW.crashCauseName(s, contact));
  }

  function updateGhost(dt) {
    var g = G.ghost;
    if (!g) return;
    var target = G.rings[Math.min(g.ringIdx, G.rings.length - 1)];
    if (!target) return;
    var dx = target.x - g.x, dz = target.z - g.z, dy = target.alt - g.alt;
    var dist = Math.sqrt(dx * dx + dz * dz);
    if (dist < 260) { g.ringIdx = Math.min(g.ringIdx + 1, G.rings.length - 1); return; }
    var fps = g.speedKt * 1.688;
    g.x += dx / dist * fps * dt;
    g.z += dz / dist * fps * dt;
    g.alt += SW.clamp(dy, -90, 90) * dt;
    g.bankDeg = SW.clamp(dx * 0.02, -26, 26);
  }

  function updateFlight(dt) {
    var s = G.state;
    var input = SW.readFlightInput();
    G.lastInput = input;
    SW.stepFlightModel(s, G.sortie, G.aircraft, input, dt);
    updateRingObjectives(dt);
    updateCargoObjective(input, dt);
    updateRescueObjective();
    updateGhost(dt);
    if (G.screen === 'flight') updateGroundContact();
    if (G.screen === 'flight' && s.hull <= 0) crashSortie(SW.crashCauseName(s, null));
    G.showDecision = s.fuel < 25 && s.sortieScore > 0 && s.phase !== 'land';
    if (s.stalled && s.timeSec > G.stallBeepAt) {
      G.stallBeepAt = s.timeSec + 0.85;
      SW.playStallWarning();
    }
    SW.updateEngineAndWind(s, G.screen === 'flight');
  }

  /* ---------- rendering ---------- */

  function drawRain(timeSec, strength) {
    ctx.strokeStyle = 'rgba(200,220,245,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (var i = 0; i < 150 * strength; i++) {
      var x = (i * 173 + timeSec * 620) % 1400 - 60;
      var y = (i * 269 + timeSec * 1250) % 860 - 30;
      ctx.moveTo(x, y); ctx.lineTo(x - 13, y + 34);
    }
    ctx.stroke();
  }

  function renderFlight() {
    var s = G.state;
    var cockpit = G.camera === 'cockpit';
    var cam = cockpit ? SW.makeCockpitCamera(s, G.timeSec)
                      : SW.makeChaseCamera(s, G.timeSec);
    SW.drawPerspectiveWorld(ctx, cam, s, G.sortie, G.timeSec);

    ctx.save();
    ctx.translate(cam.cx, cam.cy); ctx.rotate(cam.rollRad); ctx.translate(-cam.cx, -cam.cy);
    if (s.phase === 'cargo' || (s.crate && !s.crate.landed)) {
      var target = SW.CARGO_TARGETS[G.sortie.n];
      if (target) SW.drawTargetZone(ctx, cam, target, G.timeSec);
    }
    for (var i = Math.min(G.rings.length - 1, s.ringIndex + 2); i >= 0; i--) {
      SW.drawRingGate(ctx, cam, G.rings[i], i === s.ringIndex && s.phase === 'rings', G.timeSec);
    }
    if (s.phase === 'rescue') {
      var m = rescueMarker();
      SW.drawObjectiveMarker(ctx, cam, m, m.label + ' — LOW + SLOW', '#7dffb0');
    } else if (s.phase === 'cargo') {
      var t = SW.CARGO_TARGETS[G.sortie.n];
      SW.drawObjectiveMarker(ctx, cam, { x: t.x, z: t.z, alt: 200 }, t.label, '#ff8a7a');
    } else if (s.phase === 'land' && !cockpit) {
      var lt = currentTarget();
      SW.drawObjectiveMarker(ctx, cam, lt, lt.runway.name + ' — BANK IT', '#7dffb0');
    } else if (G.rings[s.ringIndex]) {
      var ring = G.rings[s.ringIndex];
      var distNm = Math.max(0.1, Math.sqrt(
        Math.pow(ring.x - s.x, 2) + Math.pow(ring.z - s.z, 2)) / 6076);
      SW.drawObjectiveMarker(ctx, cam, ring,
        'RING ' + (s.ringIndex + 1) + ' · ' + distNm.toFixed(1) + ' NM', '#ffd98a');
    }
    SW.drawGhostRival(ctx, cam, G.ghost, G.timeSec);
    if (s.crate) SW.drawCargoCrate(ctx, cam, s.crate);
    if (!cockpit) SW.drawAircraftShadow(ctx, cam, s);
    if (s.phase === 'land') {
      SW.drawApproachLights(ctx, cam, currentTarget().runway, s, G.timeSec);
    }
    ctx.restore();

    if (G.sortie.verb === 'storm' || G.sortie.n === 8) drawRain(G.timeSec, G.sortie.verb === 'storm' ? 1 : 0.55);

    if (cockpit) {
      /* Left seat: dash, yoke and prop arc over the same dusk world. */
      SW.drawCockpitForeground(ctx, s, G.aircraft, G.sortie, G.bankedTotal,
                               G.lastInput, G.timeSec);
      SW.drawCockpitHud(ctx, s, G.sortie, G.aircraft, G.bankedTotal);
    } else {
      /* The mail plane itself: centre-left, medium, banking against the horizon. */
      var planeX = 560, planeY = 532 - s.pitchDeg * 3;
      SW.drawDamageSmoke(ctx, planeX, planeY, s.bankDeg, s.smoke, G.timeSec);
      SW.drawChaseAircraft(ctx, planeX, planeY, G.aircraft.spanPx, s.bankDeg, s.pitchDeg,
                           G.aircraft, G.timeSec, { throttle: s.throttle });
      SW.drawSlimHud(ctx, s, G.sortie, G.aircraft, G.bankedTotal);
    }
    var sub = 'SORTIE ' + G.sortie.n + ' · ' + G.sortie.name.toUpperCase()
      + (s.phase === 'rings' ? ' — CLEAN 90–140 KT = x2' : '');
    SW.drawObjectiveBanner(ctx, SW.sortieObjectiveText(G.sortie, s), sub);
    if (G.showDecision) SW.drawDecisionBanner(ctx, s, cockpit ? 438 : 624);
    var warnY = cockpit ? 288 : 196;
    if (s.stalled) SW.drawWarningBanner(ctx, 'STALL — NOSE DOWN, ADD POWER', null, warnY);
    else if (s.flapOverspeed) SW.drawWarningBanner(ctx, 'FLAPS OVERSPEED — RETRACT [F]', '#ffb84d', warnY);
    else if (s.overspeed) SW.drawWarningBanner(ctx, 'OVERSPEED — THROTTLE BACK', '#ffb84d', warnY);
    else if (s.engineOut) SW.drawWarningBanner(ctx, 'ENGINE OUT — GLIDE TO A STRIP', null, warnY);
    if (s.message && s.timeSec < s.messageUntil) {
      SW.drawToastMessage(ctx, s.message, cockpit ? 498 : 596);
    }
    if (G.paused) drawPauseOverlay();
    if (G.help) drawHelpOverlay();
  }

  function dimWorld(coverState) {
    var cam = SW.makeChaseCamera(coverState, G.timeSec);
    SW.drawPerspectiveWorld(ctx, cam, coverState, G.sortie, G.timeSec);
    ctx.fillStyle = 'rgba(9,14,30,0.58)';
    ctx.fillRect(0, 0, 1280, 800);
  }

  function starRow(x, y, stars, size) {
    ctx.font = 'bold ' + (size || 30) + 'px system-ui, sans-serif';
    ctx.textAlign = 'left';
    for (var i = 0; i < 3; i++) {
      ctx.fillStyle = i < stars ? '#ffd98a' : 'rgba(200,215,235,0.35)';
      ctx.fillText('★', x + i * ((size || 30) + 4), y);
    }
  }

  function renderSelect() {
    if (!G.state) startSortie();
    var demo = G.state;
    demo.x = -160; demo.z = 4350; demo.alt = 620; demo.headingDeg = 3;
    demo.bankDeg = -14; demo.pitchDeg = 3;
    dimWorld(demo);
    ctx.textAlign = 'center';
    ctx.font = 'bold 72px system-ui, sans-serif';
    ctx.lineWidth = 10; ctx.strokeStyle = 'rgba(10,18,34,0.9)';
    ctx.strokeText('SALTWIND COURIER', 640, 84);
    ctx.fillStyle = '#fff3d6';
    ctx.fillText('SALTWIND COURIER', 640, 84);
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillStyle = '#ffd98a';
    ctx.fillText('9 sorties · 45 rings · 3 aircraft — every ring is fuel, every landing banks your score', 640, 126);

    G.cardRects = [];
    var verbWord = { rings: 'RING RUN', cargo: 'CARGO DROP', rescue: 'RESCUE PASS', storm: 'STORM FINAL' };
    SW.SORTIES.forEach(function (sortie, i) {
      var col = i % 3, row = Math.floor(i / 3);
      var x = 56 + col * 396, y = 152 + row * 128, w = 376, h = 114;
      G.cardRects.push({ x: x, y: y, w: w, h: h, idx: i });
      var selected = i === G.sortieIdx;
      ctx.fillStyle = selected ? 'rgba(70,44,20,0.92)' : 'rgba(13,22,42,0.88)';
      ctx.strokeStyle = selected ? '#ffb84d' : 'rgba(255,214,150,0.4)';
      ctx.lineWidth = selected ? 4 : 2;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x, y, w, h, 14); else ctx.rect(x, y, w, h);
      ctx.fill(); ctx.stroke();
      ctx.textAlign = 'left';
      ctx.font = 'bold 27px system-ui, sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(sortie.n + '. ' + sortie.name, x + 18, y + 38);
      ctx.font = 'bold 21px system-ui, sans-serif';
      ctx.fillStyle = '#ffd98a';
      ctx.fillText(verbWord[sortie.verb] + ' · ' + sortie.rings + ' RINGS · WIND ' + sortie.windKt + 'KT', x + 18, y + 72);
      ctx.fillStyle = '#cfe3f5';
      ctx.fillText('PAR ' + sortie.par, x + 18, y + 102);
      starRow(x + 238, y + 104, G.stars[i], 30);
    });

    G.planeRects = [];
    SW.AIRCRAFT.forEach(function (plane, i) {
      var x = 56 + i * 396, y = 548, w = 376, h = 168;
      G.planeRects.push({ x: x, y: y, w: w, h: h, idx: i });
      var selected = i === G.aircraftIdx;
      ctx.fillStyle = selected ? 'rgba(70,44,20,0.92)' : 'rgba(13,22,42,0.88)';
      ctx.strokeStyle = selected ? '#ffb84d' : 'rgba(255,214,150,0.4)';
      ctx.lineWidth = selected ? 4 : 2;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x, y, w, h, 14); else ctx.rect(x, y, w, h);
      ctx.fill(); ctx.stroke();
      SW.drawChaseAircraft(ctx, x + 108, y + 66, 188, -8, 2, plane, G.timeSec, { throttle: 0.6 });
      ctx.textAlign = 'left';
      ctx.font = 'bold 30px system-ui, sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(plane.name, x + 208, y + 44);
      ctx.font = 'bold 19px system-ui, sans-serif';
      ctx.fillStyle = '#cfe3f5';
      ctx.fillText(plane.role, x + 208, y + 72);
      ctx.fillStyle = '#ffd98a';
      ctx.fillText('SPD ' + plane.maxSpeedKt + ' KT', x + 208, y + 104);
      ctx.fillText('TANK ' + plane.fuelTank + ' · STALL ' + plane.stallKt, x + 208, y + 132);
      ctx.fillStyle = '#7dffb0';
      ctx.fillText('AGILITY x' + plane.agility.toFixed(2), x + 24, y + 148);
    });

    ctx.textAlign = 'center';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 23px system-ui, sans-serif';
    ctx.fillText('CLICK SORTIE + PLANE, ENTER TO FLY · W/S THROTTLE · A/D BANK · C COCKPIT · F FLAPS · SPACE DROP', 640, 762);
  }

  function renderDebrief() {
    var d = G.debrief;
    var demo = G.state;
    demo.x = -160; demo.z = 4350; demo.alt = 620; demo.headingDeg = 3;
    demo.bankDeg = -10; demo.pitchDeg = 2;
    dimWorld(demo);

    /* Grade panel, left. */
    SW.hudPanel(ctx, 44, 40, 520, 470);
    ctx.textAlign = 'center';
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.fillStyle = '#ffd98a';
    ctx.fillText('LANDED — ' + d.runwayName, 304, 96);
    ctx.font = 'bold 190px system-ui, sans-serif';
    ctx.lineWidth = 12; ctx.strokeStyle = 'rgba(10,18,34,0.9)';
    ctx.strokeText(d.grade, 304, 292);
    ctx.fillStyle = d.grade === 'S' ? '#ffd98a' : '#ffffff';
    ctx.fillText(d.grade, 304, 292);
    ctx.font = 'bold 27px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(d.words, 304, 340);
    ctx.font = 'bold 29px system-ui, sans-serif';
    ctx.fillStyle = '#cfe3f5';
    ctx.fillText('TOUCHDOWN ' + d.vsFpm + ' FPM · ' + d.speedKt + ' KT', 304, 392);
    ctx.fillText('CENTRELINE ' + d.centreFt + ' FT · FUEL LEFT ' + d.fuelLeft, 304, 434);
    ctx.fillStyle = '#7dffb0';
    ctx.font = 'bold 36px system-ui, sans-serif';
    ctx.fillText(d.sortieScore + ' x' + d.multiplier + ' = BANKED ' + d.bankedPoints, 304, 486);

    /* Nine-sortie board, right. */
    SW.hudPanel(ctx, 600, 40, 636, 470);
    ctx.textAlign = 'left';
    ctx.font = 'bold 32px system-ui, sans-serif';
    ctx.fillStyle = '#ffd98a';
    ctx.fillText('SORTIE BOARD · BANKED ' + G.bankedTotal, 632, 90);
    SW.SORTIES.forEach(function (sortie, i) {
      var y = 138 + i * 42;
      ctx.font = 'bold 26px system-ui, sans-serif';
      ctx.fillStyle = i === G.sortieIdx ? '#ffffff' : '#cfe3f5';
      ctx.fillText(sortie.n + '. ' + sortie.name + ' — ' + sortie.rings + ' rings', 632, y);
      starRow(1064, y, G.stars[i], 28);
    });

    /* Three aircraft with real stats, bottom. */
    SW.AIRCRAFT.forEach(function (plane, i) {
      var x = 44 + i * 410, y = 532, w = 392, h = 196;
      SW.hudPanel(ctx, x, y, w, h);
      SW.drawChaseAircraft(ctx, x + 104, y + 74, 184, -8, 2, plane, G.timeSec, { throttle: 0.6 });
      ctx.textAlign = 'left';
      ctx.font = 'bold 30px system-ui, sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(plane.name, x + 208, y + 52);
      ctx.font = 'bold 23px system-ui, sans-serif';
      ctx.fillStyle = '#ffd98a';
      ctx.fillText('SPD ' + plane.maxSpeedKt + ' KT', x + 208, y + 90);
      ctx.fillText('TANK ' + plane.fuelTank, x + 208, y + 122);
      ctx.fillStyle = '#7dffb0';
      ctx.fillText('AGILITY x' + plane.agility.toFixed(2), x + 208, y + 154);
      ctx.fillStyle = '#cfe3f5';
      ctx.fillText(plane.role, x + 24, y + 182);
    });
    ctx.textAlign = 'center';
    ctx.font = 'bold 28px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('ENTER — NEXT SORTIE    ·    ESC — SORTIE BOARD', 640, 768);
  }

  function renderCrash() {
    var demo = G.state;
    dimWorld(demo);
    SW.hudPanel(ctx, 240, 190, 800, 360);
    ctx.textAlign = 'center';
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillStyle = '#ff7a66';
    ctx.fillText('SORTIE LOST', 640, 282);
    ctx.font = 'bold 32px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('Cause: ' + G.crashCause, 640, 348);
    ctx.fillStyle = '#ffd98a';
    ctx.fillText(G.lostScore + ' PTS WENT DOWN WITH THE POST', 640, 404);
    ctx.fillStyle = '#cfe3f5';
    ctx.font = 'bold 28px system-ui, sans-serif';
    ctx.fillText('BANKED TOTAL SAFE: ' + G.bankedTotal, 640, 452);
    ctx.fillStyle = '#ffffff';
    ctx.fillText('ENTER — FLY IT AGAIN    ·    ESC — SORTIE BOARD', 640, 512);
  }

  function drawPauseOverlay() {
    ctx.fillStyle = 'rgba(9,14,30,0.66)';
    ctx.fillRect(0, 0, 1280, 800);
    ctx.textAlign = 'center';
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('PAUSED', 640, 360);
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillStyle = '#ffd98a';
    ctx.fillText('P — RESUME · H — CONTROLS · R — RESTART SORTIE · ESC — BOARD', 640, 424);
  }

  function drawHelpOverlay() {
    ctx.fillStyle = 'rgba(9,14,30,0.78)';
    ctx.fillRect(0, 0, 1280, 800);
    SW.hudPanel(ctx, 260, 96, 760, 608);
    ctx.textAlign = 'left';
    ctx.font = 'bold 40px system-ui, sans-serif';
    ctx.fillStyle = '#ffd98a';
    ctx.fillText('FLYING THE POST', 316, 162);
    var lines = [
      'W / S — throttle up / down',
      'A / D or ← → — bank (turn comes from bank)',
      '↑ / ↓ — pitch · hold mouse + move to steer',
      'C — cockpit / chase camera',
      'F — flaps: slower stall, more lift, more drag',
      'SPACE — drop the cargo crate',
      'Fly rings at 90–140 kt for CLEAN x2 (+6 fuel)',
      'Climb bleeds speed. Below stall speed, nose drops.',
      'Fuel low? LAND TO BANK — or push for the next ring.',
      'Crash loses the sortie score. Banked points are safe.',
      'P pause · H help · M mute · R restart'
    ];
    ctx.font = 'bold 27px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    lines.forEach(function (line, i) { ctx.fillText(line, 316, 218 + i * 45); });
  }

  /* ---------- input routing ---------- */

  function onKeyTap(k) {
    if (k === 'm') { SW.toggleMute(); return; }
    if (G.screen === 'select') {
      if (k === 'enter') { G.frozen = false; startSortie(); G.screen = 'flight'; }
      if (k === 'arrowright') G.sortieIdx = Math.min(8, G.sortieIdx + 1);
      if (k === 'arrowleft') G.sortieIdx = Math.max(0, G.sortieIdx - 1);
      if (k === 'arrowdown') G.sortieIdx = Math.min(8, G.sortieIdx + 3);
      if (k === 'arrowup') G.sortieIdx = Math.max(0, G.sortieIdx - 3);
      if (k === 'a') G.aircraftIdx = (G.aircraftIdx + 2) % 3;
      if (k === 'd') G.aircraftIdx = (G.aircraftIdx + 1) % 3;
      if (/^[1-9]$/.test(k)) G.sortieIdx = Number(k) - 1;
      G.sortie = SW.SORTIES[G.sortieIdx]; G.aircraft = SW.AIRCRAFT[G.aircraftIdx];
      return;
    }
    if (G.screen === 'flight') {
      if (k === 'p') G.paused = !G.paused;
      if (k === 'h') G.help = !G.help;
      if (k === 'c') {
        G.camera = G.camera === 'cockpit' ? 'chase' : 'cockpit';
        toast(G.camera === 'cockpit' ? 'COCKPIT VIEW — C FOR CHASE'
                                     : 'CHASE VIEW — C FOR COCKPIT', 2.2);
      }
      if (k === 'f') {
        G.state.flaps = !G.state.flaps;
        toast(G.state.flaps
          ? 'FLAPS DOWN — STALL ' + SW.effectiveStallKt(G.aircraft, G.state) + ' KT, MORE DRAG'
          : 'FLAPS UP — CLEAN WING', 2.4);
      }
      if (k === 'r') { startSortie(); }
      if (k === 'escape') { G.screen = 'select'; G.frozen = false; }
      return;
    }
    if (G.screen === 'debrief' || G.screen === 'crash') {
      if (k === 'enter') {
        if (G.screen === 'debrief') G.sortieIdx = Math.min(8, G.sortieIdx + 1);
        G.frozen = false; startSortie(); G.screen = 'flight';
      }
      if (k === 'escape') { G.screen = 'select'; G.frozen = false; }
    }
  }

  function handleClicks() {
    var click = SW.consumeMouseClick();
    if (!click || G.screen !== 'select') return;
    G.cardRects.forEach(function (r) {
      if (click.x >= r.x && click.x <= r.x + r.w && click.y >= r.y && click.y <= r.y + r.h) {
        G.sortieIdx = r.idx;
      }
    });
    G.planeRects.forEach(function (r) {
      if (click.x >= r.x && click.x <= r.x + r.w && click.y >= r.y && click.y <= r.y + r.h) {
        G.aircraftIdx = r.idx;
      }
    });
    G.sortie = SW.SORTIES[G.sortieIdx]; G.aircraft = SW.AIRCRAFT[G.aircraftIdx];
  }

  /* ---------- boot + main loop ---------- */

  startSortie();
  var hash = (window.location.hash || '').replace('#', '');
  var params = {};
  hash.split('&').forEach(function (pair) {
    var kv = pair.split('=');
    if (kv.length === 2) params[kv[0]] = kv[1];
  });
  if (params.scene) SW.applyScreenshotScene(G, params.scene);
  SW.installInputControls(canvas, onKeyTap);

  var lastMs = performance.now();
  function frame(nowMs) {
    var dt = Math.min(0.033, (nowMs - lastMs) / 1000);
    lastMs = nowMs;
    G.timeSec += dt;
    handleClicks();
    if (G.screen === 'flight' && !G.paused && !G.help && !G.frozen) updateFlight(dt);
    if (G.screen === 'select') renderSelect();
    else if (G.screen === 'flight') renderFlight();
    else if (G.screen === 'debrief') renderDebrief();
    else if (G.screen === 'crash') renderCrash();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

})(window.SW);
