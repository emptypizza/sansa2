// Labels share the world camera, but keep a fixed reading size in CSS pixels.
export function createWorldLabels(layer, obstructions) {
  const nodes = new Map();
  const occupied = [];
  let blocked = [];
  let layoutDirty = true;
  const invalidate = () => { layoutDirty = true; };
  const observer = new ResizeObserver(invalidate);
  for (const element of obstructions) observer.observe(element);
  window.addEventListener('resize', invalidate);
  const overlaps = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

  function begin() {
    if (layoutDirty) {
      blocked = obstructions.map(element => element.getBoundingClientRect())
        .filter(rect => rect.width && rect.height);
      layoutDirty = false;
    }
    occupied.length = 0;
    for (const item of nodes.values()) item.used = false;
  }

  function place(key, point, name, action = '', kind = '') {
    if (!point?.visible || !Number.isFinite(point.x + point.y)) return;
    let item = nodes.get(key);
    if (!item) {
      const node = document.createElement('span');
      const title = document.createElement('b');
      const detail = document.createElement('small');
      node.className = 'nameplate ' + kind;
      node.append(title, detail);
      layer.append(node);
      item = { node, title, detail };
      nodes.set(key, item);
    }
    if (item.name !== name || item.action !== action) {
      item.title.textContent = name;
      item.detail.textContent = action;
      item.detail.hidden = !action;
      item.name = name;
      item.action = action;
      item.node.hidden = false;
      item.width = item.node.offsetWidth;
      item.height = item.node.offsetHeight;
    }
    const x = Math.round(point.x);
    const y = Math.round(point.y);
    const box = { left: x - item.width / 2 - 4, right: x + item.width / 2 + 4, top: y - item.height - 5, bottom: y + 5 };
    if (box.left < 6 || box.top < 6 || box.right > innerWidth - 6 || box.bottom > innerHeight - 6 ||
        blocked.some(rect => overlaps(box, rect)) || occupied.some(rect => overlaps(box, rect))) return;
    occupied.push(box);
    item.node.hidden = false;
    item.node.style.left = x + 'px';
    item.node.style.top = y + 'px';
    item.used = true;
  }

  function end(activePeers) {
    for (const [key, item] of nodes) {
      if (item.used) continue;
      if (key !== 'self' && key !== 'target' && !activePeers.has(key)) {
        item.node.remove();
        nodes.delete(key);
      } else item.node.hidden = true;
    }
  }

  return { begin, place, end };
}
