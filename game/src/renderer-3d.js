// renderer-3d.js — true perspective software renderer on Canvas2D.
// Heightfield mesh with shaded facets, coastline, glittering water,
// snow peaks, pines, village lights, lighthouse, perspective runway.
(function () {
  'use strict';
  var KL = window.KL;
  var W = 1280, H = 720, F = 610; // focal length in px (~61 deg vertical fov)
  var SUN = norm([-0.55, 0.17, 0.62]); // low in the north-west, in frame on the coast run

  function norm(v) { var l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }

  // ---- colour helpers ---------------------------------------------------
  function hex(c) { return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]; }
  function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function css(c, a) {
    return 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + (a === undefined ? 1 : a) + ')';
  }
  var PAL = {
    sand: hex('#d9b07c'), grass: hex('#7d9a52'), meadow: hex('#a8a95c'),
    forest: hex('#3c5f42'), rock: hex('#84727a'), snow: hex('#f6e8e2'),
    shallow: hex('#3d8b96'), deep: hex('#1e4a63'), fogDay: hex('#e0a37e'),
    fogNight: hex('#2c3358'), runway: hex('#86809a'), apron: hex('#776f85')
  };
  KL.css = css; KL.mixCol = mix; KL.hexCol = hex;

  var R = KL.Renderer = {
    cam: [0, 200, -400], right: [1, 0, 0], up: [0, 1, 0], fwd: [0, 0, 1],
    night: 0, time: 0, queue: []
  };

  // yaw: heading rad (0 = north/+z). pitch: nose up rad. roll: bank rad.
  R.setCamera = function (pos, yaw, pitch, roll) {
    R.cam = pos;
    var cp = Math.cos(pitch), sp = Math.sin(pitch);
    R.fwd = norm([Math.sin(yaw) * cp, sp, Math.cos(yaw) * cp]);
    // world is x-east / y-up / z-north: right = up × fwd, up = fwd × right
    var r0 = norm(cross([0, 1, 0], R.fwd));
    var u0 = cross(R.fwd, r0);
    var cr = Math.cos(roll), sr = Math.sin(roll);
    R.right = [r0[0] * cr + u0[0] * sr, r0[1] * cr + u0[1] * sr, r0[2] * cr + u0[2] * sr];
    R.up = [u0[0] * cr - r0[0] * sr, u0[1] * cr - r0[1] * sr, u0[2] * cr - r0[2] * sr];
  };

  function toCam(x, y, z) {
    var dx = x - R.cam[0], dy = y - R.cam[1], dz = z - R.cam[2];
    return [dx * R.right[0] + dy * R.right[1] + dz * R.right[2],
            dx * R.up[0] + dy * R.up[1] + dz * R.up[2],
            dx * R.fwd[0] + dy * R.fwd[1] + dz * R.fwd[2]];
  }
  R.toCam = toCam;
  R.project = function (x, y, z) {
    var c = toCam(x, y, z);
    if (c[2] < 4) return null;
    return { x: W / 2 + c[0] / c[2] * F, y: H / 2 - c[1] / c[2] * F, depth: c[2], scale: F / c[2] };
  };

  function fogged(col, depth) {
    var fog = mix(PAL.fogDay, PAL.fogNight, R.night);
    var t = 1 - Math.exp(-depth / 5200);
    return mix(col, fog, KL.clamp(t, 0, 0.92));
  }
  R.fogged = fogged;

  // Queue a world-space polygon; clipped against the near plane at draw time.
  R.poly = function (pts, col, alpha, bias) {
    var cam = [], depth = 0, i, c;
    for (i = 0; i < pts.length; i++) {
      c = toCam(pts[i][0], pts[i][1], pts[i][2]);
      cam.push(c); depth += c[2];
    }
    depth /= pts.length;
    if (depth < -60) return;
    R.queue.push({ depth: depth + (bias || 0), cam: cam, col: col, alpha: alpha });
  };
  R.sprite = function (depth, fn) { R.queue.push({ depth: depth, fn: fn }); };

  function drawQueued(ctx) {
    R.queue.sort(function (a, b) { return b.depth - a.depth; });
    for (var i = 0; i < R.queue.length; i++) {
      var q = R.queue[i];
      if (q.fn) { q.fn(ctx); continue; }
      // Sutherland–Hodgman clip vs z >= 6
      var pts = q.cam, out = [], j, a, b;
      for (j = 0; j < pts.length; j++) {
        a = pts[j]; b = pts[(j + 1) % pts.length];
        if (a[2] >= 6) out.push(a);
        if ((a[2] >= 6) !== (b[2] >= 6)) {
          var t = (6 - a[2]) / (b[2] - a[2]);
          out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, 6]);
        }
      }
      if (out.length < 3) continue;
      ctx.beginPath();
      for (j = 0; j < out.length; j++) {
        var sx = W / 2 + out[j][0] / out[j][2] * F;
        var sy = H / 2 - out[j][1] / out[j][2] * F;
        if (j === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
      }
      ctx.closePath();
      ctx.fillStyle = css(fogged(q.col, Math.max(q.depth, 0)), q.alpha);
      ctx.fill();
    }
    R.queue.length = 0;
  }

  // ---- sky ---------------------------------------------------------------
  function drawSky(ctx) {
    var n = R.night;
    var g = ctx.createLinearGradient(0, 0, 0, H * 0.72);
    g.addColorStop(0, css(mix(hex('#2b2f5e'), hex('#070b26'), n)));
    g.addColorStop(0.42, css(mix(hex('#7a4f7e'), hex('#1c2347'), n)));
    g.addColorStop(0.72, css(mix(hex('#d97a5e'), hex('#3a3558'), n)));
    g.addColorStop(1, css(mix(hex('#f6b06a'), hex('#57466b'), n)));
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // stars fade in with night
    if (n > 0.15) {
      ctx.fillStyle = 'rgba(255,250,235,' + (0.75 * n) + ')';
      for (var i = 0; i < 130; i++) {
        var sx = KL.hash(i, 41) * W, sy = KL.hash(i, 42) * H * 0.45;
        ctx.fillRect(sx, sy, KL.hash(i, 43) > 0.85 ? 2 : 1, 1.4);
      }
    }
    // sun disc + glow, projected from its true direction
    var sp = R.project(R.cam[0] + SUN[0] * 9000, R.cam[1] + SUN[1] * 9000, R.cam[2] + SUN[2] * 9000);
    if (sp && n < 0.85) {
      var glow = ctx.createRadialGradient(sp.x, sp.y, 4, sp.x, sp.y, 340);
      glow.addColorStop(0, 'rgba(255,214,150,' + (0.85 * (1 - n)) + ')');
      glow.addColorStop(0.25, 'rgba(255,160,90,' + (0.38 * (1 - n)) + ')');
      glow.addColorStop(1, 'rgba(255,140,80,0)');
      ctx.fillStyle = glow; ctx.fillRect(sp.x - 340, sp.y - 340, 680, 680);
      ctx.beginPath(); ctx.arc(sp.x, sp.y, 26, 0, 6.283);
      ctx.fillStyle = 'rgba(255,232,190,' + (0.95 * (1 - n * 0.8)) + ')'; ctx.fill();
    }
  }

  // ---- terrain mesh --------------------------------------------------------
  function terrainColour(x, z, h, slope, normal) {
    var shore = KL.shoreX(z);
    var c;
    if (h < 3) c = mix(PAL.shallow, PAL.sand, KL.smooth(-14, 3, h));
    else if (h < 26) c = mix(PAL.sand, PAL.grass, KL.smooth(10, 30, h));
    else if (h < 235) {
      c = mix(PAL.grass, PAL.meadow, KL.hash(Math.floor(x / 240), Math.floor(z / 240)) * 0.7);
      // forest patches break up the meadow
      if (KL.hash(Math.floor(x / 380) + 9, Math.floor(z / 380)) < 0.42) c = mix(c, PAL.forest, 0.62);
    }
    else if (h < 430) c = mix(PAL.forest, PAL.rock, KL.smooth(350, 470, h));
    else c = mix(PAL.rock, PAL.snow, KL.smooth(450, 590, h));
    if (slope > 0.5 && h > 60) c = mix(c, PAL.rock, KL.smooth(0.5, 1.1, slope) * 0.8);
    if (x < shore + 40 && h >= 3) c = mix(c, PAL.sand, 0.55); // beach rim
    // per-facet variation + rock strata so no slope reads as one flat sheet
    var vary = 0.955 + KL.hash(Math.floor(x / 90), Math.floor(z / 90)) * 0.09
      + (h > 260 ? Math.sin(h * 0.075) * 0.05 : 0);
    c = [c[0] * vary, c[1] * vary, c[2] * vary];
    var lam = 0.52 + 0.62 * Math.max(0, dot(normal, SUN));
    var dim = 1 - R.night * 0.72;
    return [c[0] * lam * dim + 26 * (1 - dim) * 0.4, c[1] * lam * dim + 20 * (1 - dim) * 0.4, c[2] * lam * dim + 44 * (1 - dim) * 0.55];
  }

  function meshGrid(cx, cz, radius, step, bias) {
    var x0 = Math.floor((cx - radius) / step) * step;
    var z0 = Math.floor((cz - radius) / step) * step;
    var n = Math.ceil(radius * 2 / step);
    // height cache for this grid
    var hs = [], i, j;
    for (j = 0; j <= n; j++) {
      hs.push([]);
      for (i = 0; i <= n; i++) hs[j].push(KL.terrainHeight(x0 + i * step, z0 + j * step));
    }
    for (j = 0; j < n; j++) {
      for (i = 0; i < n; i++) {
        var x = x0 + i * step, z = z0 + j * step;
        var mx = x + step / 2, mz = z + step / 2;
        var dx = mx - R.cam[0], dz = mz - R.cam[2];
        var dist2 = dx * dx + dz * dz;
        if (dist2 > radius * radius * 1.35) continue;
        // skip quads well behind the camera
        var c = toCam(mx, hs[j][i], mz);
        if (c[2] < -step * 1.6) continue;
        var h00 = hs[j][i], h10 = hs[j][i + 1], h01 = hs[j + 1][i], h11 = hs[j + 1][i + 1];
        var hm = (h00 + h10 + h01 + h11) / 4;
        var slope = Math.hypot(h10 - h00, h01 - h00) / step;
        var normal = norm([-(h10 - h00) / step, 1, -(h01 - h00) / step]);
        // water surface where the seabed is below sea level
        if (hm < 1.5) {
          // colour by distance offshore so the sea has no tiled grid look
          var depthT = KL.clamp((KL.shoreX(mz) - mx) / 2400, 0, 1);
          var wc = mix(PAL.shallow, PAL.deep, depthT);
          var sunPath = Math.exp(-Math.pow((mz - (R.cam[2] + 500)) / 2600, 2));
          wc = mix(wc, hex('#c97e4e'), 0.20 * (1 - R.night));
          var wdim = 1 - R.night * 0.65;
          wc = [wc[0] * wdim, wc[1] * wdim, wc[2] * (0.7 + 0.3 * wdim)];
          R.poly([[x, 0, z], [x + step, 0, z], [x + step, 0, z + step], [x, 0, z + step]], wc, 1, bias);
          continue;
        }
        var col = terrainColour(mx, mz, hm, slope, normal);
        // two triangles with slightly different shade = faceted look
        var col2 = [col[0] * 0.93, col[1] * 0.93, col[2] * 0.96];
        R.poly([[x, h00, z], [x + step, h10, z], [x + step, h11, z + step]], col, 1, bias);
        R.poly([[x, h00, z], [x + step, h11, z + step], [x, h01, z + step]], col2, 1, bias);
      }
    }
  }

  // ---- features ------------------------------------------------------------
  function drawTrees() {
    var cam = R.cam;
    for (var i = 0; i < KL.trees.length; i++) {
      var t = KL.trees[i];
      var dx = t.x - cam[0], dz = t.z - cam[2];
      var d2 = dx * dx + dz * dz;
      if (d2 > 3400 * 3400) continue;
      var c = toCam(t.x, t.y, t.z);
      if (c[2] < 10) continue;
      (function (t, depth) {
        R.sprite(depth, function (ctx) {
          var base = R.project(t.x, t.y, t.z);
          if (!base) return;
          var hgt = 21 * t.s * base.scale;
          if (hgt < 2.2) return;
          var wid = hgt * 0.30;
          var dim = 1 - R.night * 0.7;
          var g1 = mix(hex('#2c4f36'), hex('#4a6b3a'), t.tone);
          ctx.fillStyle = css(fogged([g1[0] * dim, g1[1] * dim, g1[2] * dim], depth));
          // two stacked cones
          ctx.beginPath();
          ctx.moveTo(base.x, base.y - hgt);
          ctx.lineTo(base.x + wid, base.y - hgt * 0.34);
          ctx.lineTo(base.x - wid, base.y - hgt * 0.34);
          ctx.closePath(); ctx.fill();
          ctx.beginPath();
          ctx.moveTo(base.x, base.y - hgt * 0.78);
          ctx.lineTo(base.x + wid * 1.25, base.y);
          ctx.lineTo(base.x - wid * 1.25, base.y);
          ctx.closePath(); ctx.fill();
          // sunlit edge
          ctx.strokeStyle = 'rgba(255,190,120,' + (0.35 * (1 - R.night)) + ')';
          ctx.lineWidth = Math.max(1, wid * 0.12);
          ctx.beginPath();
          ctx.moveTo(base.x, base.y - hgt);
          ctx.lineTo(base.x - wid, base.y - hgt * 0.34);
          ctx.stroke();
        });
      })(t, c[2]);
    }
  }

  function drawHouses() {
    for (var i = 0; i < KL.houses.length; i++) {
      var hs = KL.houses[i];
      var c = toCam(hs.x, hs.y, hs.z);
      if (c[2] < 12 || c[2] > 5200) continue;
      (function (hs, depth) {
        R.sprite(depth, function (ctx) {
          var b = R.project(hs.x, hs.y, hs.z);
          if (!b) return;
          var w = hs.w * b.scale, h = hs.h * b.scale;
          if (w < 2) return;
          var dim = 1 - R.night * 0.55;
          ctx.fillStyle = css(fogged([226 * dim, 205 * dim, 178 * dim], depth));
          ctx.fillRect(b.x - w / 2, b.y - h, w, h);
          ctx.fillStyle = css(fogged([150 * dim, 74 * dim, 58 * dim], depth));
          ctx.beginPath();
          ctx.moveTo(b.x - w * 0.62, b.y - h);
          ctx.lineTo(b.x, b.y - h - w * 0.34);
          ctx.lineTo(b.x + w * 0.62, b.y - h);
          ctx.closePath(); ctx.fill();
          // lit windows — the village glows at dusk
          var glow = 0.35 + R.night * 0.65;
          ctx.fillStyle = 'rgba(255,196,96,' + (0.9 * glow * hs.lit) + ')';
          var ww = Math.max(1.4, w * 0.16), wh = Math.max(1.4, h * 0.24);
          ctx.fillRect(b.x - w * 0.32, b.y - h * 0.68, ww, wh);
          ctx.fillRect(b.x + w * 0.16, b.y - h * 0.68, ww, wh);
          if (R.night > 0.3) {
            var gr = ctx.createRadialGradient(b.x, b.y - h * 0.5, 1, b.x, b.y - h * 0.5, w * 1.1);
            gr.addColorStop(0, 'rgba(255,190,100,0.20)');
            gr.addColorStop(1, 'rgba(255,190,100,0)');
            ctx.fillStyle = gr;
            ctx.fillRect(b.x - w * 1.1, b.y - h * 1.6, w * 2.2, w * 2.2);
          }
        });
      })(hs, c[2]);
    }
  }

  function drawLighthouse(ctx) {
    var lh = KL.lighthouse;
    var c = toCam(lh.x, lh.y, lh.z);
    if (c[2] < 12) return;
    R.sprite(c[2], function (ctx2) {
      var base = R.project(lh.x, lh.y, lh.z);
      var top = R.project(lh.x, lh.y + lh.h, lh.z);
      if (!base || !top) return;
      var wB = 7.5 * base.scale, wT = 4.6 * top.scale;
      var bands = 5;
      for (var i = 0; i < bands; i++) {
        var t0 = i / bands, t1 = (i + 1) / bands;
        var y0 = KL.lerp(base.y, top.y, t0), y1 = KL.lerp(base.y, top.y, t1);
        var wa = KL.lerp(wB, wT, t0), wb = KL.lerp(wB, wT, t1);
        ctx2.fillStyle = i % 2 ? '#c8433c' : '#f3ead9';
        ctx2.beginPath();
        ctx2.moveTo(base.x - wa / 2, y0); ctx2.lineTo(base.x + wa / 2, y0);
        ctx2.lineTo(top.x + wb / 2, y1); ctx2.lineTo(top.x - wb / 2, y1);
        ctx2.closePath(); ctx2.fill();
      }
      // lamp room + rotating beam
      var lampY = top.y - 4 * top.scale;
      ctx2.fillStyle = '#2c2a33';
      ctx2.fillRect(top.x - wT * 0.42, lampY - 5 * top.scale, wT * 0.84, 6 * top.scale);
      var beamA = R.time * 0.55;
      var bx = Math.cos(beamA), bz = Math.sin(beamA);
      var end = R.project(lh.x + bx * 900, lh.y + lh.h - 26, lh.z + bz * 900);
      var lamp = { x: top.x, y: lampY - 2 * top.scale };
      if (end) {
        var bg = ctx2.createLinearGradient(lamp.x, lamp.y, end.x, end.y);
        bg.addColorStop(0, 'rgba(255,236,180,' + (0.34 + R.night * 0.3) + ')');
        bg.addColorStop(1, 'rgba(255,236,180,0)');
        ctx2.fillStyle = bg;
        ctx2.beginPath();
        ctx2.moveTo(lamp.x, lamp.y);
        ctx2.lineTo(end.x, end.y - 26 * end.scale * 4);
        ctx2.lineTo(end.x, end.y + 26 * end.scale * 4);
        ctx2.closePath(); ctx2.fill();
      }
      var lg = ctx2.createRadialGradient(lamp.x, lamp.y, 1, lamp.x, lamp.y, 30 * top.scale + 8);
      lg.addColorStop(0, 'rgba(255,244,200,0.95)');
      lg.addColorStop(1, 'rgba(255,244,200,0)');
      ctx2.fillStyle = lg;
      ctx2.beginPath(); ctx2.arc(lamp.x, lamp.y, 30 * top.scale + 8, 0, 6.283); ctx2.fill();
    });
  }

  function quad(x1, z1, x2, z2, y, col, bias) {
    R.poly([[x1, y, z1], [x2, y, z1], [x2, y, z2], [x1, y, z2]], col, 1, bias);
  }

  function drawRunway(state) {
    var rw = KL.RUNWAY, y = rw.y + 0.35;
    var dim = 1 - R.night * 0.45;
    function shade(c) { return [c[0] * dim, c[1] * dim, c[2] * dim]; }
    // apron + strip (biases keep decals above both terrain grids)
    quad(-120, -rw.halfL - 90, 120, rw.halfL + 90, y - 0.15, shade(PAL.apron), -14);
    quad(-rw.halfW, -rw.halfL, rw.halfW, rw.halfL, y, shade(PAL.runway), -16);
    // threshold piano keys (both ends)
    var white = shade(hex('#f2ede2'));
    [-1, 1].forEach(function (end) {
      var zc = end * (rw.halfL - 42);
      for (var i = 0; i < 6; i++) {
        var x = -rw.halfW + 4 + i * ((rw.halfW * 2 - 8) / 6);
        quad(x, zc - 26, x + 5.8, zc + 26, y + 0.12, white, -18);
      }
      // touchdown zone bars
      for (var k = 0; k < 3; k++) {
        var zz = end * (rw.halfL - 150 - k * 95);
        quad(-13, zz - 13, -6, zz + 13, y + 0.12, white, -18);
        quad(6, zz - 13, 13, zz + 13, y + 0.12, white, -18);
      }
    });
    // centreline dashes
    for (var z = -rw.halfL + 110; z < rw.halfL - 100; z += 92) {
      quad(-1.7, z, 1.7, z + 46, y + 0.12, white, -18);
    }
    // edge lines
    quad(-rw.halfW + 1, -rw.halfL, -rw.halfW + 2.6, rw.halfL, y + 0.1, white, -18);
    quad(rw.halfW - 2.6, -rw.halfL, rw.halfW - 1, rw.halfL, y + 0.1, white, -18);

    // lights: edge, threshold green, approach sequenced flashers, PAPI
    var plane = state.plane;
    var lights = [];
    for (var lz = -rw.halfL; lz <= rw.halfL; lz += 120) {
      lights.push([-rw.halfW - 4, lz, '255,214,140']);
      lights.push([rw.halfW + 4, lz, '255,214,140']);
    }
    for (var tx = -rw.halfW; tx <= rw.halfW; tx += 9.2) {
      lights.push([tx, -rw.halfL - 6, '90,255,150']);
      lights.push([tx, rw.halfL + 6, '255,90,80']);
    }
    for (var az = 1; az <= 9; az++) {
      var zz2 = -rw.halfL - az * 105;
      var flash = (Math.floor(R.time * 3.4) % 9) === (9 - az);
      lights.push([0, zz2, flash ? '255,255,240' : '255,200,120', flash ? 2.6 : 1.2]);
      if (az % 3 === 0) {
        lights.push([-13, zz2, '255,200,120']); lights.push([13, zz2, '255,200,120']);
      }
    }
    // PAPI: glidepath angle to the south threshold decides red/white split
    var distToThr = Math.max(60, (-rw.halfL) - plane.z);
    var glide = KL.deg(Math.atan2(plane.y - rw.y, distToThr));
    var whites = glide > 3.7 ? 4 : glide > 3.2 ? 3 : glide > 2.8 ? 2 : glide > 2.3 ? 1 : 0;
    state.papiWhites = whites;
    for (var pi = 0; pi < 4; pi++) {
      lights.push([-rw.halfW - 16 - pi * 7, -rw.halfL + 130, pi < whites ? '255,246,230' : '255,60,50', 2.1]);
    }
    lights.forEach(function (L) {
      var c = toCam(L[0], y + 1.2, L[1]);
      if (c[2] < 8 || c[2] > 6500) return;
      R.sprite(c[2] - 22, function (ctx) {
        var p = R.project(L[0], y + 1.2, L[1]);
        if (!p) return;
        var r = KL.clamp(3.4 * p.scale, 1.0, 6.2) * (L[3] || 1);
        var g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 3.2);
        g.addColorStop(0, 'rgba(' + L[2] + ',0.95)');
        g.addColorStop(0.35, 'rgba(' + L[2] + ',0.45)');
        g.addColorStop(1, 'rgba(' + L[2] + ',0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(p.x, p.y, r * 3.2, 0, 6.283); ctx.fill();
        ctx.fillStyle = 'rgba(' + L[2] + ',1)';
        ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1, r * 0.55), 0, 6.283); ctx.fill();
      });
    });
    // windsock near the apron
    var wc = toCam(86, y, -rw.halfL + 190);
    if (wc[2] > 10 && wc[2] < 4000) {
      R.sprite(wc[2], function (ctx) {
        var b = R.project(86, y, -rw.halfL + 190);
        var t = R.project(86, y + 13, -rw.halfL + 190);
        if (!b || !t) return;
        ctx.strokeStyle = 'rgba(240,235,225,0.9)'; ctx.lineWidth = Math.max(1, b.scale);
        ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(t.x, t.y); ctx.stroke();
        var wind = state.windKt || 0;
        var droop = KL.clamp(1 - wind / 22, 0.08, 0.9);
        var len = 11 * t.scale;
        ctx.fillStyle = '#e86a3a';
        ctx.beginPath();
        ctx.moveTo(t.x, t.y - 1.6 * t.scale);
        ctx.lineTo(t.x + len, t.y + len * droop * 0.55);
        ctx.lineTo(t.x, t.y + 1.6 * t.scale);
        ctx.closePath(); ctx.fill();
      });
    }
  }

  function drawGlitter() {
    for (var i = 0; i < KL.glitter.length; i++) {
      var g = KL.glitter[i];
      var c = toCam(g.x, 0.6, g.z);
      if (c[2] < 30 || c[2] > 6000) continue;
      (function (g, depth) {
        R.sprite(depth - 9, function (ctx) {
          var tw = 0.5 + 0.5 * Math.sin(R.time * 2.4 + g.ph);
          if (tw < 0.45) return;
          var p = R.project(g.x, 0.6, g.z);
          if (!p) return;
          var w = KL.clamp(7 * g.s * p.scale, 1, 9);
          ctx.fillStyle = 'rgba(255,' + (196 + (tw * 40 | 0)) + ',120,' + (0.10 + tw * 0.30) * (1 - R.night * 0.6) + ')';
          ctx.fillRect(p.x - w / 2, p.y - 0.8, w, 1.6);
        });
      })(g, c[2]);
    }
  }

  function drawClouds() {
    for (var i = 0; i < KL.clouds.length; i++) {
      var cl = KL.clouds[i];
      var drift = (R.time * 7) % 9000;
      var x = cl.x + drift * 0.35;
      var c = toCam(x, cl.y, cl.z);
      if (c[2] < 60 || c[2] > 9000) continue;
      (function (cl, x, depth) {
        R.sprite(depth, function (ctx) {
          var p = R.project(x, cl.y, cl.z);
          if (!p) return;
          var baseR = cl.r * p.scale;
          if (baseR < 6) return;
          var dim = 1 - R.night * 0.75;
          for (var k = 0; k < cl.puffs; k++) {
            var ox = (KL.hash(cl.seed, k) - 0.5) * baseR * 1.7;
            var oy = (KL.hash(k, cl.seed) - 0.5) * baseR * 0.34;
            var rr = baseR * (0.42 + KL.hash(k * 3, cl.seed) * 0.4);
            var g = ctx.createRadialGradient(p.x + ox, p.y + oy - rr * 0.25, rr * 0.1, p.x + ox, p.y + oy, rr);
            g.addColorStop(0, 'rgba(' + (255 * dim | 0) + ',' + (226 * dim | 0) + ',' + (205 * dim | 0) + ',0.34)');
            g.addColorStop(0.7, 'rgba(' + (232 * dim | 0) + ',' + (178 * dim | 0) + ',' + (178 * dim | 0) + ',0.16)');
            g.addColorStop(1, 'rgba(220,170,180,0)');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.ellipse(p.x + ox, p.y + oy, rr, rr * 0.42, 0, 0, 6.283);
            ctx.fill();
          }
        });
      })(cl, x, c[2]);
    }
  }

  // Glowing mail rings. Next ring pulses gold with a beacon; done rings fade.
  function drawRings(state) {
    (state.rings || []).forEach(function (ring, idx) {
      var c = toCam(ring.x, ring.y, ring.z);
      if (c[2] < 8 || c[2] > 7000) return;
      R.sprite(c[2], function (ctx) {
        var isNext = idx === state.nextRing;
        var pulse = isNext ? 1 + Math.sin(R.time * 4.2) * 0.045 : 1;
        var rad = ring.r * pulse;
        // ring plane faces its route direction
        var fx = Math.sin(ring.heading), fz = Math.cos(ring.heading);
        var rx = fz, rz = -fx; // right vector in xz
        var pts = [];
        for (var i = 0; i <= 36; i++) {
          var a = i / 36 * Math.PI * 2;
          var px = ring.x + rx * Math.cos(a) * rad;
          var py = ring.y + Math.sin(a) * rad;
          var pz = ring.z + rz * Math.cos(a) * rad;
          pts.push(R.project(px, py, pz));
        }
        if (pts.some(function (p) { return !p; })) return;
        var centre = R.project(ring.x, ring.y, ring.z);
        var tube = KL.clamp(2.1 * centre.scale, 1.4, 13);
        function stroke(width, style) {
          ctx.beginPath();
          pts.forEach(function (p, i) { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
          ctx.closePath();
          ctx.lineWidth = width; ctx.strokeStyle = style; ctx.stroke();
        }
        if (ring.done) {
          stroke(tube * 0.8, 'rgba(150,220,170,0.35)');
          return;
        }
        if (isNext) {
          // beacon column so the goal reads from far away
          var groundY = Math.max(KL.terrainHeight(ring.x, ring.z), 0);
          var gb = R.project(ring.x, groundY, ring.z);
          if (gb) {
            var bg = ctx.createLinearGradient(0, centre.y, 0, gb.y);
            bg.addColorStop(0, 'rgba(255,205,90,0.30)');
            bg.addColorStop(1, 'rgba(255,205,90,0)');
            ctx.fillStyle = bg;
            var bw = Math.max(3, tube * 1.6);
            ctx.fillRect(centre.x - bw / 2, centre.y, bw, gb.y - centre.y);
          }
          stroke(tube * 3.4, 'rgba(255,180,60,0.20)');
          stroke(tube * 1.9, 'rgba(255,205,90,0.55)');
          stroke(tube, 'rgba(255,236,170,0.98)');
          // chevrons pointing through the hoop
          ctx.fillStyle = 'rgba(255,240,190,0.95)';
          var ch = tube * 2.6;
          ctx.beginPath();
          ctx.moveTo(centre.x - ch, centre.y - ch * 0.7);
          ctx.lineTo(centre.x + ch * 0.4, centre.y);
          ctx.lineTo(centre.x - ch, centre.y + ch * 0.7);
          ctx.lineTo(centre.x - ch * 0.45, centre.y);
          ctx.closePath(); ctx.fill();
        } else {
          stroke(tube * 1.7, 'rgba(255,190,90,0.28)');
          stroke(tube * 0.85, 'rgba(255,222,150,0.85)');
        }
      });
    });
  }

  // Ground target: smoke flare + painted circle for drops / rescue passes.
  function drawTarget(state) {
    var t = state.target;
    if (!t) return;
    var gy = Math.max(KL.terrainHeight(t.x, t.z), 1);
    var c = toCam(t.x, gy, t.z);
    if (c[2] < 8 || c[2] > 7000) return;
    R.sprite(c[2] - 4, function (ctx) {
      var centre = R.project(t.x, gy + 0.6, t.z);
      if (!centre) return;
      ctx.beginPath();
      for (var i = 0; i <= 30; i++) {
        var a = i / 30 * Math.PI * 2;
        var p = R.project(t.x + Math.cos(a) * t.r, gy + 0.6, t.z + Math.sin(a) * t.r);
        if (!p) return;
        if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
      }
      ctx.closePath();
      ctx.fillStyle = 'rgba(255,120,70,0.16)'; ctx.fill();
      ctx.lineWidth = KL.clamp(1.6 * centre.scale, 1.2, 6);
      ctx.strokeStyle = 'rgba(255,170,90,0.95)'; ctx.stroke();
      // rising orange smoke
      for (var k = 0; k < 9; k++) {
        var ph = (R.time * 0.16 + k / 9) % 1;
        var sp = R.project(t.x + ph * 26 + Math.sin(ph * 9 + k) * 4, gy + 4 + ph * 85, t.z + ph * 8);
        if (!sp) continue;
        var rr = (5 + ph * 17) * sp.scale;
        ctx.fillStyle = 'rgba(255,' + (130 + ph * 60 | 0) + ',70,' + (0.5 * (1 - ph)) + ')';
        ctx.beginPath(); ctx.arc(sp.x, sp.y, Math.max(1.5, rr), 0, 6.283); ctx.fill();
      }
    });
  }

  // Parachute cargo crate falling toward the target.
  function drawCrate(state) {
    var crate = state.crate;
    if (!crate || !crate.active) return;
    var c = toCam(crate.x, crate.y, crate.z);
    if (c[2] < 6) return;
    R.sprite(c[2], function (ctx) {
      var p = R.project(crate.x, crate.y, crate.z);
      if (!p) return;
      var s = p.scale;
      var sway = Math.sin(R.time * 1.7) * 3 * s;
      // canopy
      ctx.fillStyle = '#e8553e';
      ctx.beginPath();
      ctx.ellipse(p.x + sway, p.y - 9 * s, 11 * s, 5.2 * s, 0, Math.PI, 0);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#f6e3c8';
      ctx.beginPath();
      ctx.ellipse(p.x + sway, p.y - 9 * s, 5.5 * s, 5.2 * s, 0, Math.PI, 0);
      ctx.closePath(); ctx.fill();
      // shroud lines
      ctx.strokeStyle = 'rgba(250,240,220,0.9)';
      ctx.lineWidth = Math.max(1, 0.35 * s);
      [-10, -4, 4, 10].forEach(function (off) {
        ctx.beginPath();
        ctx.moveTo(p.x + sway + off * s, p.y - 8.4 * s);
        ctx.lineTo(p.x, p.y - 1.5 * s);
        ctx.stroke();
      });
      // crate
      ctx.fillStyle = '#9a6b3f';
      ctx.fillRect(p.x - 3.4 * s, p.y - 1.5 * s, 6.8 * s, 6 * s);
      ctx.strokeStyle = '#6e4a28'; ctx.lineWidth = Math.max(1, 0.5 * s);
      ctx.strokeRect(p.x - 3.4 * s, p.y - 1.5 * s, 6.8 * s, 6 * s);
      ctx.beginPath();
      ctx.moveTo(p.x - 3.4 * s, p.y - 1.5 * s); ctx.lineTo(p.x + 3.4 * s, p.y + 4.5 * s);
      ctx.moveTo(p.x + 3.4 * s, p.y - 1.5 * s); ctx.lineTo(p.x - 3.4 * s, p.y + 4.5 * s);
      ctx.stroke();
    });
  }

  R.drawWorld = function (ctx, state) {
    R.night = state.night || 0;
    R.time = state.time || 0;
    drawSky(ctx);
    var cx = R.cam[0], cz = R.cam[2];
    meshGrid(cx, cz, 5600, 240, 0);        // far field: peaks, coast, sea
    meshGrid(cx, cz, 1400, 90, -6);       // near field detail
    drawGlitter();
    drawRunway(state);
    drawTarget(state);
    drawTrees();
    drawHouses();
    drawLighthouse(ctx);
    drawRings(state);
    drawCrate(state);
    drawClouds();
    drawQueued(ctx);
  };
})();
