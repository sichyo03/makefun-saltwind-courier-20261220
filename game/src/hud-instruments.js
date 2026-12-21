// hud-instruments.js — slim flight HUD (compass strip, ALT/SPD/HDG chips,
// thin fuel/hull bars) plus sortie board, debrief and help overlays.
// The HUD stays under a fifth of the frame; the world does the talking.
(function () {
  'use strict';
  var KL = window.KL;
  var W = 1280, H = 720;

  function pill(ctx, x, y, w, h, r, fill) {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h);
    ctx.fillStyle = fill; ctx.fill();
  }
  function text(ctx, str, x, y, font, colour, align) {
    ctx.font = font; ctx.fillStyle = colour; ctx.textAlign = align || 'center';
    ctx.fillText(str, x, y);
  }
  var GLASS = 'rgba(18,16,30,0.62)';
  var CREAM = '#ffeecf', GOLD = '#ffc95e', DIM = 'rgba(255,238,207,0.72)';

  function chip(ctx, x, y, label, value, unit, warn) {
    pill(ctx, x, y, 118, 46, 9, GLASS);
    ctx.strokeStyle = warn ? 'rgba(255,110,90,0.9)' : 'rgba(255,214,160,0.35)';
    ctx.lineWidth = 1.2; ctx.stroke();
    text(ctx, label, x + 12, y + 17, '700 10px system-ui, sans-serif', DIM, 'left');
    text(ctx, value, x + 12, y + 38, '800 21px ui-monospace, monospace', warn ? '#ff9a86' : CREAM, 'left');
    text(ctx, unit, x + 110, y + 38, '700 10px system-ui, sans-serif', DIM, 'right');
  }

  function compass(ctx, headingDeg) {
    var cx = W / 2, y = 14, w = 460, h = 30;
    pill(ctx, cx - w / 2, y, w, h, 15, GLASS);
    ctx.strokeStyle = 'rgba(255,214,160,0.35)'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.save();
    ctx.beginPath(); ctx.rect(cx - w / 2 + 8, y, w - 16, h); ctx.clip();
    var pxPerDeg = 3.4;
    var names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
    for (var d = -80; d <= 80; d += 5) {
      var deg = ((Math.round(headingDeg / 5) * 5 + d) % 360 + 360) % 360;
      var x = cx + (deg - headingDeg + ((headingDeg - deg + 540) % 360) - 180 + (headingDeg - Math.round(headingDeg / 5) * 5)) * 0 + d * pxPerDeg - (headingDeg % 5) * pxPerDeg;
      var major = deg % 45 === 0;
      ctx.strokeStyle = major ? GOLD : 'rgba(255,238,207,0.55)';
      ctx.lineWidth = major ? 2 : 1;
      ctx.beginPath(); ctx.moveTo(x, y + h - 4); ctx.lineTo(x, y + h - (major ? 13 : 8)); ctx.stroke();
      if (names[deg]) text(ctx, names[deg], x, y + 15, '800 12px system-ui, sans-serif', deg === 0 ? GOLD : CREAM);
      else if (deg % 30 === 0) text(ctx, String(deg / 10), x, y + 15, '600 10px system-ui, sans-serif', DIM);
    }
    ctx.restore();
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.moveTo(cx, y + h + 1); ctx.lineTo(cx - 6, y + h - 8); ctx.lineTo(cx + 6, y + h - 8);
    ctx.closePath(); ctx.fill();
  }

  function bar(ctx, x, y, w, label, frac, colour, valueText) {
    text(ctx, label, x, y + 4, '700 10px system-ui, sans-serif', DIM, 'left');
    pill(ctx, x + 38, y - 5, w, 10, 5, 'rgba(18,16,30,0.62)');
    if (frac > 0.01) pill(ctx, x + 38, y - 5, Math.max(10, w * KL.clamp(frac, 0, 1)), 10, 5, colour);
    text(ctx, valueText, x + 44 + w, y + 4, '700 11px ui-monospace, monospace', CREAM, 'left');
  }

  KL.HUD = {
    drawFlight: function (ctx, state) {
      var p = state.plane;
      compass(ctx, p.headingDeg);
      chip(ctx, 16, 14, 'ALTITUDE', String(Math.round(p.altFt)), 'FT', p.agl < 90 && !p.onGround);
      chip(ctx, 142, 14, 'VERT SPD', (p.vspeedFpm > 0 ? '+' : '') + Math.round(p.vspeedFpm / 10) * 10, 'FPM', p.vspeedFpm < -900);
      chip(ctx, W - 134, 14, 'AIRSPEED', String(Math.round(p.speedKt)), 'KT', p.stalled);
      chip(ctx, W - 260, 14, 'HEADING', String(Math.round(p.headingDeg)).padStart(3, '0') + '°', '', false);

      // one-line mission banner under the compass
      var mission = state.sortie.name.toUpperCase() + '  ·  ' + state.objectiveText;
      ctx.font = '700 13px system-ui, sans-serif';
      var mw = ctx.measureText(mission).width + 34;
      pill(ctx, W / 2 - mw / 2, 52, mw, 26, 13, 'rgba(18,16,30,0.55)');
      text(ctx, mission, W / 2, 70, '700 13px system-ui, sans-serif', CREAM);

      // wind readout when it matters
      if (state.windKt >= 8) {
        var windText = 'WIND ' + state.windKt + ' KT · XWIND ' +
          (p.crosswindKt === 0 ? '—' : Math.abs(p.crosswindKt) + ' KT ' + (p.crosswindKt > 0 ? 'R→' : '←L'));
        pill(ctx, W - 252, 68, 236, 24, 12, 'rgba(18,16,30,0.55)');
        text(ctx, windText, W - 134, 84, '700 12px system-ui, sans-serif', state.windKt >= 18 ? '#ffb08a' : CREAM);
      }

      // bottom-left: fuel + hull, thin bars only
      pill(ctx, 14, H - 66, 268, 52, 10, GLASS);
      bar(ctx, 26, H - 48, 150, 'FUEL', p.fuel / p.fuelCap,
        p.fuel < 14 ? '#ff7a5e' : '#ffc95e', Math.round(p.fuel) + '');
      bar(ctx, 26, H - 26, 150, 'HULL', p.hull / 100,
        p.hull < 40 ? '#ff7a5e' : '#8fe3a8', Math.round(p.hull) + '%');

      // bottom-right: throttle + flaps
      pill(ctx, W - 196, H - 66, 182, 52, 10, GLASS);
      text(ctx, 'THR', W - 184, H - 48 + 4, '700 10px system-ui, sans-serif', DIM, 'left');
      pill(ctx, W - 146, H - 53, 92, 10, 5, 'rgba(255,255,255,0.14)');
      pill(ctx, W - 146, H - 53, Math.max(10, 92 * p.throttle), 10, 5, '#7fc4d8');
      text(ctx, Math.round(p.throttle * 100) + '%', W - 48, H - 44, '700 11px ui-monospace, monospace', CREAM, 'left');
      text(ctx, 'FLAPS', W - 184, H - 22, '700 10px system-ui, sans-serif', DIM, 'left');
      for (var i = 0; i < 3; i++) {
        pill(ctx, W - 146 + i * 32, H - 31, 27, 10, 5,
          p.flaps >= (i + 1) / 3 - 0.01 ? '#8fe3a8' : 'rgba(255,255,255,0.14)');
      }

      // score pill, bottom centre
      var scoreText = 'RINGS ' + state.ringsDone + '/' + state.rings.length +
        '   ·   SCORE ' + state.score.toLocaleString('en-US') + ' unbanked';
      ctx.font = '800 14px system-ui, sans-serif';
      var sw = ctx.measureText(scoreText).width + 36;
      pill(ctx, W / 2 - sw / 2, H - 46, sw, 30, 15, GLASS);
      text(ctx, scoreText, W / 2, H - 26, '800 14px system-ui, sans-serif', CREAM);

      // next-ring marker (clamped to frame edge when off-screen)
      var ring = state.rings[state.nextRing];
      var goal = ring || state.target;
      if (goal && !state.objectiveDone) {
        var gy = ring ? ring.y : Math.max(KL.terrainHeight(goal.x, goal.z), 0) + 30;
        var pr = KL.Renderer.project(goal.x, gy, goal.z);
        var dist = Math.round(Math.hypot(goal.x - p.x, goal.z - p.z));
        var mx, my, off = false;
        if (pr && pr.x > 30 && pr.x < W - 30 && pr.y > 90 && pr.y < H - 80) {
          mx = pr.x; my = pr.y - 54;
        } else {
          var cam = KL.Renderer.toCam(goal.x, gy, goal.z);
          var ang = Math.atan2(-cam[1], cam[0]);
          if (cam[2] < 0) ang = Math.atan2(-cam[1], -cam[0]) + Math.PI;
          mx = KL.clamp(W / 2 + Math.cos(ang) * 520, 56, W - 56);
          my = KL.clamp(H / 2 + Math.sin(ang) * 250, 110, H - 110);
          off = true;
        }
        ctx.fillStyle = GOLD;
        ctx.beginPath();
        ctx.moveTo(mx, my + 10); ctx.lineTo(mx - 8, my - 4); ctx.lineTo(mx + 8, my - 4);
        ctx.closePath(); ctx.fill();
        var label = (ring ? 'RING ' + (state.nextRing + 1) : state.target.label) + ' · ' + dist + ' m';
        ctx.font = '800 12px system-ui, sans-serif';
        var lw = ctx.measureText(label).width + 20;
        pill(ctx, mx - lw / 2, my - 34, lw, 22, 11, 'rgba(18,16,30,0.66)');
        text(ctx, label, mx, my - 19, '800 12px system-ui, sans-serif', off ? GOLD : CREAM);
      }

      // centre message (ring chime text, warnings)
      if (state.message && state.time < state.message.until) {
        var a = KL.clamp((state.message.until - state.time) / 0.4, 0, 1);
        ctx.globalAlpha = a;
        text(ctx, state.message.text, W / 2, 150, '900 34px system-ui, sans-serif', state.message.colour || GOLD);
        if (state.message.sub) text(ctx, state.message.sub, W / 2, 178, '700 15px system-ui, sans-serif', CREAM);
        ctx.globalAlpha = 1;
      }

      // the decision: land to bank, or push for bonus rings
      if (state.decision) {
        var dw = 640;
        pill(ctx, W / 2 - dw / 2, 196, dw, 58, 14, 'rgba(24,18,36,0.78)');
        ctx.strokeStyle = GOLD; ctx.lineWidth = 1.6; ctx.stroke();
        text(ctx, 'LAND TO BANK  ' + state.score.toLocaleString('en-US') +
          '    —    or PUSH for bonus rings (+150 each, fuel burns)',
          W / 2, 222, '800 16px system-ui, sans-serif', CREAM);
        text(ctx, 'Crashing loses everything unbanked. The strip is lit — PAPI shows your glide.',
          W / 2, 244, '600 12.5px system-ui, sans-serif', DIM);
      }

      if (p.stalled) {
        text(ctx, 'STALL — NOSE DOWN, ADD POWER', W / 2, 118, '900 20px system-ui, sans-serif',
          (state.time % 0.7) < 0.45 ? '#ff7a5e' : 'rgba(255,122,94,0.35)');
      }
      // controls hint, small, bottom-left above bars
      text(ctx, 'A/D roll · ↑ climb ↓ descend · W/S throttle · F flaps · C camera · Space drop · H help',
        16, H - 76, '600 11.5px system-ui, sans-serif', 'rgba(255,238,207,0.62)', 'left');
    },

    drawBoard: function (ctx, state) {
      // dusk backdrop panel over the live world
      var g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, 'rgba(20,16,38,0.88)');
      g.addColorStop(0.6, 'rgba(38,24,48,0.86)');
      g.addColorStop(1, 'rgba(66,34,44,0.88)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

      text(ctx, 'KESTREL LINE', 44, 58, '900 40px system-ui, sans-serif', CREAM, 'left');
      text(ctx, 'mail-plane sorties over a dusk coast · 12 sorties · 58 rings · every ring +6 fuel · land to bank your score',
        46, 84, '600 14.5px system-ui, sans-serif', DIM, 'left');
      text(ctx, 'BANKED ' + state.bankedTotal.toLocaleString('en-US'), W - 44, 52,
        '900 26px ui-monospace, monospace', GOLD, 'right');
      text(ctx, 'total banked score', W - 44, 74, '600 12px system-ui, sans-serif', DIM, 'right');

      var top = 104;
      if (state.debrief) {
        var d = state.debrief;
        // grade medallion
        var gx = 150, gy = 218;
        var mg = ctx.createRadialGradient(gx - 18, gy - 22, 10, gx, gy, 86);
        mg.addColorStop(0, '#ffe9a8'); mg.addColorStop(0.65, '#f2b04e'); mg.addColorStop(1, '#c97a2e');
        ctx.fillStyle = mg;
        ctx.beginPath(); ctx.arc(gx, gy, 80, 0, 6.283); ctx.fill();
        ctx.strokeStyle = 'rgba(255,244,210,0.9)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(gx, gy, 70, 0, 6.283); ctx.stroke();
        text(ctx, d.grade, gx, gy + 34, '900 96px system-ui, sans-serif', '#4a2c10');
        text(ctx, 'LANDING GRADE', gx, gy + 108, '800 12px system-ui, sans-serif', DIM);
        // touchdown numbers
        var rows = [
          ['Touchdown', d.fpm + ' fpm'],
          ['Centreline', d.centrelineM.toFixed(1) + ' m'],
          ['Fuel left', Math.round(d.fuelLeftPct) + '%'],
          ['Rings', d.ringsDone + '/' + d.ringsTotal],
          ['Sortie score', d.score.toLocaleString('en-US')],
          ['BANKED', '+' + d.banked.toLocaleString('en-US')]
        ];
        rows.forEach(function (row, i) {
          var y = 372 + i * 30;
          text(ctx, row[0], 56, y, '600 14px system-ui, sans-serif', DIM, 'left');
          text(ctx, row[1], 252, y, '800 15px ui-monospace, monospace',
            row[0] === 'BANKED' ? GOLD : CREAM, 'right');
        });
        text(ctx, d.sortieName, 56, 130, '900 17px system-ui, sans-serif', CREAM, 'left');
        text(ctx, d.verdict, 56, 152, '600 12px system-ui, sans-serif', DIM, 'left');
      } else {
        text(ctx, 'Choose a sortie with ← →, an aircraft with ↑ ↓, then ENTER to fly.',
          46, 132, '700 15px system-ui, sans-serif', CREAM, 'left');
        var sel = KL.SORTIES[state.selectedSortie];
        text(ctx, sel.name, 46, 176, '900 30px system-ui, sans-serif', GOLD, 'left');
        text(ctx, sel.goal, 46, 204, '700 15px system-ui, sans-serif', CREAM, 'left');
        text(ctx, sel.brief, 46, 228, '600 13.5px system-ui, sans-serif', DIM, 'left');
        text(ctx, sel.rings.length + ' rings · wind ' + sel.windKt + ' kt · par ' + sel.par.toLocaleString('en-US'),
          46, 254, '700 13px ui-monospace, monospace', DIM, 'left');
      }

      // 12-sortie board, right side
      var bx = state.debrief ? 292 : 640, by = top, bw = state.debrief ? 944 : 596;
      var cols = state.debrief ? 4 : 3;
      var cw = (bw - (cols - 1) * 10) / cols, ch = state.debrief ? 86 : 86;
      KL.SORTIES.forEach(function (s, i) {
        var x = bx + (i % cols) * (cw + 10);
        var y = by + Math.floor(i / cols) * (ch + 10);
        var selected = i === state.selectedSortie;
        pill(ctx, x, y, cw, ch, 11, selected ? 'rgba(255,201,94,0.20)' : 'rgba(255,248,235,0.07)');
        ctx.strokeStyle = selected ? GOLD : 'rgba(255,238,207,0.22)';
        ctx.lineWidth = selected ? 2.2 : 1.1; ctx.stroke();
        text(ctx, (i + 1) + '. ' + s.name, x + 12, y + 24, '800 13.5px system-ui, sans-serif',
          selected ? GOLD : CREAM, 'left');
        text(ctx, s.type.toUpperCase() + ' · ' + s.rings.length + ' rings · wind ' + s.windKt + 'kt',
          x + 12, y + 44, '600 11px system-ui, sans-serif', DIM, 'left');
        var stars = state.stars[i] || 0;
        var starStr = '';
        for (var k = 0; k < 3; k++) starStr += k < stars ? '★' : '☆';
        text(ctx, starStr, x + 12, y + 70, '700 17px system-ui, sans-serif', stars ? GOLD : 'rgba(255,238,207,0.4)', 'left');
        if (state.best[i]) {
          text(ctx, state.best[i].toLocaleString('en-US'), x + cw - 12, y + 70,
            '700 12px ui-monospace, monospace', DIM, 'right');
        }
      });

      // 3 aircraft cards along the bottom
      var ay = H - 158, aw = (W - 88 - 20) / 3;
      KL.AIRCRAFT.forEach(function (a, i) {
        var x = 44 + i * (aw + 10);
        var selected = i === state.selectedAircraft;
        pill(ctx, x, ay, aw, 108, 12, selected ? 'rgba(127,196,216,0.18)' : 'rgba(255,248,235,0.07)');
        ctx.strokeStyle = selected ? '#7fc4d8' : 'rgba(255,238,207,0.22)';
        ctx.lineWidth = selected ? 2.2 : 1.1; ctx.stroke();
        text(ctx, a.name, x + 14, ay + 26, '900 16px system-ui, sans-serif', selected ? '#a8dcf0' : CREAM, 'left');
        text(ctx, a.role, x + aw - 14, ay + 26, '600 11.5px system-ui, sans-serif', DIM, 'right');
        [['SPEED', a.bars.speed, a.maxKt + ' kt'], ['TANK', a.bars.tank, a.tank + ''], ['AGILITY', a.bars.agility, a.agility.toFixed(2) + '×']]
          .forEach(function (row, r) {
            var yy = ay + 48 + r * 19;
            text(ctx, row[0], x + 14, yy + 4, '700 10px system-ui, sans-serif', DIM, 'left');
            pill(ctx, x + 74, yy - 5, aw - 150, 9, 4.5, 'rgba(255,255,255,0.13)');
            pill(ctx, x + 74, yy - 5, (aw - 150) * row[1], 9, 4.5, selected ? '#7fc4d8' : GOLD);
            text(ctx, row[2], x + aw - 14, yy + 4, '700 11px ui-monospace, monospace', CREAM, 'right');
          });
      });

      text(ctx, state.debrief
        ? 'ENTER fly the next sortie · ← → choose sortie · ↑ ↓ aircraft · Esc board'
        : 'ENTER fly · A/D roll · ↑ climb ↓ descend · W/S throttle · F flaps · C camera · Space drop',
        W / 2, H - 18, '700 13.5px system-ui, sans-serif', DIM);
    },

    drawHelp: function (ctx) {
      ctx.fillStyle = 'rgba(14,12,26,0.72)'; ctx.fillRect(0, 0, W, H);
      pill(ctx, W / 2 - 330, 92, 660, 536, 18, 'rgba(28,23,44,0.96)');
      ctx.strokeStyle = 'rgba(255,214,160,0.4)'; ctx.lineWidth = 1.4; ctx.stroke();
      text(ctx, 'HOW TO FLY THE LINE', W / 2, 142, '900 26px system-ui, sans-serif', CREAM);
      var lines = [
        ['A / D or ← →', 'roll — bank to turn, wings level to go straight'],
        ['↑ / ↓', 'climb / descend (climbing bleeds speed — energy!)'],
        ['W / S (or Shift/Ctrl)', 'throttle up / down — fuel burns with throttle'],
        ['F', 'flaps: slower stall, more drag, for landing'],
        ['C', 'camera: chase ⇄ cockpit with lit gauges'],
        ['Space', 'drop the cargo crate on the orange flare'],
        ['P / H / Esc', 'pause · help · back to the sortie board'],
        ['', ''],
        ['Rings', 'thread the gold hoop: +6 fuel, +100 pts'],
        ['Clean ring', 'through the middle at 90–140 kt pays ×2'],
        ['Land to bank', 'touch down on the strip to bank your score'],
        ['Push', 'bonus rings after the goal — but a crash loses it all'],
        ['Landing grade', 'S/A/B/C from touchdown fpm, centreline, fuel left'],
        ['Stall', 'below stall speed the nose drops — dive, add power']
      ];
      lines.forEach(function (line, i) {
        var y = 186 + i * 30;
        text(ctx, line[0], W / 2 - 296, y, '800 14px system-ui, sans-serif', GOLD, 'left');
        text(ctx, line[1], W / 2 - 60, y, '600 14px system-ui, sans-serif', CREAM, 'left');
      });
      text(ctx, 'Press H or Esc to return', W / 2, 606, '700 13px system-ui, sans-serif', DIM);
    },

    drawPause: function (ctx) {
      ctx.fillStyle = 'rgba(14,12,26,0.55)'; ctx.fillRect(0, 0, W, H);
      text(ctx, 'PAUSED', W / 2, H / 2 - 8, '900 44px system-ui, sans-serif', CREAM);
      text(ctx, 'P to resume · Esc for the sortie board', W / 2, H / 2 + 30, '700 15px system-ui, sans-serif', DIM);
    },

    drawCrash: function (ctx, state) {
      ctx.fillStyle = 'rgba(30,10,14,0.62)'; ctx.fillRect(0, 0, W, H);
      text(ctx, 'DOWN IN THE DUSK', W / 2, 268, '900 52px system-ui, sans-serif', '#ffb09a');
      text(ctx, state.crashReason, W / 2, 308, '700 17px system-ui, sans-serif', CREAM);
      text(ctx, 'Unbanked score lost: ' + state.score.toLocaleString('en-US') +
        '   ·   Banked total stands at ' + state.bankedTotal.toLocaleString('en-US'),
        W / 2, 344, '700 15px system-ui, sans-serif', DIM);
      text(ctx, 'ENTER retry this sortie · Esc sortie board', W / 2, 392, '800 15px system-ui, sans-serif', GOLD);
    }
  };
})();
