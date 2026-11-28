const UPDATE_INTERVAL = 90;
const resume = Array.from(crypto.getRandomValues(new Uint8Array(16)), (value) => value.toString(16).padStart(2, '0')).join('');

export function connectPresence({ id, room, instance, region, onPeers, onStatus, onOccupancy, onSeatRejected, onSeatAccepted, onCafe, onWork, onIncense, onBell }) {
  const query = new URLSearchParams({ id, resume });
  if (room !== undefined) query.set('room', room);
  if (instance !== undefined) query.set('instance', instance);
  if (region !== undefined) query.set('region', region);

  const stream = new EventSource(`/api/presence?${query}`);
  let token = null;
  let latestPlayer = null;
  let pending = false;
  let timer;
  let activeRequest;
  let activeUpdate;
  let closed = false;
  let status;

  function setStatus(next) {
    if (status === next) return;
    status = next;
    onStatus?.(next);
  }

  function scheduleUpdate(delay = UPDATE_INTERVAL) {
    if (!token || !pending || timer || activeRequest) return;
    timer = setTimeout(startUpdate, delay);
  }

  function startUpdate() {
    const update = sendUpdate();
    activeUpdate = update;
    update.finally(() => { if (activeUpdate === update) activeUpdate = undefined; });
    return update;
  }

  async function sendUpdate() {
    timer = undefined;
    if (!token || !pending) return;
    const session = token;
    const abort = new AbortController();
    activeRequest = abort;
    pending = false;
    const player = latestPlayer;
    let delay = UPDATE_INTERVAL;

    try {
      const response = await fetch('/api/presence', {
        method: 'POST',
        headers: { Authorization: `Bearer ${session}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(player),
        signal: abort.signal,
      });
      if (response.status === 409 && session === token && player.seat === latestPlayer?.seat) {
        const data = await response.json();
        if (data.seat === latestPlayer?.seat) onSeatRejected?.(data.seat);
      } else if (response.status === 204 && session === token && player.seat !== null && player.seat === latestPlayer?.seat) {
        onSeatAccepted?.(player.seat);
      } else if (response.status >= 500 && session === token) {
        pending = true;
        delay = 500;
      }
    } catch {
      if (!closed && session === token) {
        pending = true;
        delay = 500;
      }
    } finally {
      activeRequest = undefined;
      scheduleUpdate(delay);
    }
  }

  async function command(path, data, update, stateKey = path) {
    const session = token;
    if (!session || closed) return { error: 'offline' };
    try {
      const response = await fetch(`/api/${path}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${session}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
        signal: AbortSignal.timeout(8000),
      });
      const result = await response.json();
      if (closed || token !== session) return { error: 'offline' };
      if (result[stateKey]) update?.(result[stateKey]);
      return result;
    } catch { return { error: 'offline' }; }
  }

  setStatus('connecting');
  stream.addEventListener('session', ({ data }) => {
    token = JSON.parse(data).token;
    pending = Boolean(latestPlayer);
    setStatus('online');
    scheduleUpdate(0);
  });
  stream.addEventListener('peers', ({ data }) => {
    onPeers?.(JSON.parse(data).filter((peer) => peer.id !== String(id)));
  });
  stream.addEventListener('occupancy', ({ data }) => {
    onOccupancy?.(JSON.parse(data));
  });
  stream.addEventListener('cafe', ({ data }) => { onCafe?.(JSON.parse(data)); });
  stream.addEventListener('work', ({ data }) => { onWork?.(JSON.parse(data)); });
  stream.addEventListener('incense', ({ data }) => { onIncense?.(JSON.parse(data)); });
  stream.addEventListener('bell', ({ data }) => { onBell?.(JSON.parse(data)); });
  stream.addEventListener('capacity', ({ data }) => {
    stream.close();
    onOccupancy?.([{ room, region, instance, count: JSON.parse(data).limit }]);
    setStatus('full');
  });
  stream.addEventListener('error', () => {
    token = null;
    activeRequest?.abort();
    onPeers?.([]);
    onOccupancy?.([]);
    onCafe?.(undefined);
    onWork?.(undefined);
    onIncense?.(undefined);
    setStatus('offline');
  });

  return {
    send({ x, z, angle = 0, action = 'idle', seat = null, bows = 0, jumpHeight = 0 }) {
      if (closed) return;
      if (latestPlayer?.x === x && latestPlayer.z === z &&
          latestPlayer.angle === angle && latestPlayer.action === action && latestPlayer.seat === seat &&
          latestPlayer.bows === bows && latestPlayer.jumpHeight === jumpHeight) return;
      latestPlayer = { x, z, angle, action, seat, bows, jumpHeight };
      pending = true;
      scheduleUpdate();
    },
    coffee(action, kind) { return command('cafe', { action, kind }, onCafe, 'coffee'); },
    work(action) { return command('work', { action }, onWork); },
    incense(action) { return command('incense', { action }); },
    async ringBell() {
      if (activeUpdate) await activeUpdate;
      if (timer) { clearTimeout(timer); timer = undefined; }
      if (pending) await startUpdate();
      return command('bell', { action: 'ring' });
    },
    close() {
      if (closed) return;
      closed = true;
      token = null;
      clearTimeout(timer);
      activeRequest?.abort();
      stream.close();
    },
  };
}
