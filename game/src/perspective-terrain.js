'use strict';
/* Saltwind Courier — chase-camera perspective: dusk sky, sea, islands,
   village lights, lighthouse, volcano, and runway strips receding ahead. */
window.SW = window.SW || {};
(function (SW) {

  var W = 1280, H = 800, FOCAL = 860;

  /* Camera frame for this frame: heading, horizon height, roll from bank. */
  function makeChaseCamera(state, timeSec) {
    var shakeX = state.shake > 0 ? Math.sin(timeSec * 61) * state.shake * 7 : 0;
    var shakeY = state.shake > 0 ? Math.cos(timeSec * 53) * state.shake * 5 : 0;
    return {
      x: state.x, z: state.z, alt: state.alt,
      headingRad: state.headingDeg * Math.PI / 180,
      horizonY: 348 + state.pitchDeg * 7.5 + shakeY,
      rollRad: -state.bankDeg * Math.PI / 180 * 0.52,
      cx: W / 2 + shakeX, cy: H * 0.52
    };
  }
  SW.makeChaseCamera = makeChaseCamera;

  /* World point -> camera space: right, up, forward (feet). */
  function toCameraSpace(cam, x, z, alt) {
    var dx = x - cam.x, dz = z - cam.z;
    var sinH = Math.sin(cam.headingRad), cosH = Math.cos(cam.headingRad);
    return {
      right: dx * cosH - dz * sinH,
      fwd: dx * sinH + dz * cosH,
      up: (alt || 0) - cam.alt + 55
    };
  }
  SW.toCameraSpace = toCameraSpace;

  function projectPoint(cam, x, z, alt) {
    var c = toCameraSpace(cam, x, z, alt);
    if (c.fwd < 30) return null;
    var s = FOCAL / c.fwd;
    return { x: cam.cx + c.right * s, y: cam.horizonY - c.up * s, scale: s, fwd: c.fwd };
  }
  SW.projectPoint = projectPoint;

  /* Clip a world polygon against the near plane in camera space, then project. */
  function projectPolygon(ctx, cam, pts) {
    var camPts = pts.map(function (p) { return toCameraSpace(cam, p.x, p.z, p.alt || 0); });
    var clipped = [];
    for (var i = 0; i < camPts.length; i++) {
      var a = camPts[i], b = camPts[(i + 1) % camPts.length];
      var aIn = a.fwd >= 55, bIn = b.fwd >= 55;
      if (aIn) clipped.push(a);
      if (aIn !== bIn) {
        var t = (55 - a.fwd) / (b.fwd - a.fwd);
        clipped.push({ right: a.right + (b.right - a.right) * t,
                       up: a.up + (b.up - a.up) * t, fwd: 55 });
      }
    }
    if (clipped.length < 3) return false;
    ctx.beginPath();
    clipped.forEach(function (c, idx) {
      var s = FOCAL / c.fwd;
      var px = cam.cx + c.right * s, py = cam.horizonY - c.up * s;
      if (idx === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.closePath();
    return true;
  }
  SW.projectPolygon = projectPolygon;

  function drawDuskSky(ctx, cam, storm) {
    var g = ctx.createLinearGradient(0, -220, 0, cam.horizonY + 30);
    if (storm) {
      g.addColorStop(0, '#1c2438'); g.addColorStop(0.55, '#3a4358');
      g.addColorStop(0.85, '#6b6257'); g.addColorStop(1, '#8a7358');
    } else {
      g.addColorStop(0, '#1b2450'); g.addColorStop(0.42, '#4a3a72');
      g.addColorStop(0.72, '#b5536b'); g.addColorStop(0.92, '#f08a4b');
      g.addColorStop(1, '#ffc46b');
    }
    ctx.fillStyle = g;
    ctx.fillRect(-420, -420, W + 840, cam.horizonY + 450);

    /* Early stars up high, sun low ahead-left with a halo. */
    if (!storm) {
      ctx.fillStyle = 'rgba(255,244,214,0.8)';
      for (var i = 0; i < 70; i++) {
        var sx = (i * 173) % (W + 300) - 150, sy = (i * 97) % 240 - 60;
        ctx.globalAlpha = 0.25 + ((i * 7) % 10) / 16;
        ctx.fillRect(sx, sy, 2.2, 2.2);
      }
      ctx.globalAlpha = 1;
      var sun = projectPoint(cam, cam.x - 26000, cam.z + 42000, 1500);
      if (sun) {
        var halo = ctx.createRadialGradient(sun.x, sun.y, 8, sun.x, sun.y, 300);
        halo.addColorStop(0, 'rgba(255,214,140,0.95)');
        halo.addColorStop(0.25, 'rgba(255,160,90,0.45)');
        halo.addColorStop(1, 'rgba(255,140,80,0)');
        ctx.fillStyle = halo;
        ctx.beginPath(); ctx.arc(sun.x, sun.y, 300, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffe9b0';
        ctx.beginPath(); ctx.arc(sun.x, sun.y, 42, 0, Math.PI * 2); ctx.fill();
      }
    }
    drawCloudBands(ctx, cam, storm);
  }
  SW.drawDuskSky = drawDuskSky;

  function drawCloudBands(ctx, cam, storm) {
    for (var i = 0; i < 16; i++) {
      var wx = cam.x + Math.sin(i * 2.39) * 24000 + (i % 5 - 2) * 7000;
      var wz = cam.z + 9000 + i * 2600;
      var p = projectPoint(cam, wx, wz, 2400 + (i % 4) * 420);
      if (!p || p.y > cam.horizonY - 46) continue;
      var w = 2100 * p.scale, h = w * 0.1;
      ctx.fillStyle = storm ? 'rgba(40,48,66,0.45)' : 'rgba(255,183,150,0.26)';
      ctx.beginPath(); ctx.ellipse(p.x, p.y, w, h, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = storm ? 'rgba(58,68,90,0.42)' : 'rgba(255,214,180,0.3)';
      ctx.beginPath(); ctx.ellipse(p.x - w * 0.25, p.y - h * 0.7, w * 0.62, h * 0.8, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
  SW.drawCloudBands = drawCloudBands;

  function drawSea(ctx, cam, timeSec, storm) {
    var g = ctx.createLinearGradient(0, cam.horizonY, 0, H + 420);
    if (storm) {
      g.addColorStop(0, '#3d4a55'); g.addColorStop(0.4, '#26343f'); g.addColorStop(1, '#141e28');
    } else {
      g.addColorStop(0, '#a8625e'); g.addColorStop(0.1, '#42557c');
      g.addColorStop(0.38, '#1a4066'); g.addColorStop(1, '#0d2a48');
    }
    ctx.fillStyle = g;
    ctx.fillRect(-420, cam.horizonY, W + 840, H + 840 - cam.horizonY);

    /* Perspective wave lines sweeping under the plane sell the speed. */
    ctx.lineWidth = 2;
    var sinH = Math.sin(cam.headingRad), cosH = Math.cos(cam.headingRad);
    for (var i = 0; i < 30; i++) {
      var dist = 300 + i * i * 42 + ((timeSec * 300) % 260);
      ctx.strokeStyle = 'rgba(190,220,245,' + (0.16 - i * 0.004) + ')';
      for (var seg = 0; seg < 7; seg++) {
        var off = -7800 + seg * 2600 + ((i * 733 + seg * 389) % 1100);
        var cxw = cam.x + sinH * dist + cosH * off;
        var czw = cam.z + cosH * dist - sinH * off;
        var a = projectPoint(cam, cxw - cosH * 620, czw + sinH * 620, 0);
        var b = projectPoint(cam, cxw + cosH * 620, czw - sinH * 620, 0);
        if (!a || !b) continue;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
    }
    /* Sun glitter path. */
    if (!storm) {
      ctx.fillStyle = 'rgba(255,190,110,0.13)';
      ctx.beginPath();
      ctx.moveTo(cam.cx - 300, cam.horizonY + 4);
      ctx.lineTo(cam.cx - 110, cam.horizonY + 4);
      ctx.lineTo(cam.cx + 60, H + 300);
      ctx.lineTo(cam.cx - 560, H + 300);
      ctx.closePath(); ctx.fill();
    }
  }
  SW.drawSea = drawSea;

  function drawIsland(ctx, cam, island, storm) {
    var centre = toCameraSpace(cam, island.x, island.z, 0);
    if (centre.fwd < -island.r * 1.4) return;
    /* Beach rim, then green body, then shaded hill contours toward the peak. */
    if (projectPolygon(ctx, cam, SW.islandOutline(island, 1.08))) {
      ctx.fillStyle = 'rgba(255,240,220,0.55)'; ctx.fill(); /* surf foam */
    }
    if (projectPolygon(ctx, cam, SW.islandOutline(island, 1.04))) {
      ctx.fillStyle = storm ? '#8a7a5e' : '#e8c98f'; ctx.fill(); /* beach */
    }
    if (projectPolygon(ctx, cam, SW.islandOutline(island, 0.97))) {
      ctx.fillStyle = storm ? '#2c4a3c' : '#2e6b4a'; ctx.fill();
    }
    var bands = [0.78, 0.58, 0.38, 0.2];
    var greens = storm ? ['#33523f', '#2a4636', '#223a2d', '#1a2e24']
                       : ['#35754f', '#2c6645', '#24573b', '#1c4830'];
    for (var i = 0; i < bands.length; i++) {
      var pts = SW.islandOutline(island, bands[i]).map(function (p) {
        return { x: p.x, z: p.z, alt: island.h * (1 - bands[i]) * 0.92 };
      });
      if (projectPolygon(ctx, cam, pts)) { ctx.fillStyle = greens[i]; ctx.fill(); }
    }
    /* Tree speckle on the near slopes. */
    if (centre.fwd < 15000) {
      ctx.fillStyle = storm ? 'rgba(16,34,24,0.9)' : 'rgba(18,52,34,0.9)';
      for (var t = 0; t < 46; t++) {
        var a = t * 2.39996, rr = island.r * 0.82 * Math.sqrt((t % 17) / 17);
        var tx = island.x + Math.cos(a + island.seed) * rr;
        var tz = island.z + Math.sin(a + island.seed) * rr;
        var p = projectPoint(cam, tx, tz, SW.terrainHeightAt(tx, tz) + 26);
        if (!p) continue;
        var s = Math.max(2, 60 * p.scale);
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - s); ctx.lineTo(p.x - s * 0.45, p.y); ctx.lineTo(p.x + s * 0.45, p.y);
        ctx.closePath(); ctx.fill();
      }
    }
    if (island.volcano) drawVolcanoCrater(ctx, cam, island, storm);
  }
  SW.drawIsland = drawIsland;

  function drawVolcanoCrater(ctx, cam, island, storm) {
    /* Cone silhouette so the volcano reads as a mountain, not a disc. */
    var cone = [
      { x: island.x - island.r * 0.62, z: island.z, alt: 0 },
      { x: island.x - island.r * 0.16, z: island.z, alt: island.h * 0.97 },
      { x: island.x + island.r * 0.16, z: island.z, alt: island.h * 0.97 },
      { x: island.x + island.r * 0.62, z: island.z, alt: 0 }
    ];
    if (projectPolygon(ctx, cam, cone)) {
      ctx.fillStyle = storm ? '#274434' : '#2a5c42'; ctx.fill();
    }
    var top = projectPoint(cam, island.x, island.z, island.h);
    if (!top) return;
    var r = Math.max(6, 520 * top.scale);
    ctx.fillStyle = '#3a2c33';
    ctx.beginPath(); ctx.ellipse(top.x, top.y, r, r * 0.34, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = storm ? '#a34a2a' : '#ff7a33';
    ctx.beginPath(); ctx.ellipse(top.x, top.y, r * 0.55, r * 0.18, 0, 0, Math.PI * 2); ctx.fill();
    /* Smoke plume drifting with the evening wind. */
    for (var i = 0; i < 7; i++) {
      var p = projectPoint(cam, island.x - i * 330, island.z + i * 120, island.h + 220 + i * 300);
      if (!p) continue;
      ctx.fillStyle = 'rgba(210,190,200,' + (0.34 - i * 0.04) + ')';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, Math.max(8, (420 + i * 260) * p.scale),
                  Math.max(5, (200 + i * 120) * p.scale), 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  SW.drawVolcanoCrater = drawVolcanoCrater;

  function drawVillageLights(ctx, cam) {
    for (var i = 0; i < 34; i++) {
      var hx = SW.VILLAGE.x + Math.sin(i * 12.9898) * 1050;
      var hz = SW.VILLAGE.z + Math.cos(i * 7.233) * 820;
      var ground = SW.terrainHeightAt(hx, hz);
      var base = projectPoint(cam, hx, hz, ground);
      var roof = projectPoint(cam, hx, hz, ground + 64);
      if (!base || !roof) continue;
      var w = Math.min(54, Math.max(3, 105 * base.scale)), h = Math.min(66, Math.max(3, base.y - roof.y));
      ctx.fillStyle = '#4a3548';
      ctx.fillRect(base.x - w / 2, roof.y, w, h);
      ctx.fillStyle = '#2e2233';
      ctx.beginPath();
      ctx.moveTo(base.x - w * 0.62, roof.y); ctx.lineTo(base.x, roof.y - h * 0.42);
      ctx.lineTo(base.x + w * 0.62, roof.y); ctx.closePath(); ctx.fill();
      /* Lit windows: the village is awake for the mail. */
      ctx.fillStyle = '#ffd98a';
      var win = Math.max(1.6, w * 0.16);
      ctx.fillRect(base.x - w * 0.3, roof.y + h * 0.34, win, win);
      ctx.fillRect(base.x + w * 0.12, roof.y + h * 0.34, win, win);
      if (i % 3 === 0) ctx.fillRect(base.x - win / 2, roof.y + h * 0.62, win, win);
    }
  }
  SW.drawVillageLights = drawVillageLights;

  function drawLighthouse(ctx, cam, timeSec) {
    var lh = SW.LIGHTHOUSE;
    var ground = SW.terrainHeightAt(lh.x, lh.z);
    var base = projectPoint(cam, lh.x, lh.z, ground);
    var top = projectPoint(cam, lh.x, lh.z, ground + lh.heightFt);
    if (!base || !top) return;
    var w = Math.max(4, 120 * base.scale);
    /* Rotating beam first, so the tower stands in front of it. */
    var beamA = timeSec * 0.7;
    ctx.fillStyle = 'rgba(255,236,170,0.20)';
    [1, -1].forEach(function (dir) {
      ctx.beginPath();
      ctx.moveTo(top.x, top.y);
      ctx.lineTo(top.x + dir * Math.cos(beamA) * 620, top.y + dir * Math.sin(beamA) * 90 - 26);
      ctx.lineTo(top.x + dir * Math.cos(beamA) * 620, top.y + dir * Math.sin(beamA) * 90 + 26);
      ctx.closePath(); ctx.fill();
    });
    for (var i = 0; i < 4; i++) {
      var y0 = base.y + (top.y - base.y) * (i / 4);
      var y1 = base.y + (top.y - base.y) * ((i + 1) / 4);
      var ww = w * (1 - i * 0.13);
      ctx.fillStyle = i % 2 ? '#e8e2d4' : '#c73e2e';
      ctx.fillRect(base.x - ww / 2, y1, ww, y0 - y1);
    }
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath(); ctx.arc(top.x, top.y - 4, Math.max(3, w * 0.34), 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#26304a';
    ctx.beginPath();
    ctx.moveTo(top.x - w * 0.55, top.y - 6); ctx.lineTo(top.x, top.y - w * 0.85);
    ctx.lineTo(top.x + w * 0.55, top.y - 6); ctx.closePath(); ctx.fill();
  }
  SW.drawLighthouse = drawLighthouse;

  function drawRunwayStrip(ctx, cam, runway, timeSec) {
    var corners = [
      { x: runway.x - runway.halfWidth, z: runway.z0, alt: 4 },
      { x: runway.x + runway.halfWidth, z: runway.z0, alt: 4 },
      { x: runway.x + runway.halfWidth, z: runway.z1, alt: 4 },
      { x: runway.x - runway.halfWidth, z: runway.z1, alt: 4 }
    ];
    if (!projectPolygon(ctx, cam, corners)) return;
    ctx.fillStyle = '#2b3040'; ctx.fill();
    ctx.strokeStyle = 'rgba(240,240,230,0.85)'; ctx.lineWidth = 3; ctx.stroke();

    /* Threshold piano keys at the far end, centreline dashes receding. */
    for (var k = -2; k <= 2; k++) {
      var a = projectPoint(cam, runway.x + k * 42 - 13, runway.z1 - 330, 6);
      var b = projectPoint(cam, runway.x + k * 42 + 13, runway.z1 - 60, 6);
      if (a && b) {
        ctx.strokeStyle = '#f4f1e4'; ctx.lineWidth = Math.max(2, 26 * a.scale);
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
    }
    for (var z = runway.z0 + 240; z < runway.z1 - 420; z += 420) {
      var c1 = projectPoint(cam, runway.x, z, 6);
      var c2 = projectPoint(cam, runway.x, z + 210, 6);
      if (c1 && c2) {
        ctx.strokeStyle = 'rgba(244,241,228,0.9)';
        ctx.lineWidth = Math.max(1.5, 15 * c1.scale);
        ctx.beginPath(); ctx.moveTo(c1.x, c1.y); ctx.lineTo(c2.x, c2.y); ctx.stroke();
      }
    }
    /* Amber edge lights: the strip reads at dusk from a mile out. */
    for (var e = runway.z0 + 120; e < runway.z1; e += 480) {
      [-1, 1].forEach(function (side) {
        var p = projectPoint(cam, runway.x + side * (runway.halfWidth + 26), e, 14);
        if (!p) return;
        var r = Math.max(2, 17 * p.scale);
        var pulse = 0.75 + 0.25 * Math.sin(timeSec * 3 + e * 0.01);
        ctx.fillStyle = 'rgba(255,190,90,' + pulse + ')';
        ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
      });
    }
  }
  SW.drawRunwayStrip = drawRunwayStrip;

  function drawBoatFlare(ctx, cam, timeSec) {
    var b = projectPoint(cam, SW.BOAT.x, SW.BOAT.z, 30);
    if (!b) return;
    var w = Math.max(6, 340 * b.scale);
    ctx.fillStyle = '#3c2f3a';
    ctx.beginPath();
    ctx.moveTo(b.x - w, b.y); ctx.lineTo(b.x + w, b.y);
    ctx.lineTo(b.x + w * 0.7, b.y + w * 0.22); ctx.lineTo(b.x - w * 0.7, b.y + w * 0.22);
    ctx.closePath(); ctx.fill();
    var flare = 0.6 + 0.4 * Math.sin(timeSec * 6);
    ctx.fillStyle = 'rgba(255,90,70,' + flare + ')';
    ctx.beginPath(); ctx.arc(b.x, b.y - w * 0.4, Math.max(3, w * 0.14), 0, Math.PI * 2); ctx.fill();
  }
  SW.drawBoatFlare = drawBoatFlare;

  function drawBirdFlock(ctx, cam, timeSec) {
    ctx.strokeStyle = 'rgba(30,30,50,0.75)'; ctx.lineWidth = 2.4;
    for (var i = 0; i < 7; i++) {
      var bx = cam.x - 3200 + i * 420 + Math.sin(timeSec * 0.4 + i) * 160;
      var bz = cam.z + 6800 + (i % 3) * 500;
      var p = projectPoint(cam, bx, bz, cam.alt + 320 + (i % 2) * 90);
      if (!p) continue;
      var s = Math.max(5, 90 * p.scale);
      var flap = Math.sin(timeSec * 7 + i * 1.3) * s * 0.45;
      ctx.beginPath();
      ctx.moveTo(p.x - s, p.y - flap); ctx.quadraticCurveTo(p.x, p.y + s * 0.3, p.x + s, p.y - flap);
      ctx.stroke();
    }
  }
  SW.drawBirdFlock = drawBirdFlock;

  /* Whole world, far to near, inside the camera roll. */
  function drawPerspectiveWorld(ctx, cam, state, sortie, timeSec) {
    var storm = sortie.verb === 'storm' || sortie.n === 8;
    ctx.save();
    ctx.translate(cam.cx, cam.cy);
    ctx.rotate(cam.rollRad);
    ctx.translate(-cam.cx, -cam.cy);
    drawDuskSky(ctx, cam, storm);
    drawSea(ctx, cam, timeSec, storm);
    var islands = SW.ISLANDS.slice().sort(function (a, b) {
      return toCameraSpace(cam, b.x, b.z, 0).fwd - toCameraSpace(cam, a.x, a.z, 0).fwd;
    });
    islands.forEach(function (isl) { drawIsland(ctx, cam, isl, storm); });
    SW.RUNWAYS.forEach(function (rw) { drawRunwayStrip(ctx, cam, rw, timeSec); });
    drawVillageLights(ctx, cam);
    drawLighthouse(ctx, cam, timeSec);
    drawBoatFlare(ctx, cam, timeSec);
    drawBirdFlock(ctx, cam, timeSec);
    ctx.restore();
    return storm;
  }
  SW.drawPerspectiveWorld = drawPerspectiveWorld;

})(window.SW);
