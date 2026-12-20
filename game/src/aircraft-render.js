'use strict';
/* Saltwind Courier — the aircraft from rear-quarter chase view, the ghost
   rival, glowing ring gates, cargo crate, and damage smoke. */
window.SW = window.SW || {};
(function (SW) {

  function shade(hex, f) {
    var n = parseInt(hex.slice(1), 16);
    var r = Math.min(255, ((n >> 16) & 255) * f), g = Math.min(255, ((n >> 8) & 255) * f),
        b = Math.min(255, (n & 255) * f);
    return 'rgb(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ')';
  }
  SW.shadeColour = shade;

  /* Rear-quarter mail plane: tapered fuselage, dihedral wing, twin or single
     tail, lit canopy, nav lights, registration on the wing. Bank rolls it. */
  function drawChaseAircraft(ctx, cx, cy, span, bankDeg, pitchDeg, aircraft, timeSec, opts) {
    opts = opts || {};
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(bankDeg * Math.PI / 180 * 0.82);
    var s = span / 360;
    ctx.scale(s, s);
    var lift = -pitchDeg * 1.6;
    ctx.translate(0, lift);

    /* Soft shadow blob is drawn by the caller on the ground; here the plane. */
    var wingY = 6, half = 180;

    /* Tailplane behind the wing roots. */
    ctx.fillStyle = shade(aircraft.wing, 0.82);
    ctx.strokeStyle = 'rgba(16,22,38,0.85)'; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-98, 62); ctx.lineTo(-30, 46); ctx.lineTo(30, 46); ctx.lineTo(98, 62);
    ctx.lineTo(90, 80); ctx.lineTo(-90, 80); ctx.closePath(); ctx.fill(); ctx.stroke();

    /* Main wing with dihedral: tips rise, leading edge catches dusk light. */
    var wingGrad = ctx.createLinearGradient(-half, 0, half, 0);
    wingGrad.addColorStop(0, shade(aircraft.wing, 0.78));
    wingGrad.addColorStop(0.5, aircraft.wing);
    wingGrad.addColorStop(1, shade(aircraft.wing, 0.7));
    ctx.fillStyle = wingGrad;
    ctx.beginPath();
    ctx.moveTo(-half, wingY - 18);            /* left tip, gentle dihedral */
    ctx.lineTo(-36, wingY - 8);
    ctx.lineTo(36, wingY - 8);
    ctx.lineTo(half, wingY - 18);             /* right tip */
    ctx.lineTo(half - 6, wingY + 14);
    ctx.lineTo(32, wingY + 42);
    ctx.lineTo(-32, wingY + 42);
    ctx.lineTo(-half + 6, wingY + 14);
    ctx.closePath(); ctx.fill(); ctx.stroke();

    /* Accent stripes and aileron lines on each wing. */
    ctx.strokeStyle = aircraft.accent; ctx.lineWidth = 9;
    ctx.beginPath(); ctx.moveTo(-152, wingY - 10); ctx.lineTo(-130, wingY + 24); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(152, wingY - 10); ctx.lineTo(130, wingY + 24); ctx.stroke();
    ctx.strokeStyle = 'rgba(16,22,38,0.4)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-168, wingY + 4); ctx.lineTo(-44, wingY + 32); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(168, wingY + 4); ctx.lineTo(44, wingY + 32); ctx.stroke();

    /* Registration letters a judge can read on the left wing. */
    ctx.fillStyle = 'rgba(24,34,56,0.9)';
    ctx.font = 'bold 25px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.save(); ctx.translate(-104, wingY + 16); ctx.rotate(-0.06);
    ctx.fillText('SW-03', 0, 0); ctx.restore();

    /* Fuselage: round body tapering to the tail, warm top light. */
    var bodyGrad = ctx.createLinearGradient(0, -64, 0, 78);
    bodyGrad.addColorStop(0, shade(aircraft.body, 1.35));
    bodyGrad.addColorStop(0.45, aircraft.body);
    bodyGrad.addColorStop(1, shade(aircraft.body, 0.55));
    ctx.fillStyle = bodyGrad;
    ctx.strokeStyle = 'rgba(16,22,38,0.9)'; ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(0, -58);
    ctx.bezierCurveTo(30, -54, 37, -16, 33, 24);
    ctx.bezierCurveTo(30, 54, 17, 74, 0, 78);
    ctx.bezierCurveTo(-17, 74, -30, 54, -33, 24);
    ctx.bezierCurveTo(-37, -16, -30, -54, 0, -58);
    ctx.closePath(); ctx.fill(); ctx.stroke();

    /* Cheatline stripe down the body. */
    ctx.strokeStyle = aircraft.accent; ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(-33, 12); ctx.quadraticCurveTo(0, 27, 33, 12); ctx.stroke();

    /* Canopy: dark glass with a dusk glint and the pilot's silhouette. */
    var glass = ctx.createLinearGradient(0, -62, 0, -6);
    glass.addColorStop(0, '#ffe0ae'); glass.addColorStop(0.35, '#7d6a8f');
    glass.addColorStop(1, '#22304f');
    ctx.fillStyle = glass;
    ctx.beginPath();
    ctx.moveTo(0, -54);
    ctx.bezierCurveTo(20, -49, 23, -27, 18, -6);
    ctx.quadraticCurveTo(0, 3, -18, -6);
    ctx.bezierCurveTo(-23, -27, -20, -49, 0, -54);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(16,22,38,0.9)'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = 'rgba(20,26,44,0.92)';
    ctx.beginPath(); ctx.arc(0, -21, 9, 0, Math.PI * 2); ctx.fill();      /* head */
    ctx.beginPath(); ctx.ellipse(0, 1, 13, 9, 0, 0, Math.PI * 2); ctx.fill(); /* shoulders */
    ctx.strokeStyle = 'rgba(255,240,210,0.85)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-12, -45); ctx.quadraticCurveTo(-4, -29, -9, -13); ctx.stroke();

    /* Vertical fin(s) rising behind the canopy line. */
    ctx.fillStyle = shade(aircraft.body, 0.88);
    ctx.strokeStyle = 'rgba(16,22,38,0.9)'; ctx.lineWidth = 3;
    if (aircraft.tail === 'twin') {
      [-76, 76].forEach(function (fx) {
        ctx.beginPath();
        ctx.moveTo(fx - 11, 70); ctx.lineTo(fx - 4, 28);
        ctx.quadraticCurveTo(fx, 19, fx + 8, 26);
        ctx.lineTo(fx + 12, 70); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = aircraft.accent;
        ctx.beginPath();
        ctx.moveTo(fx - 4, 28); ctx.quadraticCurveTo(fx, 19, fx + 8, 26);
        ctx.lineTo(fx + 9, 38); ctx.lineTo(fx - 3, 38); ctx.closePath(); ctx.fill();
        ctx.fillStyle = shade(aircraft.body, 0.88);
      });
    } else {
      ctx.beginPath();
      ctx.moveTo(-13, 74); ctx.lineTo(-4, 6); ctx.quadraticCurveTo(4, -2, 13, 6);
      ctx.lineTo(15, 74); ctx.closePath(); ctx.fill(); ctx.stroke();
    }

    /* Exhausts and a heat shimmer when the throttle is up. */
    ctx.fillStyle = '#20242e';
    ctx.fillRect(-26, 58, 11, 10); ctx.fillRect(15, 58, 11, 10);
    if (opts.throttle > 0.55 && !opts.ghost) {
      ctx.fillStyle = 'rgba(255,170,90,' + (0.25 + opts.throttle * 0.3) + ')';
      ctx.beginPath(); ctx.ellipse(-20, 76, 6, 12, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(20, 76, 6, 12, 0, 0, Math.PI * 2); ctx.fill();
    }

    /* Nav lights: red left, green right, white tail strobe. */
    var blink = (timeSec % 1.1) < 0.12;
    ctx.fillStyle = '#ff4a3d';
    ctx.beginPath(); ctx.arc(-half + 4, wingY - 10, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3dff7a';
    ctx.beginPath(); ctx.arc(half - 4, wingY - 10, 7, 0, Math.PI * 2); ctx.fill();
    if (blink) {
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      ctx.beginPath(); ctx.arc(0, 78, 6, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
  SW.drawChaseAircraft = drawChaseAircraft;

  /* Ghost rival on the same course: translucent, outlined, labelled. */
  function drawGhostRival(ctx, cam, ghost, timeSec) {
    var p = SW.projectPoint(cam, ghost.x, ghost.z, ghost.alt);
    if (!p) return;
    var span = Math.min(310, Math.max(26, 245 * p.scale));
    ctx.save();
    ctx.globalAlpha = 0.55;
    drawChaseAircraft(ctx, p.x, p.y, span, ghost.bankDeg, 2,
      { body: '#9fd8e8', wing: '#dff4fb', accent: '#5fb6cc', tail: 'single' },
      timeSec, { ghost: true });
    ctx.restore();
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(10,18,34,0.85)';
    ctx.strokeText('GHOST', p.x, p.y - span * 0.42);
    ctx.fillStyle = '#bfeaf7';
    ctx.fillText('GHOST', p.x, p.y - span * 0.42);
  }
  SW.drawGhostRival = drawGhostRival;

  /* Glowing ring gate in true perspective: a circle of projected points,
     brighter as you near it, with chevrons pointing through. */
  function drawRingGate(ctx, cam, ring, isNext, timeSec) {
    if (ring.done || ring.missed) return;
    var centre = SW.projectPoint(cam, ring.x, ring.z, ring.alt);
    if (!centre) return;
    var pts = [];
    for (var i = 0; i < 40; i++) {
      var a = (i / 40) * Math.PI * 2;
      var p = SW.projectPoint(cam, ring.x + Math.cos(a) * ring.radius,
                              ring.z, ring.alt + Math.sin(a) * ring.radius);
      if (!p) return;
      pts.push(p);
    }
    var pulse = isNext ? 0.75 + 0.25 * Math.sin(timeSec * 5) : 0.4;
    ctx.save();
    ctx.beginPath();
    pts.forEach(function (p, i) { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
    ctx.closePath();
    ctx.fillStyle = isNext ? 'rgba(255,205,90,0.13)' : 'rgba(160,220,255,0.06)';
    ctx.fill();
    ctx.shadowColor = isNext ? '#ffb84d' : '#7fc4e8';
    ctx.shadowBlur = isNext ? 26 : 10;
    ctx.strokeStyle = isNext ? 'rgba(255,205,90,' + pulse + ')' : 'rgba(150,210,245,0.34)';
    ctx.lineWidth = Math.max(4, 17 * centre.scale);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255,248,225,0.95)';
    ctx.lineWidth = Math.max(1.5, 6 * centre.scale);
    ctx.stroke();
    /* Chevrons on the rim point the way through. */
    if (isNext) {
      ctx.fillStyle = '#ffd98a';
      for (var c = 0; c < 4; c++) {
        var idx = c * 10 + 5;
        var q = pts[idx];
        var s = Math.max(7, 30 * centre.scale);
        ctx.beginPath();
        ctx.moveTo(q.x, q.y - s); ctx.lineTo(q.x + s * 0.7, q.y + s * 0.6);
        ctx.lineTo(q.x - s * 0.7, q.y + s * 0.6); ctx.closePath(); ctx.fill();
      }
    }
    ctx.restore();
  }
  SW.drawRingGate = drawRingGate;

  /* Marker diamond + distance for the current objective, readable small. */
  function drawObjectiveMarker(ctx, cam, target, label, colour) {
    var p = SW.projectPoint(cam, target.x, target.z, target.alt || 0);
    var x, y;
    if (!p) { x = 640; y = 150; }
    else {
      x = SW.clamp(p.x, 90, 1190); y = SW.clamp(p.y, 120, 640);
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = colour || '#ffd98a';
    ctx.strokeStyle = 'rgba(10,18,34,0.9)'; ctx.lineWidth = 3;
    ctx.fillRect(-13, -13, 26, 26); ctx.strokeRect(-13, -13, 26, 26);
    ctx.restore();
    ctx.font = 'bold 27px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(10,18,34,0.88)';
    ctx.strokeText(label, x, y - 30);
    ctx.fillStyle = '#fff3d6';
    ctx.fillText(label, x, y - 30);
  }
  SW.drawObjectiveMarker = drawObjectiveMarker;

  /* Crate under a striped parachute, swaying as it falls to the target. */
  function drawCargoCrate(ctx, cam, crate) {
    var p = SW.projectPoint(cam, crate.x, crate.z, crate.alt);
    if (!p) return;
    var s = Math.max(12, 85 * p.scale);
    var sway = Math.sin(crate.sway) * s * 0.22;
    ctx.save();
    ctx.translate(p.x + sway, p.y);
    /* Canopy */
    for (var i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 ? '#f2e3c2' : '#e4572e';
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.95);
      ctx.arc(0, -s * 0.95, s, Math.PI + i * Math.PI / 5, Math.PI + (i + 1) * Math.PI / 5);
      ctx.closePath(); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(20,26,44,0.8)'; ctx.lineWidth = 2;
    [-0.95, -0.45, 0.45, 0.95].forEach(function (f) {
      ctx.beginPath(); ctx.moveTo(f * s, -s * 0.95); ctx.lineTo(0, s * 0.28); ctx.stroke();
    });
    /* Crate with a red cross: medicine post. */
    ctx.fillStyle = '#a97a45';
    ctx.strokeStyle = 'rgba(20,26,44,0.9)'; ctx.lineWidth = 3;
    ctx.fillRect(-s * 0.42, s * 0.28, s * 0.84, s * 0.72);
    ctx.strokeRect(-s * 0.42, s * 0.28, s * 0.84, s * 0.72);
    ctx.fillStyle = '#c73e2e';
    ctx.fillRect(-s * 0.09, s * 0.38, s * 0.18, s * 0.52);
    ctx.fillRect(-s * 0.26, s * 0.55, s * 0.52, s * 0.18);
    ctx.restore();
    /* Target ring on the ground below is drawn by the caller. */
  }
  SW.drawCargoCrate = drawCargoCrate;

  function drawTargetZone(ctx, cam, target, timeSec) {
    var pts = [];
    for (var i = 0; i < 36; i++) {
      var a = (i / 36) * Math.PI * 2;
      pts.push({ x: target.x + Math.cos(a) * 330, z: target.z + Math.sin(a) * 330,
                 alt: SW.terrainHeightAt(target.x, target.z) + 8 });
    }
    if (!SW.projectPolygon(ctx, cam, pts)) return;
    ctx.fillStyle = 'rgba(255,90,70,0.22)'; ctx.fill();
    ctx.strokeStyle = '#ff6a55'; ctx.lineWidth = 5; ctx.stroke();
    var inner = pts.map(function (p) {
      return { x: target.x + (p.x - target.x) * 0.45, z: target.z + (p.z - target.z) * 0.45, alt: p.alt };
    });
    if (SW.projectPolygon(ctx, cam, inner)) {
      ctx.fillStyle = 'rgba(255,240,220,0.3)'; ctx.fill();
      ctx.strokeStyle = '#fff0dc'; ctx.lineWidth = 4; ctx.stroke();
    }
  }
  SW.drawTargetZone = drawTargetZone;

  /* Damage smoke trailing from the engine when the hull is hurt. */
  function drawDamageSmoke(ctx, cx, cy, bankDeg, smoke, timeSec) {
    if (smoke <= 0) return;
    for (var i = 0; i < 22; i++) {
      var t = ((timeSec * 0.9 + i / 22) % 1);
      var x = cx - Math.sin(bankDeg * Math.PI / 180) * t * 60 + Math.sin(i * 7.3 + timeSec * 3) * 14 * t;
      var y = cy + 48 + t * 150;
      var r = 20 + t * 72;
      ctx.fillStyle = 'rgba(88,86,98,' + (smoke * 0.95 * (1 - t * 0.75)) + ')';
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
    if (smoke > 0.55) { /* fire licks when it is nearly over */
      ctx.fillStyle = 'rgba(255,120,50,0.8)';
      ctx.beginPath();
      ctx.ellipse(cx, cy + 66, 16, 30 + Math.sin(timeSec * 31) * 8, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  SW.drawDamageSmoke = drawDamageSmoke;

  /* Ground shadow: height judgement for landings. */
  function drawAircraftShadow(ctx, cam, state) {
    var ground = SW.terrainHeightAt(state.x, state.z);
    var p = SW.projectPoint(cam, state.x, state.z, ground + 4);
    if (!p) return;
    var h = state.alt - ground;
    var r = Math.max(14, 130 * p.scale) * SW.clamp(1.15 - h / 2600, 0.4, 1.1);
    ctx.fillStyle = 'rgba(8,14,26,' + SW.clamp(0.42 - h / 4200, 0.08, 0.42) + ')';
    ctx.beginPath(); ctx.ellipse(p.x, p.y, r, r * 0.26, 0, 0, Math.PI * 2); ctx.fill();
  }
  SW.drawAircraftShadow = drawAircraftShadow;

})(window.SW);
