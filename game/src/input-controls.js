// input-controls.js — keyboard flight controls, no conflicting bindings.
// Roll: A/D or Left/Right · Pitch: Up climb / Down descend
// Throttle: W/S (Shift/Ctrl also work) · F flaps · C camera · Space drop
// Enter next/confirm · Esc sortie board · P pause · H help
(function () {
  'use strict';
  var KL = window.KL;
  var down = {};
  var pressed = {};

  window.addEventListener('keydown', function (e) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].indexOf(e.code) >= 0) e.preventDefault();
    if (!down[e.code]) pressed[e.code] = true;
    down[e.code] = true;
    if (KL.Audio) KL.Audio.unlock();
  });
  window.addEventListener('keyup', function (e) { down[e.code] = false; });
  window.addEventListener('pointerdown', function () { if (KL.Audio) KL.Audio.unlock(); });

  KL.Input = {
    read: function () {
      var roll = 0, pitch = 0, throttleDelta = 0;
      if (down.KeyA || down.ArrowLeft) roll -= 1;
      if (down.KeyD || down.ArrowRight) roll += 1;
      if (down.ArrowUp) pitch += 1;    // pull back is inverted on a stick;
      if (down.ArrowDown) pitch -= 1;  // arrows here read as climb/descend
      if (down.KeyW || down.ShiftLeft || down.ShiftRight) throttleDelta += 0.55;
      if (down.KeyS || down.ControlLeft || down.ControlRight) throttleDelta -= 0.55;
      return { roll: roll, pitch: pitch, throttleDelta: throttleDelta };
    },
    wasPressed: function (code) {
      if (pressed[code]) { pressed[code] = false; return true; }
      return false;
    },
    clearPressed: function () { pressed = {}; }
  };
})();
