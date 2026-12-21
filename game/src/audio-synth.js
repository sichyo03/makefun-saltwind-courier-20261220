// audio-synth.js — synthesized engine, wind and chimes via WebAudio.
// No audio files; everything is oscillators and filtered noise.
(function () {
  'use strict';
  var KL = window.KL;
  var ctx = null, engineOsc = null, engineGain = null, engineFilter = null;
  var windGain = null, windFilter = null, master = null;

  function build() {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination);

    engineOsc = ctx.createOscillator(); engineOsc.type = 'sawtooth';
    var sub = ctx.createOscillator(); sub.type = 'square';
    engineFilter = ctx.createBiquadFilter(); engineFilter.type = 'lowpass'; engineFilter.frequency.value = 420;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    var subGain = ctx.createGain(); subGain.gain.value = 0.4;
    engineOsc.connect(engineFilter); sub.connect(subGain); subGain.connect(engineFilter);
    engineFilter.connect(engineGain); engineGain.connect(master);
    engineOsc.start(); sub.start();
    KL.Audio._sub = sub;

    var len = ctx.sampleRate * 2;
    var buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    var noise = ctx.createBufferSource(); noise.buffer = buffer; noise.loop = true;
    windFilter = ctx.createBiquadFilter(); windFilter.type = 'bandpass'; windFilter.frequency.value = 700; windFilter.Q.value = 0.6;
    windGain = ctx.createGain(); windGain.gain.value = 0;
    noise.connect(windFilter); windFilter.connect(windGain); windGain.connect(master);
    noise.start();
  }

  function tone(freq, at, dur, gain, type) {
    if (!ctx) return;
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    var t = ctx.currentTime + at;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.05);
  }

  KL.Audio = {
    unlock: function () {
      if (!ctx) build();
      if (ctx && ctx.state === 'suspended') ctx.resume();
    },
    update: function (throttle, speedKt, flying) {
      if (!ctx) return;
      var t = ctx.currentTime;
      var rpm = 52 + throttle * 88;
      engineOsc.frequency.setTargetAtTime(rpm, t, 0.08);
      if (KL.Audio._sub) KL.Audio._sub.frequency.setTargetAtTime(rpm * 0.5, t, 0.08);
      engineFilter.frequency.setTargetAtTime(300 + throttle * 900, t, 0.1);
      engineGain.gain.setTargetAtTime(flying ? 0.035 + throttle * 0.075 : 0, t, 0.12);
      windFilter.frequency.setTargetAtTime(420 + speedKt * 6, t, 0.15);
      windGain.gain.setTargetAtTime(flying ? KL.clamp(speedKt / 160, 0, 1) * 0.11 : 0, t, 0.15);
    },
    chime: function (clean) { tone(clean ? 1180 : 880, 0, 0.35, 0.16); tone(clean ? 1760 : 1320, 0.09, 0.4, 0.13); },
    drop: function () { tone(520, 0, 0.18, 0.12, 'triangle'); tone(340, 0.12, 0.3, 0.1, 'triangle'); },
    thud: function () { tone(72, 0, 0.4, 0.3, 'sine'); tone(48, 0.02, 0.55, 0.26, 'sine'); },
    fanfare: function () { [660, 880, 1108, 1318].forEach(function (f, i) { tone(f, i * 0.11, 0.5, 0.14, 'triangle'); }); },
    stallHorn: function () { tone(392, 0, 0.22, 0.07, 'square'); }
  };
})();
