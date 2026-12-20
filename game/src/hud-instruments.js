'use strict';
/* Saltwind Courier — slim HUD and lit instrument strip.
   Big ALT / SPD / HDG in the corners, one objective line, three flown dials.
   The whole HUD stays under a quarter of the frame; the sky does the talking. */
window.SW = window.SW || {};
(function (SW) {

  function panel(ctx, x, y, w, h) {
    ctx.fillStyle = 'rgba(10,17,33,0.62)';
    ctx.strokeStyle = 'rgba(255,214,150,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, 14); else ctx.rect(x, y, w, h);
    ctx.fill(); ctx.stroke();
  }
  SW.hudPanel = panel;

  function bigReadout(ctx, x, y, label, value, unit, align, colour) {
    ctx.textAlign = align || 'left';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillStyle = '#ffd98a';
    ctx.fillText(label + ' ' + unit, x, y);
    ctx.font = 'bold 54px system-ui, sans-serif';
    ctx.fillStyle = colour || '#ffffff';
    ctx.fillText(value, x, y + 54);
  }
  SW.bigReadout = bigReadout;

  /* Compass tape across the top: heading you can read at thumbnail size. */
  function drawCompassStrip(ctx, headingDeg) {
    panel(ctx, 390, 12, 500, 46);
    ctx.save();
    ctx.beginPath(); ctx.rect(398, 14, 484, 42); ctx.clip();
    ctx.font = 'bold 27px system-ui, sans-serif';
    ctx.textAlign = 'center';
    var names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
    for (var d = -75; d <= 75; d += 5) {
      var raw = Math.round((headingDeg + d) / 5) * 5;
      var hdg = ((raw % 360) + 360) % 360;
      var x = 640 + (raw - headingDeg) * 3.6;
      if (hdg % 30 === 0) {
        ctx.fillStyle = names[hdg] ? '#ffd98a' : 'rgba(220,235,250,0.9)';
        ctx.fillText(names[hdg] || String(hdg / 10), x, 46);
        ctx.fillRect(x - 1.5, 50, 3, 8);
      } else if (hdg % 15 === 0) {
        ctx.fillStyle = 'rgba(220,235,250,0.55)';
        ctx.fillRect(x - 1.5, 50, 3, 6);
      }
    }
    ctx.restore();
    ctx.fillStyle = '#ff8a5c';
    ctx.beginPath();
    ctx.moveTo(640, 60); ctx.lineTo(628, 44); ctx.lineTo(652, 44); ctx.closePath(); ctx.fill();
  }
  SW.drawCompassStrip = drawCompassStrip;

  function drawSlimBar(ctx, x, y, w, label, frac, colour, warn) {
    ctx.font = 'bold 23px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = warn ? '#ff7a66' : '#ffd98a';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(10,18,34,0.85)';
    ctx.strokeText(label, x, y - 6);
    ctx.fillText(label, x, y - 6);
    ctx.fillStyle = 'rgba(10,17,33,0.66)';
    ctx.fillRect(x, y, w, 17);
    ctx.fillStyle = colour;
    ctx.fillRect(x + 2, y + 2, Math.max(0, (w - 4) * SW.clamp(frac, 0, 1)), 13);
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1.5;
    ctx.strokeRect(x, y, w, 17);
  }
  SW.drawSlimBar = drawSlimBar;

  function drawObjectiveBanner(ctx, text, subText) {
    ctx.font = 'bold 34px system-ui, sans-serif';
    var w = Math.max(ctx.measureText(text).width, subText ? ctx.measureText(subText).width * 0.8 : 0) + 56;
    panel(ctx, 640 - w / 2, 70, w, subText ? 84 : 56);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(text, 640, 112);
    if (subText) {
      ctx.font = 'bold 26px system-ui, sans-serif';
      ctx.fillStyle = '#ffd98a';
      ctx.fillText(subText, 640, 144);
    }
  }
  SW.drawObjectiveBanner = drawObjectiveBanner;

  function drawDecisionBanner(ctx, state, y) {
    var top = y || 624;
    var text = 'LAND TO BANK ' + state.sortieScore + ' PTS — OR PUSH +6 FUEL';
    ctx.font = 'bold 36px system-ui, sans-serif';
    var w = ctx.measureText(text).width + 64;
    ctx.fillStyle = 'rgba(90,26,18,0.82)';
    ctx.strokeStyle = '#ffb84d'; ctx.lineWidth = 3;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(640 - w / 2, top, w, 58, 14); else ctx.rect(640 - w / 2, top, w, 58);
    ctx.fill(); ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff3d6';
    ctx.fillText(text, 640, top + 40);
  }
  SW.drawDecisionBanner = drawDecisionBanner;

  function dialFace(ctx, cx, cy, r, label) {
    var g = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.4, r * 0.2, cx, cy, r);
    g.addColorStop(0, '#2c3a58'); g.addColorStop(1, '#111a2e');
    ctx.fillStyle = g;
    ctx.strokeStyle = '#c8a86a'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd98a';
    ctx.fillText(label, cx, cy + r * 0.5);
  }

  function dialNeedle(ctx, cx, cy, r, angleRad, colour) {
    ctx.strokeStyle = colour || '#ffffff'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - Math.cos(angleRad) * r * 0.18, cy - Math.sin(angleRad) * r * 0.18);
    ctx.lineTo(cx + Math.cos(angleRad) * r * 0.78, cy + Math.sin(angleRad) * r * 0.78);
    ctx.stroke();
    ctx.fillStyle = '#e8e2d4';
    ctx.beginPath(); ctx.arc(cx, cy, 6, 0, Math.PI * 2); ctx.fill();
  }

  /* Three lit dials: altimeter, airspeed with the green clean-window arc,
     compass card. Compact strip, instruments that look flown. */
  function drawInstrumentStrip(ctx, state, aircraft) {
    panel(ctx, 368, 690, 664, 102);
    var cy = 741, r = 44;

    /* Altimeter */
    dialFace(ctx, 448, cy, r, 'ALT');
    for (var i = 0; i < 10; i++) {
      var a = -Math.PI / 2 + i * Math.PI * 2 / 10;
      ctx.fillStyle = '#dfeaf6';
      ctx.font = 'bold 17px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(String(i), 448 + Math.cos(a) * r * 0.74, cy + Math.sin(a) * r * 0.74 + 6);
    }
    dialNeedle(ctx, 448, cy, r, -Math.PI / 2 + (state.alt % 1000) / 1000 * Math.PI * 2, '#ffd98a');
    dialNeedle(ctx, 448, cy, r * 0.62, -Math.PI / 2 + (state.alt / 10000) * Math.PI * 2, '#ffffff');

    /* Airspeed with the 90-140 kt clean window painted green, stall red. */
    dialFace(ctx, 606, cy, r, 'KT');
    function speedAngle(kt) { return Math.PI * 0.75 + (kt / 220) * Math.PI * 1.5; }
    ctx.lineWidth = 9;
    ctx.strokeStyle = '#e4572e';
    ctx.beginPath(); ctx.arc(606, cy, r * 0.84, speedAngle(0),
                             speedAngle(SW.effectiveStallKt(aircraft, state))); ctx.stroke();
    ctx.strokeStyle = '#43d17c';
    ctx.beginPath(); ctx.arc(606, cy, r * 0.84, speedAngle(90), speedAngle(140)); ctx.stroke();
    ctx.strokeStyle = '#ffb84d';
    ctx.beginPath(); ctx.arc(606, cy, r * 0.84, speedAngle(190), speedAngle(220)); ctx.stroke();
    [0, 60, 120, 180].forEach(function (kt) {
      var a2 = speedAngle(kt);
      ctx.fillStyle = '#dfeaf6'; ctx.font = 'bold 16px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(String(kt), 606 + Math.cos(a2) * r * 0.6, cy + Math.sin(a2) * r * 0.6 + 5);
    });
    dialNeedle(ctx, 606, cy, r, speedAngle(state.speedKt), '#ffffff');

    /* Compass card that turns under a fixed lubber line. */
    dialFace(ctx, 764, cy, r, 'HDG');
    var pts = [['N', 0], ['E', 90], ['S', 180], ['W', 270]];
    pts.forEach(function (p) {
      var a3 = -Math.PI / 2 + (p[1] - state.headingDeg) * Math.PI / 180;
      ctx.fillStyle = p[0] === 'N' ? '#ff8a5c' : '#dfeaf6';
      ctx.font = 'bold 20px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(p[0], 764 + Math.cos(a3) * r * 0.68, cy + Math.sin(a3) * r * 0.68 + 7);
    });
    ctx.fillStyle = '#ffd98a';
    ctx.beginPath();
    ctx.moveTo(764, cy - r - 2); ctx.lineTo(756, cy - r + 14); ctx.lineTo(772, cy - r + 14);
    ctx.closePath(); ctx.fill();

    /* Throttle lever readout beside the dials. */
    ctx.font = 'bold 21px system-ui, sans-serif'; ctx.textAlign = 'left';
    ctx.fillStyle = '#ffd98a';
    ctx.fillText('THR ' + Math.round(state.throttle * 100) + '%', 846, 726);
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(846, 736, 150, 14);
    ctx.fillStyle = state.engineOut ? '#e4572e' : '#43d17c';
    ctx.fillRect(846, 736, 150 * state.throttle, 14);
    ctx.fillStyle = state.flaps ? '#7dffb0' : '#cfe3f5';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText(state.engineOut ? 'ENGINE OUT'
                   : (state.flaps ? 'FLAPS DOWN [F]' : 'C COCKPIT · F FLAPS'), 846, 776);
  }
  SW.drawInstrumentStrip = drawInstrumentStrip;

  /* The whole slim HUD for flight. */
  function drawSlimHud(ctx, state, sortie, aircraft, bankedTotal) {
    drawCompassStrip(ctx, state.headingDeg);
    panel(ctx, 18, 12, 252, 104);
    bigReadout(ctx, 36, 48, 'ALT', String(Math.max(0, Math.round(state.alt))), 'FT', 'left');
    panel(ctx, 1010, 12, 252, 104);
    bigReadout(ctx, 1244, 48, 'SPD', String(Math.round(state.speedKt)), 'KT', 'right',
               state.stalled ? '#ff7a66' : (state.speedKt >= 90 && state.speedKt <= 140 ? '#7dffb0' : '#ffffff'));
    ctx.font = 'bold 27px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffd98a';
    ctx.fillText('HDG ' + String(Math.round(state.headingDeg)).padStart(3, '0') + '°', 1244, 152);

    var fuelFrac = state.fuel / aircraft.fuelTank;
    drawSlimBar(ctx, 20, 200, 220, 'FUEL ' + Math.max(0, Math.round(state.fuel)),
                fuelFrac, state.fuel < 25 ? '#ff5a45' : '#ffb84d', state.fuel < 25);
    drawSlimBar(ctx, 1040, 200, 220, 'HULL ' + Math.round(state.hull),
                state.hull / 100, state.hull < 50 ? '#ff5a45' : '#43d17c', state.hull < 50);

    /* Score at risk vs banked: the decision, always on screen. */
    panel(ctx, 18, 716, 330, 66);
    ctx.textAlign = 'left';
    ctx.font = 'bold 21px system-ui, sans-serif';
    ctx.fillStyle = '#ffd98a';
    ctx.fillText('AT RISK', 36, 744);
    ctx.fillText('BANKED', 196, 744);
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(String(state.sortieScore), 36, 776);
    ctx.fillStyle = '#7dffb0';
    ctx.fillText(String(bankedTotal), 196, 776);

    /* Crosswind readout, small but honest. */
    var xw = SW.crosswindKt(sortie, state.headingDeg);
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillStyle = Math.abs(xw) >= 14 ? '#ffb84d' : '#cfe3f5';
    ctx.fillText('XWIND ' + (xw > 0 ? '→' : xw < 0 ? '←' : '·') + ' ' + Math.abs(xw) + ' KT', 1244, 256);

    drawInstrumentStrip(ctx, state, aircraft);
  }
  SW.drawSlimHud = drawSlimHud;

  function drawWarningBanner(ctx, text, colour, y) {
    var top = y || 196;
    ctx.font = 'bold 44px system-ui, sans-serif';
    var w = ctx.measureText(text).width + 72;
    ctx.fillStyle = 'rgba(70,16,12,0.85)';
    ctx.strokeStyle = colour || '#ff5a45'; ctx.lineWidth = 4;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(640 - w / 2, top, w, 66, 14); else ctx.rect(640 - w / 2, top, w, 66);
    ctx.fill(); ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff3d6';
    ctx.fillText(text, 640, top + 46);
  }
  SW.drawWarningBanner = drawWarningBanner;

  function drawToastMessage(ctx, text, y) {
    ctx.font = 'bold 32px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 8; ctx.strokeStyle = 'rgba(10,18,34,0.9)';
    ctx.strokeText(text, 640, y || 596);
    ctx.fillStyle = '#ffe9b0';
    ctx.fillText(text, 640, y || 596);
  }
  SW.drawToastMessage = drawToastMessage;

})(window.SW);
