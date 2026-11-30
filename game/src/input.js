// Tidehollow — keyboard + mouse input. One shared object, polled each frame.
export const input = {
  keys: new Set(),
  mouseX: 0,
  mouseY: 0,
  mouseDown: false,
  clicked: false, // consumed by the game loop each frame
  pressed: new Set(), // keys pressed since last frame (edge-triggered)
};

export function initInput(canvas) {
  const code = (e) => e.code;
  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (!e.repeat) input.pressed.add(code(e));
    input.keys.add(code(e));
  });
  window.addEventListener('keyup', (e) => input.keys.delete(code(e)));
  window.addEventListener('blur', () => { input.keys.clear(); input.mouseDown = false; });
  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouseX = (e.clientX - r.left) * (canvas.width / r.width);
    input.mouseY = (e.clientY - r.top) * (canvas.height / r.height);
  });
  canvas.addEventListener('mousedown', (e) => {
    if (e.button === 0) { input.mouseDown = true; input.clicked = true; }
  });
  window.addEventListener('mouseup', () => { input.mouseDown = false; });
}

export function endFrameInput() {
  input.pressed.clear();
  input.clicked = false;
}

export function keyDown(...codes) {
  return codes.some((c) => input.keys.has(c));
}

export function keyPressed(...codes) {
  return codes.some((c) => input.pressed.has(c));
}
