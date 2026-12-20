'use strict';
/* Saltwind Courier — touchdown grading and crash causes that read clearly.
   Grade S/A/B/C from vertical speed, centreline, and fuel left. */
window.SW = window.SW || {};
(function (SW) {

  function gradeTouchdown(state, runway) {
    var vsFpm = Math.abs(Math.min(0, state.verticalFpm));
    var centreFt = Math.abs(state.x - runway.x);
    var headingErr = Math.min(
      Math.abs(((state.headingDeg + 180) % 360) - 180),
      Math.abs(((state.headingDeg) % 360) - 180));
    var score = 100;
    score -= Math.max(0, (vsFpm - 180) / 14);       /* firm arrivals cost */
    score -= centreFt * 0.22;                        /* wander off centreline */
    score -= headingErr * 0.9;                       /* crabbed touchdown */
    score += Math.min(10, state.fuel * 0.12);        /* fuel left is airmanship */
    if (state.speedKt > 128) score -= (state.speedKt - 128) * 0.5;
    score = SW.clamp(Math.round(score), 0, 100);
    var grade = score >= 88 ? 'S' : score >= 72 ? 'A' : score >= 52 ? 'B' : 'C';
    var multiplier = grade === 'S' ? 1.5 : grade === 'A' ? 1.25 : grade === 'B' ? 1.0 : 0.8;
    var words = {
      S: 'SILK. THE POSTMASTER APPLAUDS.',
      A: 'CLEAN ARRIVAL, MAIL DRY.',
      B: 'FIRM, BUT THE LETTERS SURVIVED.',
      C: 'ANY LANDING YOU BANK FROM…'
    };
    return {
      grade: grade, score: score, multiplier: multiplier, words: words[grade],
      vsFpm: Math.round(vsFpm), centreFt: Math.round(centreFt),
      headingErrDeg: Math.round(headingErr), fuelLeft: Math.round(state.fuel),
      speedKt: Math.round(state.speedKt), runwayName: runway.name
    };
  }
  SW.gradeTouchdown = gradeTouchdown;

  /* Hard-landing tiers: bounce, damage, or wreck — named, never mysterious. */
  function judgeGroundContact(state, runway, groundAlt) {
    var vs = state.verticalFpm;
    if (runway) {
      if (vs < -1150 || state.speedKt > 185) return { outcome: 'crash', cause: 'slammed the strip at ' + Math.round(state.speedKt) + ' kt' };
      if (vs < -720) return { outcome: 'hard', hullLoss: 22, note: 'HARD LANDING — HULL -22' };
      if (vs < -460) return { outcome: 'firm', hullLoss: 8, note: 'FIRM ARRIVAL — HULL -8' };
      return { outcome: 'landed', hullLoss: 0, note: 'TOUCHDOWN' };
    }
    if (groundAlt <= 8) { /* sea */
      if (state.speedKt < 96 && vs > -520) return { outcome: 'ditch', cause: 'ditched in the sea — post lost' };
      return { outcome: 'crash', cause: 'hit the sea at ' + Math.round(state.speedKt) + ' kt' };
    }
    if (vs < -620 || state.speedKt > 150) {
      return { outcome: 'crash', cause: 'flew into the hillside at ' + Math.round(state.speedKt) + ' kt' };
    }
    return { outcome: 'scrape', hullLoss: 16, note: 'TERRAIN SCRAPE — HULL -16' };
  }
  SW.judgeGroundContact = judgeGroundContact;

  function crashCauseName(state, contact) {
    if (state.hull <= 0) return 'hull gave out — too many clips and scrapes';
    if (contact && contact.cause) return contact.cause;
    if (state.stalled) return 'stalled at ' + Math.round(state.speedKt) + ' kt and spun in';
    if (state.fuel <= 0) return 'ran the tank dry short of the strip';
    return 'the archipelago collected its toll';
  }
  SW.crashCauseName = crashCauseName;

  function starsForSortie(bankedPoints, sortie, finished) {
    if (!finished) return 0;
    if (bankedPoints >= sortie.par) return 3;
    if (bankedPoints >= sortie.par * 0.68) return 2;
    return 1;
  }
  SW.starsForSortie = starsForSortie;

})(window.SW);
