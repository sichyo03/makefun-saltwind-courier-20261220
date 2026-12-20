'use strict';
/* Saltwind Courier — cockpit camera. Press C in flight to sit in the left
   seat: glareshield, five lit gauges, a yoke that answers your hands, the
   prop arc over the cowling, and the archipelago through the windshield.
   The chase camera stays one keypress away; both read the same world. */
window.SW = window.SW || {};
(function (SW) {

  /* Cockpit framing: eye at the pilot's head, horizon a touch higher than
     chase and rolling harder with bank, the way a real horizon does. */
  function makeCockpitCamera(state, timeSec) {
    var cam = SW.makeChaseCamera(state, timeSec);
    cam.horizonY -= 30;
    cam.rollRad = -state.bankDeg * Math.PI / 180 * 0.88;
    cam.cx = 640 + (state.shake > 0 ? Math.sin(timeSec * 61) * state.shake * 7 : 0);
    return cam;
  }
  SW.makeCockpitCamera = makeCockpitCamera;

  /* Sequenced approach lights running in to the threshold, green threshold
     bar, and a PAPI pair that reads the glidepath honestly: white means
     high, red means low, two-and-two means you are on the slope. */
  function drawApproachLights(ctx, cam, runway, state, timeSec) {
    var distToThreshold = Math.max(1, runway.z0 - state.z);
    for (var i = 1; i <= 7; i++) {
      var z = runway.z0 - i * 230;
      var p = SW.projectPoint(cam, runway.x, z, 12);
      if (!p) continue;
      var chase = ((timeSec * 2.2 - i * 0.55) % 3.85 + 3.85) % 3.85;
      var lit = chase < 0.55 ? 1 : 0.55;
      var r = Math.max(3, 27 * p.scale);
      ctx.fillStyle = 'rgba(255,244,200,' + (0.38 * lit) + ')';
      ctx.beginPath(); ctx.arc(p.x, p.y, r * 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,250,225,' + lit + ')';
      ctx.strokeStyle = 'rgba(20,26,44,0.55)'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      /* Crossbar every other light, the classic rabbit's ladder. */
      if (i % 2 === 0) {
        [-88, 88].forEach(function (off) {
          var q = SW.projectPoint(cam, runway.x + off, z, 12);
          if (!q) return;
          ctx.fillStyle = 'rgba(255,244,200,' + (0.75 * lit) + ')';
          ctx.beginPath(); ctx.arc(q.x, q.y, Math.max(2, 13 * q.scale), 0, Math.PI * 2); ctx.fill();
        });
      }
    }
    /* Green threshold bar across the near end. */
    for (var k = -4; k <= 4; k++) {
      var t = SW.projectPoint(cam, runway.x + k * 26, runway.z0 + 10, 12);
      if (!t) continue;
      ctx.fillStyle = '#3dff7a';
      ctx.beginPath(); ctx.arc(t.x, t.y, Math.max(2.5, 16 * t.scale), 0, Math.PI * 2); ctx.fill();
    }
    /* PAPI: four boxes left of the threshold, coloured by glidepath error.
       On-slope height for a 3-degree path is distance x tan(3 deg). */
    var onSlopeAlt = distToThreshold * 0.0524 + 40;
    var err = state.alt - onSlopeAlt;
    var whites = err > 130 ? 4 : err > 45 ? 3 : err > -45 ? 2 : err > -130 ? 1 : 0;
    for (var b = 0; b < 4; b++) {
      var bp = SW.projectPoint(cam, runway.x - runway.halfWidth - 84 - b * 60,
                               runway.z0 + 260, 26);
      if (!bp) continue;
      var br = Math.max(2.5, 15 * bp.scale);
      ctx.fillStyle = b < whites ? '#fff6dd' : '#ff4a3d';
      ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 12;
      ctx.beginPath(); ctx.arc(bp.x, bp.y, br, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
    }
  }
  SW.drawApproachLights = drawApproachLights;

  function gaugeShell(ctx, cx, cy, r, label) {
    var g = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.45, r * 0.15, cx, cy, r);
    g.addColorStop(0, '#33456b'); g.addColorStop(0.7, '#16223c'); g.addColorStop(1, '#0b1322');
    ctx.fillStyle = '#0a0f1c';
    ctx.beginPath(); ctx.arc(cx, cy, r + 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = g;
    ctx.strokeStyle = '#c8a86a'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    /* Warm panel light washing the top of the glass. */
    ctx.fillStyle = 'rgba(255,205,130,0.13)';
    ctx.beginPath(); ctx.ellipse(cx, cy - r * 0.55, r * 0.8, r * 0.34, 0, 0, Math.PI * 2); ctx.fill();
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd98a';
    ctx.fillText(label, cx, cy + r * 0.62);
  }

  function needle(ctx, cx, cy, r, angleRad, colour) {
    ctx.strokeStyle = colour || '#ffffff';
    ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - Math.cos(angleRad) * r * 0.2, cy - Math.sin(angleRad) * r * 0.2);
    ctx.lineTo(cx + Math.cos(angleRad) * r * 0.8, cy + Math.sin(angleRad) * r * 0.8);
    ctx.stroke();
    ctx.fillStyle = '#e8e2d4';
    ctx.beginPath(); ctx.arc(cx, cy, 6.5, 0, Math.PI * 2); ctx.fill();
  }

  function digital(ctx, cx, cy, text, colour) {
    ctx.font = 'bold 25px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(6,10,20,0.9)';
    ctx.strokeText(text, cx, cy);
    ctx.fillStyle = colour || '#ffffff';
    ctx.fillText(text, cx, cy);
  }

  function ticks(ctx, cx, cy, r, angleFor, values, format) {
    values.forEach(function (v) {
      var a = angleFor(v);
      ctx.strokeStyle = 'rgba(223,234,246,0.85)'; ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r * 0.86, cy + Math.sin(a) * r * 0.86);
      ctx.lineTo(cx + Math.cos(a) * r * 0.97, cy + Math.sin(a) * r * 0.97);
      ctx.stroke();
      if (format) {
        ctx.fillStyle = '#dfeaf6';
        ctx.font = 'bold 16px system-ui, sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(format(v), cx + Math.cos(a) * r * 0.68, cy + Math.sin(a) * r * 0.68 + 5);
      }
    });
  }

  /* Airspeed: the 90-140 kt clean window painted green, the red arc ending
     at today's real stall speed — flaps move it, and the dial says so. */
  function drawSpeedGauge(ctx, cx, cy, r, state, aircraft) {
    gaugeShell(ctx, cx, cy, r, 'KT');
    function ang(kt) { return Math.PI * 0.75 + (SW.clamp(kt, 0, 220) / 220) * Math.PI * 1.5; }
    var stall = SW.effectiveStallKt(aircraft, state);
    ctx.lineWidth = 11;
    ctx.strokeStyle = '#e4572e';
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.82, ang(0), ang(stall)); ctx.stroke();
    ctx.strokeStyle = '#43d17c';
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.82, ang(90), ang(140)); ctx.stroke();
    ctx.strokeStyle = '#ffb84d';
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.82, ang(190), ang(220)); ctx.stroke();
    ticks(ctx, cx, cy, r, ang, [0, 40, 80, 120, 160, 200], function (v) { return String(v); });
    needle(ctx, cx, cy, r, ang(state.speedKt), '#ffffff');
    digital(ctx, cx, cy + r + 30, Math.round(state.speedKt) + ' KT',
            state.speedKt >= 90 && state.speedKt <= 140 ? '#7dffb0' : '#ffffff');
  }

  function drawAltGauge(ctx, cx, cy, r, state) {
    gaugeShell(ctx, cx, cy, r, 'ALT FT');
    function ang(v) { return -Math.PI / 2 + (v / 1000) * Math.PI * 2; }
    ticks(ctx, cx, cy, r, function (v) { return ang(v * 100); },
          [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], function (v) { return String(v); });
    needle(ctx, cx, cy, r * 0.66, ang(state.alt / 10), '#ffffff');
    needle(ctx, cx, cy, r, ang(state.alt % 1000), '#ffd98a');
    digital(ctx, cx, cy + r + 30, String(Math.max(0, Math.round(state.alt))), '#ffffff');
  }

  /* Attitude ball: sky over sea, bank ticks, fixed miniature wings. */
  function drawAttitudeGauge(ctx, cx, cy, r, state) {
    gaugeShell(ctx, cx, cy, r, 'ATT');
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, r - 3, 0, Math.PI * 2); ctx.clip();
    ctx.translate(cx, cy + SW.clamp(state.pitchDeg, -20, 20) * 1.7);
    ctx.rotate(-state.bankDeg * Math.PI / 180);
    ctx.fillStyle = '#3d6ea8'; ctx.fillRect(-r * 1.6, -r * 1.6, r * 3.2, r * 1.6);
    ctx.fillStyle = '#7a5230'; ctx.fillRect(-r * 1.6, 0, r * 3.2, r * 1.6);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(-r * 1.6, -1.5, r * 3.2, 3);
    ctx.restore();
    ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.62, cy); ctx.lineTo(cx - r * 0.2, cy);
    ctx.moveTo(cx + r * 0.2, cy); ctx.lineTo(cx + r * 0.62, cy);
    ctx.stroke();
    ctx.fillStyle = '#ffd98a';
    ctx.beginPath(); ctx.arc(cx, cy, 5, 0, Math.PI * 2); ctx.fill();
    digital(ctx, cx, cy + r + 30,
            (state.verticalFpm >= 0 ? '+' : '') + Math.round(state.verticalFpm / 10) * 10 + ' FPM',
            '#cfe3f5');
  }

  function drawCompassGauge(ctx, cx, cy, r, state) {
    gaugeShell(ctx, cx, cy, r, 'HDG');
    var pts = [['N', 0], ['NE', 45], ['E', 90], ['SE', 135],
               ['S', 180], ['SW', 225], ['W', 270], ['NW', 315]];
    pts.forEach(function (p) {
      var a = -Math.PI / 2 + (p[1] - state.headingDeg) * Math.PI / 180;
      ctx.fillStyle = p[0] === 'N' ? '#ff8a5c' : '#dfeaf6';
      ctx.font = 'bold ' + (p[0].length === 1 ? 22 : 16) + 'px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(p[0], cx + Math.cos(a) * r * 0.7, cy + Math.sin(a) * r * 0.7 + 7);
    });
    ctx.fillStyle = '#ffd98a';
    ctx.beginPath();
    ctx.moveTo(cx, cy - r - 4); ctx.lineTo(cx - 9, cy - r + 13); ctx.lineTo(cx + 9, cy - r + 13);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e8e2d4';
    ctx.beginPath(); ctx.arc(cx, cy, 6.5, 0, Math.PI * 2); ctx.fill();
    digital(ctx, cx, cy + r + 30,
            String(Math.round(state.headingDeg) % 360).padStart(3, '0') + '°', '#ffffff');
  }

  function drawFuelGauge(ctx, cx, cy, r, state, aircraft) {
    gaugeShell(ctx, cx, cy, r, 'FUEL');
    function ang(frac) { return Math.PI * 0.8 + SW.clamp(frac, 0, 1) * Math.PI * 1.4; }
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#e4572e';
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.82, ang(0), ang(0.25)); ctx.stroke();
    ctx.strokeStyle = '#43d17c';
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.82, ang(0.25), ang(1)); ctx.stroke();
    ticks(ctx, cx, cy, r, ang, [0, 0.5, 1], null);
    ctx.fillStyle = '#dfeaf6'; ctx.font = 'bold 17px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('E', cx + Math.cos(ang(0)) * r * 0.62, cy + Math.sin(ang(0)) * r * 0.62 + 6);
    ctx.fillText('F', cx + Math.cos(ang(1)) * r * 0.62, cy + Math.sin(ang(1)) * r * 0.62 + 6);
    needle(ctx, cx, cy, r, ang(state.fuel / aircraft.fuelTank),
           state.fuel < 25 ? '#ff7a66' : '#ffffff');
    digital(ctx, cx, cy + r + 30, String(Math.max(0, Math.round(state.fuel))),
            state.fuel < 25 ? '#ff7a66' : '#ffd98a');
  }

  function drawThrottleGauge(ctx, cx, cy, r, state) {
    gaugeShell(ctx, cx, cy, r, 'THR');
    function ang(frac) { return Math.PI * 0.8 + SW.clamp(frac, 0, 1) * Math.PI * 1.4; }
    ctx.lineWidth = 10;
    ctx.strokeStyle = state.engineOut ? '#e4572e' : '#ffb84d';
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.82, ang(0), ang(state.throttle)); ctx.stroke();
    ticks(ctx, cx, cy, r, ang, [0, 0.25, 0.5, 0.75, 1], null);
    needle(ctx, cx, cy, r, ang(state.throttle), '#ffffff');
    digital(ctx, cx, cy + r + 30, Math.round(state.throttle * 100) + '%',
            state.engineOut ? '#ff7a66' : '#7dffb0');
  }

  /* Warning lamps + the money placard on the left of the panel. */
  function drawLampCluster(ctx, x, y, state, bankedTotal) {
    var lamps = [
      ['STALL', state.stalled, '#ff4a3d'],
      ['FLAPS', !!state.flaps, '#43d17c'],
      ['ENGINE', state.engineOut, '#ff4a3d']
    ];
    lamps.forEach(function (lamp, i) {
      var lx = x, ly = y + i * 40;
      ctx.fillStyle = lamp[1] ? lamp[2] : 'rgba(30,42,66,0.9)';
      ctx.strokeStyle = 'rgba(200,168,106,0.8)'; ctx.lineWidth = 2;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(lx, ly, 118, 32, 7); else ctx.rect(lx, ly, 118, 32);
      ctx.fill(); ctx.stroke();
      ctx.font = 'bold 19px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillStyle = lamp[1] ? '#10182e' : 'rgba(207,227,245,0.55)';
      ctx.fillText(lamp[0], lx + 59, ly + 23);
    });
    ctx.textAlign = 'left';
    ctx.font = 'bold 19px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,217,138,0.9)';
    ctx.fillText('C — CHASE VIEW', x, y + 148);
  }

  /* Flap lever on the right console: handle sits where the flaps are. */
  function drawFlapLever(ctx, x, y, state) {
    ctx.font = 'bold 20px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd98a';
    ctx.fillText('FLAPS [F]', x + 30, y - 14);
    ctx.fillStyle = 'rgba(8,12,24,0.9)';
    ctx.strokeStyle = 'rgba(200,168,106,0.7)'; ctx.lineWidth = 2;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x + 18, y, 24, 118, 12); else ctx.rect(x + 18, y, 24, 118);
    ctx.fill(); ctx.stroke();
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.fillStyle = state.flaps ? 'rgba(207,227,245,0.55)' : '#ffffff';
    ctx.fillText('UP', x + 66, y + 24);
    ctx.fillStyle = state.flaps ? '#7dffb0' : 'rgba(207,227,245,0.55)';
    ctx.fillText('DOWN', x + 74, y + 112);
    var hy = state.flaps ? y + 92 : y + 26;
    ctx.strokeStyle = '#c8a86a'; ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x + 30, y + 59); ctx.lineTo(x + 30, hy); ctx.stroke();
    ctx.fillStyle = state.flaps ? '#43d17c' : '#e8e2d4';
    ctx.strokeStyle = 'rgba(10,16,30,0.9)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(x + 30, hy, 17, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }

  /* The yoke: rolls with your bank hand, pulls toward you as you pitch up.
     It is drawn over the panel, the way the real thing blocks the gauges. */
  function drawYoke(ctx, state, input) {
    var bankAxis = input ? input.bankAxis : 0;
    var pitchAxis = input ? input.pitchAxis : 0;
    var roll = (bankAxis * 0.62 + state.bankDeg / 52 * 0.38) * 0.68;
    var pull = pitchAxis * 26;
    var hubX = 640, hubY = 778 + pull;
    ctx.save();
    ctx.translate(hubX, hubY);
    ctx.rotate(roll);
    /* Column rising out of the floor shadow. */
    ctx.fillStyle = '#141c30';
    ctx.fillRect(-17, 6, 34, 90);
    /* Crossbar with two grips and a brass centre badge. */
    ctx.strokeStyle = '#2c3a5c'; ctx.lineWidth = 26; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-120, -32); ctx.quadraticCurveTo(0, 14, 120, -32);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,214,150,0.35)'; ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-120, -44); ctx.quadraticCurveTo(0, 2, 120, -44);
    ctx.stroke();
    [-120, 120].forEach(function (gx) {
      ctx.fillStyle = '#232f4f';
      ctx.strokeStyle = 'rgba(10,16,30,0.9)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(gx, -36, 21, 28, gx < 0 ? 0.35 : -0.35, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
    });
    ctx.fillStyle = '#2c3a5c';
    ctx.strokeStyle = '#c8a86a'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, 27, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.font = 'bold 17px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd98a';
    ctx.fillText('SW-03', 0, 6);
    ctx.restore();
  }

  /* Cowling hump and the prop arc, seen over the glareshield. */
  function drawNoseAndProp(ctx, state, aircraft, timeSec) {
    var cx = 640, cy = 492;
    /* Blurred prop disc with two ghost blades turning on propPhase. */
    ctx.save();
    ctx.fillStyle = 'rgba(220,228,240,0.07)';
    ctx.beginPath(); ctx.ellipse(cx, cy, 196, 188, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(235,240,250,0.20)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(cx, cy, 196, 188, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(235,240,250,0.10)';
    ctx.beginPath(); ctx.ellipse(cx, cy, 150, 143, 0, 0, Math.PI * 2); ctx.stroke();
    for (var b = 0; b < 2; b++) {
      var a = state.propPhase + b * Math.PI;
      ctx.save();
      ctx.translate(cx, cy); ctx.rotate(a);
      ctx.fillStyle = 'rgba(28,34,52,0.34)';
      ctx.beginPath(); ctx.ellipse(0, -104, 17, 88, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,214,150,0.5)';
      ctx.beginPath(); ctx.ellipse(0, -182, 15, 12, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    ctx.restore();
    /* Cowling: body colour, warm top light, exhaust stubs at the cheeks. */
    var g = ctx.createLinearGradient(0, 512, 0, 640);
    g.addColorStop(0, SW.shadeColour(aircraft.body, 1.3));
    g.addColorStop(0.55, aircraft.body);
    g.addColorStop(1, SW.shadeColour(aircraft.body, 0.5));
    ctx.fillStyle = g;
    ctx.strokeStyle = 'rgba(10,16,30,0.85)'; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(468, 648);
    ctx.bezierCurveTo(492, 548, 552, 504, 640, 500);
    ctx.bezierCurveTo(728, 504, 788, 548, 812, 648);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = aircraft.accent; ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(496, 596); ctx.quadraticCurveTo(640, 560, 784, 596); ctx.stroke();
    /* Spinner over the cowling crown. */
    ctx.fillStyle = '#d8d2c2';
    ctx.strokeStyle = 'rgba(10,16,30,0.85)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(cx, cy + 26, 24, 18, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = aircraft.accent;
    ctx.beginPath(); ctx.arc(cx, cy + 26, 7, 0, Math.PI * 2); ctx.fill();
  }

  /* Windshield pillars and the whole dashboard foreground, bottom ~30%. */
  function drawCockpitForeground(ctx, state, aircraft, sortie, bankedTotal, input, timeSec) {
    drawNoseAndProp(ctx, state, aircraft, timeSec);

    /* Pillars: thick at the dash, slim at the roof, rim-lit inside. */
    [[0, 1], [1280, -1]].forEach(function (side) {
      var edge = side[0], dir = side[1];
      var g = ctx.createLinearGradient(edge, 0, edge + dir * 210, 0);
      g.addColorStop(0, '#0d1526'); g.addColorStop(1, '#263354');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(edge, -10);
      ctx.lineTo(edge + dir * 52, -10);
      ctx.lineTo(edge + dir * 196, 592);
      ctx.lineTo(edge, 668);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(255,190,120,0.55)'; ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(edge + dir * 52, -10);
      ctx.lineTo(edge + dir * 196, 592);
      ctx.stroke();
    });

    /* Dashboard shell with a curved glareshield lip. */
    var dash = ctx.createLinearGradient(0, 552, 0, 800);
    dash.addColorStop(0, '#2a3757'); dash.addColorStop(0.25, '#1a2440'); dash.addColorStop(1, '#0d1426');
    ctx.fillStyle = dash;
    ctx.beginPath();
    ctx.moveTo(58, 800);
    ctx.lineTo(86, 612);
    ctx.quadraticCurveTo(320, 556, 640, 552);
    ctx.quadraticCurveTo(960, 556, 1194, 612);
    ctx.lineTo(1222, 800);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,190,120,0.75)'; ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(86, 612);
    ctx.quadraticCurveTo(320, 556, 640, 552);
    ctx.quadraticCurveTo(960, 556, 1194, 612);
    ctx.stroke();
    /* Panel screws along the lip. */
    ctx.fillStyle = 'rgba(200,168,106,0.85)';
    for (var sIdx = 0; sIdx < 9; sIdx++) {
      var sx = 170 + sIdx * 117;
      var sy = 592 - Math.sin((sIdx / 8) * Math.PI) * 26;
      ctx.beginPath(); ctx.arc(sx, sy, 4, 0, Math.PI * 2); ctx.fill();
    }
    /* Brass maker's plate. */
    ctx.font = 'bold 18px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,217,138,0.85)';
    ctx.fillText('SALTWIND POST · ' + aircraft.name, 640, 584);

    var cy = 668;
    drawLampCluster(ctx, 100, 616, state, bankedTotal);
    drawSpeedGauge(ctx, 308, cy, 62, state, aircraft);
    drawAltGauge(ctx, 462, cy, 56, state);
    drawAttitudeGauge(ctx, 592, cy - 16, 50, state);
    drawCompassGauge(ctx, 716, cy - 16, 56, state);
    drawFuelGauge(ctx, 848, cy, 50, state, aircraft);
    drawThrottleGauge(ctx, 966, cy, 50, state);
    drawFlapLever(ctx, 1058, 640, state);

    drawYoke(ctx, state, input);
  }
  SW.drawCockpitForeground = drawCockpitForeground;

  /* Cockpit HUD: same big ALT / SPD / HDG corners as chase, nudged inboard
     of the pillars, no bottom instrument strip — the dash is the strip. */
  function drawCockpitHud(ctx, state, sortie, aircraft, bankedTotal) {
    SW.drawCompassStrip(ctx, state.headingDeg);
    SW.hudPanel(ctx, 92, 12, 252, 104);
    SW.bigReadout(ctx, 110, 48, 'ALT', String(Math.max(0, Math.round(state.alt))), 'FT', 'left');
    SW.hudPanel(ctx, 936, 12, 252, 104);
    SW.bigReadout(ctx, 1170, 48, 'SPD', String(Math.round(state.speedKt)), 'KT', 'right',
                  state.stalled ? '#ff7a66'
                    : (state.speedKt >= 90 && state.speedKt <= 140 ? '#7dffb0' : '#ffffff'));
    ctx.font = 'bold 27px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffd98a';
    ctx.fillText('HDG ' + String(Math.round(state.headingDeg) % 360).padStart(3, '0') + '°', 1170, 152);
    ctx.textAlign = 'left';
    ctx.fillStyle = state.flaps ? '#7dffb0' : 'rgba(207,227,245,0.75)';
    ctx.fillText(state.flaps ? 'FLAPS DOWN' : 'FLAPS UP', 110, 152);

    var fuelFrac = state.fuel / aircraft.fuelTank;
    SW.drawSlimBar(ctx, 112, 200, 208, 'FUEL ' + Math.max(0, Math.round(state.fuel)),
                   fuelFrac, state.fuel < 25 ? '#ff5a45' : '#ffb84d', state.fuel < 25);
    SW.drawSlimBar(ctx, 960, 200, 208, 'HULL ' + Math.round(state.hull),
                   state.hull / 100, state.hull < 50 ? '#ff5a45' : '#43d17c', state.hull < 50);

    /* Score at risk vs banked, same decision readout as chase. */
    SW.hudPanel(ctx, 92, 284, 238, 62);
    ctx.textAlign = 'left';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillStyle = '#ffd98a';
    ctx.fillText('AT RISK', 110, 310);
    ctx.fillText('BANKED', 228, 310);
    ctx.font = 'bold 32px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(String(state.sortieScore), 110, 340);
    ctx.fillStyle = '#7dffb0';
    ctx.fillText(String(bankedTotal), 228, 340);

    var xw = SW.crosswindKt(sortie, state.headingDeg);
    ctx.font = 'bold 25px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillStyle = Math.abs(xw) >= 14 ? '#ffb84d' : '#cfe3f5';
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(10,18,34,0.85)';
    var xwText = 'XWIND ' + (xw > 0 ? '→' : xw < 0 ? '←' : '·') + ' ' + Math.abs(xw) + ' KT';
    ctx.strokeText(xwText, 1170, 302);
    ctx.fillText(xwText, 1170, 302);

    /* Final-approach strip: strip name, approach speed, crosswind, flaps. */
    if (state.phase === 'land') {
      var text = 'FINAL · ' + Math.round(state.speedKt) + ' KT · XWIND '
        + (xw > 0 ? '→' : xw < 0 ? '←' : '·') + ' ' + Math.abs(xw) + ' KT'
        + (state.flaps ? ' · FLAPS DOWN' : ' · FLAPS UP [F]');
      ctx.font = 'bold 27px system-ui, sans-serif';
      var w = ctx.measureText(text).width + 52;
      SW.hudPanel(ctx, 640 - w / 2, 222, w, 48);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#7dffb0';
      ctx.fillText(text, 640, 256);
    }
  }
  SW.drawCockpitHud = drawCockpitHud;

})(window.SW);
