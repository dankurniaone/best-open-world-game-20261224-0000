// Saltmere Vale: keyboard state. Held keys answer "is it down right now" for
// movement; pressed keys queue one-shot actions (talk, map, pause) that the main
// loop drains each frame so a tap is never lost between frames.

export function createInput(canvas) {
  const held = new Set();
  const pressed = new Set();

  window.addEventListener('keydown', (event) => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(event.code)) {
      event.preventDefault();
    }
    if (!event.repeat) pressed.add(event.code);
    held.add(event.code);
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => held.clear());
  canvas.addEventListener('pointerdown', () => pressed.add('Enter'));

  return {
    down: (code) => held.has(code),
    takePressed(code) {
      const was = pressed.has(code);
      if (was) pressed.delete(code);
      // Drain stale one-shots that nobody asked about this frame.
      if (pressed.size > 24) pressed.clear();
      return was;
    },
    // Movement wish as a normalized vector, WASD or arrows.
    axis() {
      let x = 0;
      let y = 0;
      if (held.has('KeyA') || held.has('ArrowLeft')) x -= 1;
      if (held.has('KeyD') || held.has('ArrowRight')) x += 1;
      if (held.has('KeyW') || held.has('ArrowUp')) y -= 1;
      if (held.has('KeyS') || held.has('ArrowDown')) y += 1;
      const mag = Math.hypot(x, y);
      if (mag > 0) { x /= mag; y /= mag; }
      return { x, y, mag: Math.min(1, mag) };
    },
  };
}
