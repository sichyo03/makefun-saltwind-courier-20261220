'use strict';
/* Saltwind Courier — keyboard and mouse: W/S throttle, A/D bank,
   arrows pitch, mouse steers, Space drops cargo, P pause, H help, M mute. */
window.SW = window.SW || {};
(function (SW) {

  var keys = {};
  var mouse = { x: 640, y: 400, active: false, down: false, clicked: false };

  function installInputControls(canvas, onKeyTap) {
    window.addEventListener('keydown', function (e) {
      var k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].indexOf(k) >= 0) e.preventDefault();
      if (!keys[k] && onKeyTap) onKeyTap(k, e);
      keys[k] = true;
      SW.startAudioOnGesture();
    });
    window.addEventListener('keyup', function (e) { keys[e.key.toLowerCase()] = false; });
    window.addEventListener('blur', function () { keys = {}; mouse.active = false; });

    function toGameCoords(e) {
      var rect = canvas.getBoundingClientRect();
      return { x: (e.clientX - rect.left) / rect.width * 1280,
               y: (e.clientY - rect.top) / rect.height * 800 };
    }
    canvas.addEventListener('mousemove', function (e) {
      var p = toGameCoords(e);
      mouse.x = p.x; mouse.y = p.y; mouse.active = true;
    });
    canvas.addEventListener('mousedown', function (e) {
      var p = toGameCoords(e);
      mouse.x = p.x; mouse.y = p.y; mouse.down = true; mouse.clicked = true;
      SW.startAudioOnGesture();
    });
    window.addEventListener('mouseup', function () { mouse.down = false; });
    canvas.addEventListener('mouseleave', function () { mouse.active = false; });
  }
  SW.installInputControls = installInputControls;

  /* Axes in -1..1. Keyboard wins; otherwise the mouse position steers:
     right of centre banks right, above centre climbs. */
  function readFlightInput() {
    var bank = 0, pitch = 0;
    if (keys['a'] || keys['arrowleft']) bank -= 1;
    if (keys['d'] || keys['arrowright']) bank += 1;
    if (keys['arrowup']) pitch += 1;
    if (keys['arrowdown']) pitch -= 1;
    if (bank === 0 && mouse.active && mouse.down) {
      bank = SW.clamp((mouse.x - 640) / 330, -1, 1);
    }
    if (pitch === 0 && mouse.active && mouse.down) {
      pitch = SW.clamp((400 - mouse.y) / 260, -1, 1);
    }
    return {
      bankAxis: bank, pitchAxis: pitch,
      throttleUp: !!keys['w'], throttleDown: !!keys['s'],
      dropCargo: !!keys[' ']
    };
  }
  SW.readFlightInput = readFlightInput;

  function consumeMouseClick() {
    if (!mouse.clicked) return null;
    mouse.clicked = false;
    return { x: mouse.x, y: mouse.y };
  }
  SW.consumeMouseClick = consumeMouseClick;
  SW.mousePosition = function () { return mouse; };
  SW.keyHeld = function (k) { return !!keys[k]; };

})(window.SW);
