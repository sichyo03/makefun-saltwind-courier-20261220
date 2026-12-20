'use strict';
/* Saltwind Courier — WebAudio synth only: engine hum tied to throttle,
   wind over the wings, ring chime, cargo thud, landing thud. No audio files. */
window.SW = window.SW || {};
(function (SW) {

  var ctx = null, engineOsc = null, engineGain = null, engineFilter = null;
  var windGain = null, muted = false;

  function startAudioOnGesture() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();

    /* Engine: two detuned saws through a lowpass, pitch follows throttle. */
    engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass'; engineFilter.frequency.value = 420;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engineOsc = ctx.createOscillator(); engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 62;
    var sub = ctx.createOscillator(); sub.type = 'triangle'; sub.frequency.value = 31;
    var subGain = ctx.createGain(); subGain.gain.value = 0.6;
    engineOsc.connect(engineFilter); sub.connect(subGain); subGain.connect(engineFilter);
    engineFilter.connect(engineGain); engineGain.connect(ctx.destination);
    engineOsc.start(); sub.start();
    engineOsc._sub = sub;

    /* Wind: looped noise through a bandpass, loudness follows airspeed. */
    var len = ctx.sampleRate * 2;
    var buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buffer.getChannelData(0);
    var last = 0;
    for (var i = 0; i < len; i++) { /* pinkish noise */
      var white = Math.random() * 2 - 1;
      last = last * 0.72 + white * 0.28;
      data[i] = last * 1.6;
    }
    var windSrc = ctx.createBufferSource();
    windSrc.buffer = buffer; windSrc.loop = true;
    var windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass'; windFilter.frequency.value = 780; windFilter.Q.value = 0.55;
    windGain = ctx.createGain(); windGain.gain.value = 0;
    windSrc.connect(windFilter); windFilter.connect(windGain); windGain.connect(ctx.destination);
    windSrc.start();
  }
  SW.startAudioOnGesture = startAudioOnGesture;

  function updateEngineAndWind(state, flying) {
    if (!ctx || muted) return;
    var t = ctx.currentTime;
    var rpm = state.engineOut ? 0 : 0.35 + state.throttle * 0.65;
    engineOsc.frequency.setTargetAtTime(46 + rpm * 88, t, 0.08);
    engineOsc._sub.frequency.setTargetAtTime(23 + rpm * 44, t, 0.08);
    engineFilter.frequency.setTargetAtTime(260 + rpm * 720, t, 0.1);
    engineGain.gain.setTargetAtTime(flying ? 0.028 + rpm * 0.05 : 0.012, t, 0.12);
    windGain.gain.setTargetAtTime(flying ? SW.clamp((state.speedKt - 55) / 260, 0, 0.16) : 0, t, 0.15);
  }
  SW.updateEngineAndWind = updateEngineAndWind;

  function tone(freq, dur, type, gain, when) {
    if (!ctx || muted) return;
    var t = ctx.currentTime + (when || 0);
    var osc = ctx.createOscillator(); osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t);
    var g = ctx.createGain();
    g.gain.setValueAtTime(gain || 0.12, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g); g.connect(ctx.destination);
    osc.start(t); osc.stop(t + dur + 0.02);
  }

  function playRingChime(clean) {
    tone(clean ? 1180 : 880, 0.34, 'sine', 0.14);
    tone(clean ? 1760 : 1174, 0.42, 'sine', 0.1, 0.09);
    if (clean) tone(2349, 0.5, 'sine', 0.07, 0.18);
  }
  SW.playRingChime = playRingChime;

  function playClipClang() { tone(196, 0.3, 'square', 0.08); tone(147, 0.36, 'square', 0.06, 0.05); }
  SW.playClipClang = playClipClang;

  function noiseThud(strength) {
    if (!ctx || muted) return;
    var t = ctx.currentTime;
    var len = Math.floor(ctx.sampleRate * 0.28);
    var buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = ctx.createBufferSource(); src.buffer = buffer;
    var f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 190;
    var g = ctx.createGain(); g.gain.value = strength;
    src.connect(f); f.connect(g); g.connect(ctx.destination);
    src.start(t);
  }

  function playCargoThud() { noiseThud(0.22); tone(98, 0.3, 'sine', 0.12); }
  SW.playCargoThud = playCargoThud;
  function playLandingThud(hard) { noiseThud(hard ? 0.5 : 0.3); tone(72, 0.4, 'sine', 0.16); }
  SW.playLandingThud = playLandingThud;
  function playCrashBoom() { noiseThud(0.85); tone(52, 0.9, 'sine', 0.28); }
  SW.playCrashBoom = playCrashBoom;
  function playStallWarning() { tone(1046, 0.14, 'square', 0.045); }
  SW.playStallWarning = playStallWarning;
  function playBankFanfare() {
    [659, 880, 1108, 1318].forEach(function (f, i) { tone(f, 0.42, 'triangle', 0.13, i * 0.11); });
  }
  SW.playBankFanfare = playBankFanfare;

  function toggleMute() {
    muted = !muted;
    if (ctx && muted) { engineGain.gain.value = 0; windGain.gain.value = 0; }
    return muted;
  }
  SW.toggleMute = toggleMute;
  SW.audioMuted = function () { return muted; };

})(window.SW);
