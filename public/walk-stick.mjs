const DEAD_ZONE = 8;
const MAX_THROW = 48;

export function createWalkStick({ canvas, pad, canWalk, onTap, onOrbit, onZoom }) {
  const touches = new Map();
  const input = { x: 0, z: 0, strength: 0 };
  let pinch;

  function clearStick() {
    input.x = input.z = input.strength = 0;
    pad.hidden = true;
    pad.style.setProperty('--stick-x', '0px');
    pad.style.setProperty('--stick-z', '0px');
  }

  function assign(touch, role) {
    touch.role = role;
    touch.startX = touch.x;
    touch.startY = touch.y;
    touch.committed = false;
    if (role === 'walk') {
      pad.style.left = touch.x + 'px';
      pad.style.top = touch.y + 'px';
      pad.hidden = false;
    }
  }

  function gap(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  function pair(first, next) {
    // Once a thumb has started walking, the opposite thumb can look around.
    // A pair placed together before that commitment always gets a pinch.
    if (first.role === 'walk' && first.committed && !next.left && canWalk()) {
      assign(next, 'look');
    } else if (first.role === 'look' && first.committed && next.left && canWalk()) {
      assign(next, 'walk');
    } else {
      clearStick();
      first.role = next.role = 'pinch';
      pinch = { a: first, b: next, distance: gap(first, next) };
    }
  }

  function moveStick(touch, dx, dy, length) {
    const radius = Math.min(length, MAX_THROW);
    const x = length ? dx / length : 0;
    const z = length ? dy / length : 0;
    pad.style.setProperty('--stick-x', x * radius + 'px');
    pad.style.setProperty('--stick-z', z * radius + 'px');
    input.strength = Math.max(0, (radius - DEAD_ZONE) / (MAX_THROW - DEAD_ZONE));
    input.x = input.strength ? x : 0;
    input.z = input.strength ? z : 0;
    if (input.strength) touch.committed = true;
  }

  canvas.addEventListener('pointerdown', event => {
    if (event.pointerType !== 'touch' || touches.has(event.pointerId)) return;
    event.preventDefault();
    const bounds = canvas.getBoundingClientRect();
    const touch = {
      id: event.pointerId, x: event.clientX, y: event.clientY,
      left: event.clientX < bounds.left + bounds.width / 2,
      mayTap: touches.size === 0, role: 'waiting',
    };
    if (touches.size) {
      for (const held of touches.values()) held.mayTap = false;
    }
    touches.set(touch.id, touch);
    canvas.setPointerCapture(touch.id);
    if (touches.size === 1) assign(touch, touch.left && canWalk() ? 'walk' : 'look');
    else if (touches.size === 2) pair(touches.values().next().value, touch);
  });

  canvas.addEventListener('pointermove', event => {
    const touch = touches.get(event.pointerId);
    if (!touch || event.pointerType !== 'touch') return;
    event.preventDefault();
    const previousX = touch.x, previousY = touch.y;
    touch.x = event.clientX;
    touch.y = event.clientY;
    if (touch.role === 'waiting') return;
    if (touch.role === 'pinch') {
      const distance = gap(pinch.a, pinch.b);
      const delta = pinch.distance - distance;
      pinch.distance = distance;
      if (delta) onZoom(delta * 5);
      return;
    }
    const dx = touch.x - touch.startX, dy = touch.y - touch.startY;
    const length = Math.hypot(dx, dy);
    if (touch.role === 'walk') {
      if (canWalk()) moveStick(touch, dx, dy, length);
      else {
        clearStick();
        touch.mayTap = false;
        assign(touch, 'look');
      }
      return;
    }
    if (touch.committed) onOrbit(touch.x - previousX, touch.y - previousY);
    else if (length > DEAD_ZONE) {
      touch.committed = true;
      onOrbit(dx, dy);
    }
  });

  function end(event) {
    const touch = touches.get(event.pointerId);
    if (!touch) return;
    touches.delete(touch.id);
    if (touch.role === 'walk') clearStick();
    if (touch.role === 'pinch') {
      const survivor = pinch.a === touch ? pinch.b : pinch.a;
      pinch = undefined;
      // Restart the surviving finger at its current point, without a tap
      // or a sudden camera delta when the other pinch finger is lifted.
      assign(survivor, 'look');
    }
    if (touch.role !== 'waiting' && touches.size >= 2) {
      const remaining = [...touches.values()];
      const next = remaining.find(point => point.role === 'waiting');
      if (next) pair(remaining.find(point => point.role !== 'waiting'), next);
    }
    if (event.type === 'pointerup' && touch.mayTap && !touch.committed &&
        Math.hypot(event.clientX - touch.startX, event.clientY - touch.startY) <= DEAD_ZONE) {
      onTap(event.clientX, event.clientY);
    }
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(type, end);

  function reset() {
    const ids = [...touches.keys()];
    touches.clear();
    pinch = undefined;
    clearStick();
    for (const id of ids) if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
  }
  clearStick();
  return { input, reset };
}
