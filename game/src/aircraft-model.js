// aircraft-model.js — shaded 3D mail plane for chase view, and the lit
// cockpit (gauges, moving yoke, throttle quadrant) for cockpit view.
(function () {
  'use strict';
  var KL = window.KL;
  var SUN = [-0.55, 0.35, 0.62];

  function shade(col, normal, night) {
    var lam = 0.58 + 0.62 * Math.max(0, normal[0] * SUN[0] + normal[1] * SUN[1] + normal[2] * SUN[2]);
    var dim = 1 - (night || 0) * 0.55;
    return [col[0] * lam * dim, col[1] * lam * dim, col[2] * lam * dim];
  }

  // plane: {x,y,z,heading,pitch,roll,propAngle,flaps,smoke}
  KL.Aircraft = {
    drawChase: function (ctx, plane, time, night) {
      var R = KL.Renderer;
      var cy = Math.cos(plane.heading), sy = Math.sin(plane.heading);
      var cp = Math.cos(plane.pitch), sp = Math.sin(plane.pitch);
      var cr = Math.cos(plane.roll), sr = Math.sin(plane.roll);
      function xf(lx, ly, lz) {
        // roll about z, pitch about x, yaw about y
        var x1 = lx * cr + ly * sr, y1 = -lx * sr + ly * cr, z1 = lz;
        var y2 = y1 * cp + z1 * sp, z2 = -y1 * sp + z1 * cp;
        return [plane.x + x1 * cy + z2 * sy, plane.y + y2, plane.z - x1 * sy + z2 * cy];
      }
      var faces = [];
      function face(pts, col, alpha) {
        var w = pts.map(function (p) { return xf(p[0], p[1], p[2]); });
        var a = w[0], b = w[1], c = w[2];
        var ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
        var vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
        var n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
        var l = Math.hypot(n[0], n[1], n[2]) || 1;
        n = [n[0] / l, n[1] / l, n[2] / l];
        // shade with the camera-facing normal, whatever the winding order
        var view = [R.cam[0] - a[0], R.cam[1] - a[1], R.cam[2] - a[2]];
        if (n[0] * view[0] + n[1] * view[1] + n[2] * view[2] < 0) n = [-n[0], -n[1], -n[2]];
        var depth = 0;
        var screen = w.map(function (p) {
          var pr = R.project(p[0], p[1], p[2]);
          if (pr) depth += pr.depth;
          return pr;
        });
        if (screen.some(function (p) { return !p; })) return;
        faces.push({ screen: screen, depth: depth / w.length, col: shade(col, n, night), alpha: alpha });
      }
      function box(cx, cy2, cz, sx, sy2, sz, colTop, colSide) {
        var x0 = cx - sx / 2, x1 = cx + sx / 2, y0 = cy2 - sy2 / 2, y1 = cy2 + sy2 / 2, z0 = cz - sz / 2, z1 = cz + sz / 2;
        face([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], colTop);
        face([[x0, y0, z1], [x1, y0, z1], [x1, y0, z0], [x0, y0, z0]], colSide);
        face([[x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [x0, y0, z1]], colSide);
        face([[x1, y0, z1], [x1, y1, z1], [x1, y1, z0], [x1, y0, z0]], colSide);
        face([[x0, y0, z1], [x0, y1, z1], [x1, y1, z1], [x1, y0, z1]], colSide);
        face([[x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z0]], colSide);
      }

      var CREAM = KL.hexCol('#f2e4c4'), RED = KL.hexCol('#c23b31'),
          REDD = KL.hexCol('#93291f'), DARK = KL.hexCol('#3a3f4a'),
          GLASS = KL.hexCol('#7fc4d8'), TYRE = KL.hexCol('#26262c');

      // fuselage: tapered octagonal sections, tail -> nose
      var sections = [
        [-4.7, 0.16, 0.28], [-3.6, 0.42, 0.30], [-2.0, 0.66, 0.22],
        [-0.4, 0.82, 0.12], [1.1, 0.86, 0.05], [2.4, 0.80, 0.02],
        [3.4, 0.66, 0.0], [4.15, 0.42, 0.0]
      ];
      var SIDES = 8;
      function ringPt(sec, k) {
        var a = k / SIDES * Math.PI * 2 + Math.PI / SIDES;
        return [Math.cos(a) * sec[1], sec[2] + Math.sin(a) * sec[1] * 0.94, sec[0]];
      }
      for (var s = 0; s < sections.length - 1; s++) {
        for (var k = 0; k < SIDES; k++) {
          var a0 = ringPt(sections[s], k), a1 = ringPt(sections[s], k + 1);
          var b0 = ringPt(sections[s + 1], k), b1 = ringPt(sections[s + 1], k + 1);
          var midY = (a0[1] + b0[1]) / 2;
          var col = CREAM;
          if (s === 2 || s === 5) col = RED;                       // mail bands
          if (midY < -0.18 && Math.abs(a0[0]) > 0.3) col = REDD;   // cheatline
          if (s === sections.length - 2) col = RED;                // cowling
          face([a0, b0, b1, a1], col);
        }
      }
      // canopy glasshouse
      box(0, 0.86, 0.55, 0.92, 0.62, 1.9, GLASS, GLASS);
      box(0, 0.72, 1.62, 0.8, 0.4, 0.5, GLASS, GLASS);
      // main wing with dihedral, red tips, flap deflection hint
      var flapDroop = (plane.flaps || 0) * 0.16;
      [-1, 1].forEach(function (side) {
        var rootX = side * 0.55, tipX = side * 6.2;
        var rootY = 0.78, tipY = 1.22;
        var zLead = 1.55, zTrail = -0.35 - flapDroop;
        face([[rootX, rootY, zLead], [tipX, tipY, zLead - 0.35], [tipX, tipY, zTrail + 0.3], [rootX, rootY, zTrail]], CREAM);
        face([[rootX, rootY - 0.13, zTrail], [tipX, tipY - 0.11, zTrail + 0.3], [tipX, tipY - 0.11, zLead - 0.35], [rootX, rootY - 0.13, zLead]], REDD);
        // red tip cap
        var tx0 = side * 5.35;
        face([[tx0, rootY + (tipY - rootY) * 0.85 + 0.02, zLead - 0.29], [tipX, tipY + 0.02, zLead - 0.35],
              [tipX, tipY + 0.02, zTrail + 0.3], [tx0, rootY + (tipY - rootY) * 0.85 + 0.02, zTrail + 0.26]], RED);
        // strut
        face([[side * 0.6, -0.55, 1.15], [side * 0.72, -0.55, 0.95], [side * 3.1, 0.92, 0.75], [side * 3.1, 0.92, 0.95]], DARK);
      });
      // tailplane + fin + rudder stripe
      box(0, 0.42, -4.35, 4.3, 0.12, 1.15, CREAM, REDD);
      face([[-0.07, 0.45, -4.95], [-0.07, 1.95, -4.55], [-0.07, 1.95, -3.75], [-0.07, 0.45, -3.6]], RED);
      face([[0.07, 0.45, -3.6], [0.07, 1.95, -3.75], [0.07, 1.95, -4.55], [0.07, 0.45, -4.95]], RED);
      face([[-0.08, 1.5, -4.72], [-0.08, 1.95, -4.55], [-0.08, 1.95, -3.75], [-0.08, 1.5, -3.78]], CREAM);
      face([[0.08, 1.5, -3.78], [0.08, 1.95, -3.75], [0.08, 1.95, -4.55], [0.08, 1.5, -4.72]], CREAM);
      // landing gear: legs, spats, wheels, tailwheel
      [-1, 1].forEach(function (side) {
        face([[side * 0.45, -0.6, 1.5], [side * 0.62, -0.6, 1.3], [side * 1.35, -1.75, 1.35], [side * 1.2, -1.75, 1.55]], DARK);
        box(side * 1.32, -1.92, 1.42, 0.34, 0.78, 0.95, RED, REDD);
        box(side * 1.32, -2.18, 1.42, 0.4, 0.42, 0.62, TYRE, TYRE);
      });
      box(0, -0.28, -4.45, 0.2, 0.5, 0.34, TYRE, TYRE);

      faces.sort(function (a, b) { return b.depth - a.depth; });
      faces.forEach(function (f) {
        ctx.beginPath();
        f.screen.forEach(function (p, i) { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
        ctx.closePath();
        ctx.fillStyle = KL.css(f.col, f.alpha);
        ctx.fill();
        ctx.strokeStyle = 'rgba(40,26,30,0.18)';
        ctx.lineWidth = 1;
        ctx.stroke();
      });

      // spinning prop: translucent blur disc + blades + spinner
      var hub = xf(0, 0, 4.3);
      var hubP = R.project(hub[0], hub[1], hub[2]);
      if (hubP) {
        var discR = 1.62 * hubP.scale;
        var dg = ctx.createRadialGradient(hubP.x, hubP.y, discR * 0.12, hubP.x, hubP.y, discR);
        dg.addColorStop(0, 'rgba(60,50,55,0.05)');
        dg.addColorStop(0.75, 'rgba(60,50,55,0.16)');
        dg.addColorStop(0.96, 'rgba(90,70,70,0.34)');
        dg.addColorStop(1, 'rgba(90,70,70,0)');
        ctx.fillStyle = dg;
        ctx.beginPath(); ctx.arc(hubP.x, hubP.y, discR, 0, 6.283); ctx.fill();
        ctx.strokeStyle = 'rgba(50,40,45,0.55)';
        ctx.lineWidth = Math.max(2, discR * 0.09);
        for (var bl = 0; bl < 2; bl++) {
          var ang = (plane.propAngle || 0) + bl * Math.PI;
          var tip = xf(Math.cos(ang) * 1.55, Math.sin(ang) * 1.55, 4.32);
          var tipP = R.project(tip[0], tip[1], tip[2]);
          if (tipP) {
            ctx.beginPath(); ctx.moveTo(hubP.x, hubP.y); ctx.lineTo(tipP.x, tipP.y); ctx.stroke();
          }
        }
        ctx.fillStyle = '#c23b31';
        ctx.beginPath(); ctx.arc(hubP.x, hubP.y, Math.max(2.5, discR * 0.16), 0, 6.283); ctx.fill();
        ctx.fillStyle = 'rgba(255,240,220,0.85)';
        ctx.beginPath(); ctx.arc(hubP.x - discR * 0.05, hubP.y - discR * 0.05, Math.max(1, discR * 0.05), 0, 6.283); ctx.fill();
      }

      // nav lights: red left, green right, white tail strobe
      function light(lx, ly, lz, rgb, r) {
        var w = xf(lx, ly, lz);
        var p = R.project(w[0], w[1], w[2]);
        if (!p) return;
        var g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 4);
        g.addColorStop(0, 'rgba(' + rgb + ',0.95)');
        g.addColorStop(1, 'rgba(' + rgb + ',0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(p.x, p.y, r * 4, 0, 6.283); ctx.fill();
        ctx.fillStyle = 'rgba(' + rgb + ',1)';
        ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 6.283); ctx.fill();
      }
      light(-6.2, 1.22, 0.6, '255,70,60', 3.2);
      light(6.2, 1.22, 0.6, '80,255,140', 3.2);
      if ((time % 1.1) < 0.09) light(0, 0.5, -4.8, '255,255,245', 3.6);

      // damage smoke trail
      if (plane.smoke > 0.05) {
        for (var i = 0; i < 14; i++) {
          var ph = ((time * 0.9 + i / 14) % 1);
          var back = xf((KL.hash(i, 3) - 0.5) * 1.4 * ph, 0.3 + ph * 2.2, 3.4 - ph * 16);
          var pp = R.project(back[0], back[1], back[2]);
          if (!pp) continue;
          var rr = (0.5 + ph * 2.6) * pp.scale;
          ctx.fillStyle = 'rgba(52,48,54,' + (0.42 * plane.smoke * (1 - ph)) + ')';
          ctx.beginPath(); ctx.arc(pp.x, pp.y, Math.max(1.5, rr), 0, 6.283); ctx.fill();
        }
      }
    },

    // ---- cockpit ---------------------------------------------------------
    drawCockpit: function (ctx, state) {
      var p = state.plane;
      var W = 1280, H = 720;
      // windshield pillars + glareshield
      ctx.fillStyle = '#241f2b';
      ctx.beginPath();
      ctx.moveTo(0, 0); ctx.lineTo(104, 0); ctx.lineTo(168, 470); ctx.lineTo(0, 560);
      ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(W, 0); ctx.lineTo(W - 104, 0); ctx.lineTo(W - 168, 470); ctx.lineTo(W, 560);
      ctx.closePath(); ctx.fill();
      ctx.fillRect(0, 0, W, 34);
      // panel
      var panelY = 468;
      var pg = ctx.createLinearGradient(0, panelY, 0, H);
      pg.addColorStop(0, '#3d3648'); pg.addColorStop(0.12, '#2e2938'); pg.addColorStop(1, '#1d1a26');
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.moveTo(120, H); ctx.lineTo(185, panelY + 26);
      ctx.quadraticCurveTo(W / 2, panelY - 34, W - 185, panelY + 26);
      ctx.lineTo(W - 120, H); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(255,205,150,0.35)'; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(185, panelY + 26);
      ctx.quadraticCurveTo(W / 2, panelY - 34, W - 185, panelY + 26);
      ctx.stroke();
      // rivets
      ctx.fillStyle = 'rgba(230,220,200,0.5)';
      for (var i = 0; i < 16; i++) {
        var rx = 250 + i * 52;
        ctx.beginPath(); ctx.arc(rx, panelY + 30 + Math.sin(i / 15 * Math.PI) * -12, 2.2, 0, 6.283); ctx.fill();
      }

      function gauge(cx, cy, r, label) {
        var g = ctx.createRadialGradient(cx, cy, r * 0.2, cx, cy, r);
        g.addColorStop(0, '#2a2733'); g.addColorStop(1, '#14121c');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.283); ctx.fill();
        ctx.strokeStyle = 'rgba(255,214,160,0.75)'; ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.283); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,190,120,0.16)'; ctx.lineWidth = 7;
        ctx.beginPath(); ctx.arc(cx, cy, r - 6, 0, 6.283); ctx.stroke();
        ctx.fillStyle = 'rgba(255,232,200,0.92)';
        ctx.font = '600 10px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(label, cx, cy + r * 0.52);
      }
      function needle(cx, cy, r, frac, colour) {
        var a = Math.PI * 0.75 + KL.clamp(frac, 0, 1) * Math.PI * 1.5;
        ctx.strokeStyle = colour || '#ffd98a';
        ctx.lineWidth = 3.4; ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx - Math.cos(a) * r * 0.18, cy - Math.sin(a) * r * 0.18);
        ctx.lineTo(cx + Math.cos(a) * r * 0.78, cy + Math.sin(a) * r * 0.78);
        ctx.stroke();
        ctx.fillStyle = '#e8ddc8';
        ctx.beginPath(); ctx.arc(cx, cy, 4.4, 0, 6.283); ctx.fill();
      }
      function ticks(cx, cy, r, count, every, labels) {
        ctx.fillStyle = 'rgba(255,240,215,0.95)';
        ctx.font = '600 12px system-ui, sans-serif'; ctx.textAlign = 'center';
        for (var i = 0; i <= count; i++) {
          var a = Math.PI * 0.75 + i / count * Math.PI * 1.5;
          var big = i % every === 0;
          ctx.strokeStyle = 'rgba(255,240,215,0.9)';
          ctx.lineWidth = big ? 2.4 : 1.2;
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(a) * r * (big ? 0.8 : 0.86), cy + Math.sin(a) * r * (big ? 0.8 : 0.86));
          ctx.lineTo(cx + Math.cos(a) * r * 0.94, cy + Math.sin(a) * r * 0.94);
          ctx.stroke();
          if (labels && labels[i] !== undefined) {
            ctx.fillText(labels[i], cx + Math.cos(a) * r * 0.64, cy + Math.sin(a) * r * 0.64 + 4);
          }
        }
      }

      var gy = 590, gr = 62;
      // airspeed with green arc 60-140 kt, redline 175
      gauge(370, gy, gr, 'KT');
      ctx.strokeStyle = 'rgba(110,230,140,0.95)'; ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(370, gy, gr * 0.88, Math.PI * 0.75 + 60 / 200 * Math.PI * 1.5, Math.PI * 0.75 + 140 / 200 * Math.PI * 1.5);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,90,80,0.95)';
      ctx.beginPath();
      ctx.arc(370, gy, gr * 0.88, Math.PI * 0.75 + 175 / 200 * Math.PI * 1.5, Math.PI * 0.75 + Math.PI * 1.5);
      ctx.stroke();
      ticks(370, gy, gr, 10, 1, { 0: '0', 2: '40', 4: '80', 6: '120', 8: '160', 10: '200' });
      needle(370, gy, gr, p.speedKt / 200);

      // attitude indicator
      gauge(510, gy, gr, 'ATTITUDE');
      ctx.save();
      ctx.beginPath(); ctx.arc(510, gy, gr - 5, 0, 6.283); ctx.clip();
      ctx.translate(510, gy);
      ctx.rotate(-p.roll);
      var pitchPx = KL.deg(p.pitch) * 2.1;
      ctx.fillStyle = '#5d8fc4'; ctx.fillRect(-gr, -gr + pitchPx, gr * 2, gr);
      ctx.fillStyle = '#8a5f3d'; ctx.fillRect(-gr, pitchPx, gr * 2, gr);
      ctx.fillStyle = '#f6ead2'; ctx.fillRect(-gr, pitchPx - 1.4, gr * 2, 2.8);
      ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1.6;
      [-20, -10, 10, 20].forEach(function (d) {
        var yy = pitchPx - d * 2.1;
        ctx.beginPath(); ctx.moveTo(-16, yy); ctx.lineTo(16, yy); ctx.stroke();
      });
      ctx.restore();
      ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 3.6; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(510 - 34, gy); ctx.lineTo(510 - 12, gy); ctx.lineTo(510, gy + 7);
      ctx.lineTo(510 + 12, gy); ctx.lineTo(510 + 34, gy);
      ctx.stroke();
      ctx.fillStyle = '#ffd98a';
      ctx.beginPath(); ctx.arc(510, gy, 3.6, 0, 6.283); ctx.fill();

      // altimeter
      gauge(650, gy, gr, 'ALT FT');
      ticks(650, gy, gr, 10, 1, { 0: '0', 1: '1', 2: '2', 3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8', 9: '9', 10: '' });
      needle(650, gy, gr, (p.altFt % 1000) / 1000);
      ctx.fillStyle = '#0f0e16';
      ctx.fillRect(650 - 30, gy + 18, 60, 20);
      ctx.strokeStyle = 'rgba(255,214,160,0.6)'; ctx.lineWidth = 1;
      ctx.strokeRect(650 - 30, gy + 18, 60, 20);
      ctx.fillStyle = '#ffe9bd'; ctx.font = '700 15px ui-monospace, monospace'; ctx.textAlign = 'center';
      ctx.fillText(String(Math.round(p.altFt)), 650, gy + 33);

      // heading card
      gauge(790, gy, gr, 'HDG');
      ctx.save();
      ctx.beginPath(); ctx.arc(790, gy, gr - 5, 0, 6.283); ctx.clip();
      ctx.translate(790, gy);
      ctx.rotate(-KL.rad(p.headingDeg));
      ctx.fillStyle = '#ffe9bd'; ctx.font = '700 15px system-ui, sans-serif'; ctx.textAlign = 'center';
      var cards = ['N', '3', '6', 'E', '12', '15', 'S', '21', '24', 'W', '30', '33'];
      cards.forEach(function (label, i) {
        var a = i / 12 * Math.PI * 2 - Math.PI / 2;
        ctx.fillText(label, Math.cos(a) * (gr - 20), Math.sin(a) * (gr - 20) + 5);
        ctx.strokeStyle = 'rgba(255,240,215,0.85)'; ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * (gr - 8), Math.sin(a) * (gr - 8));
        ctx.lineTo(Math.cos(a) * (gr - 14), Math.sin(a) * (gr - 14));
        ctx.stroke();
      });
      ctx.restore();
      ctx.fillStyle = '#ffd98a';
      ctx.beginPath();
      ctx.moveTo(790, gy - gr + 4); ctx.lineTo(790 - 7, gy - gr + 18); ctx.lineTo(790 + 7, gy - gr + 18);
      ctx.closePath(); ctx.fill();

      // fuel + vertical speed, smaller pair
      gauge(905, gy - 6, 46, 'FUEL');
      ticks(905, gy - 6, 46, 4, 1, { 0: 'E', 2: '½', 4: 'F' });
      needle(905, gy - 6, 46, p.fuel / p.fuelCap, p.fuel < 12 ? '#ff7a6a' : '#ffd98a');
      gauge(905, gy + 72, 34, 'FPM');
      needle(905, gy + 72, 34, 0.5 + KL.clamp(p.vspeedFpm, -1500, 1500) / 3000);

      // warning lamps
      function lamp(x, y, text, on, colour) {
        ctx.fillStyle = on ? colour : 'rgba(70,64,80,0.9)';
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(x - 38, y - 13, 76, 26, 6); else ctx.rect(x - 38, y - 13, 76, 26);
        ctx.fill();
        ctx.fillStyle = on ? '#241a12' : 'rgba(220,210,195,0.55)';
        ctx.font = '800 13px system-ui, sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(text, x, y + 5);
      }
      lamp(370, 492, 'STALL', p.stalled && (state.time % 0.7) < 0.45, '#ff5a4a');
      lamp(470, 492, 'LOW FUEL', p.fuel < 14, '#ffb84d');
      lamp(810, 492, 'FLAPS ' + Math.round((p.flaps || 0) * 30) + '°', p.flaps > 0.05, '#8fe3a8');

      // placard
      ctx.fillStyle = 'rgba(255,233,189,0.85)';
      ctx.font = '800 15px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('KESTREL LINE · MAIL', 640, 500);

      // throttle quadrant (right) + flap lever
      ctx.fillStyle = '#211d2b';
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(1006, 540, 104, 150, 12); else ctx.rect(1006, 540, 104, 150);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,214,160,0.4)'; ctx.stroke();
      ctx.fillStyle = 'rgba(255,233,189,0.9)';
      ctx.font = '700 10px system-ui, sans-serif';
      ctx.fillText('THR', 1032, 562);
      ctx.strokeStyle = 'rgba(255,240,215,0.5)'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(1032, 660); ctx.lineTo(1032, 578); ctx.stroke();
      var leverY = 660 - p.throttle * 82;
      ctx.strokeStyle = '#c9c2b4'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(1032, 668); ctx.lineTo(1032, leverY); ctx.stroke();
      ctx.fillStyle = '#c23b31';
      ctx.beginPath(); ctx.arc(1032, leverY, 11, 0, 6.283); ctx.fill();
      ctx.fillStyle = 'rgba(255,240,220,0.9)';
      ctx.font = '700 10px system-ui, sans-serif';
      ctx.fillText('FLAP', 1082, 562);
      ctx.strokeStyle = 'rgba(255,240,215,0.5)'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(1082, 660); ctx.lineTo(1082, 578); ctx.stroke();
      var flapY = 578 + (p.flaps || 0) * 82;
      ctx.fillStyle = '#e8ddc8';
      ctx.beginPath(); ctx.arc(1082, flapY, 9, 0, 6.283); ctx.fill();

      // yoke: rotates with roll input, pushes/pulls with pitch input
      var yokeX = 640, yokeY = 666 + (state.input ? state.input.pitch * 14 : 0);
      ctx.save();
      ctx.translate(yokeX, yokeY);
      ctx.rotate(-p.roll * 0.85);
      ctx.strokeStyle = '#17141f'; ctx.lineWidth = 15; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, 60); ctx.lineTo(0, -6); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-92, -34);
      ctx.quadraticCurveTo(-96, 6, -44, 8);
      ctx.lineTo(44, 8);
      ctx.quadraticCurveTo(96, 6, 92, -34);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,205,150,0.28)'; ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-92, -38);
      ctx.quadraticCurveTo(-96, 2, -44, 4);
      ctx.lineTo(44, 4);
      ctx.quadraticCurveTo(96, 2, 92, -38);
      ctx.stroke();
      ctx.fillStyle = '#c23b31';
      ctx.beginPath(); ctx.arc(0, -2, 15, 0, 6.283); ctx.fill();
      ctx.fillStyle = '#f6e3c8';
      ctx.font = '800 12px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('K', 0, 3);
      ctx.restore();
    }
  };
})();
