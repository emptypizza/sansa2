const UPDATE_INTERVAL = 90;

export function connectPresence({ id, room, instance, region, onPeers, onStatus, onOccupancy, onSeatRejected }) {
  const query = new URLSearchParams({ id });
  if (room !== undefined) query.set('room', room);
  if (instance !== undefined) query.set('instance', instance);
  if (region !== undefined) query.set('region', region);

  const stream = new EventSource(`/api/presence?${query}`);
  let token = null;
  let latestPlayer = null;
  let pending = false;
  let timer;
  let activeRequest;
  let closed = false;
  let status;

  function setStatus(next) {
    if (status === next) return;
    status = next;
    onStatus?.(next);
  }

  function scheduleUpdate(delay = UPDATE_INTERVAL) {
    if (!token || !pending || timer || activeRequest) return;
    timer = setTimeout(sendUpdate, delay);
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
    setStatus('offline');
  });

  return {
    send({ x, z, angle = 0, action = 'idle', seat = null }) {
      if (closed) return;
      if (latestPlayer?.x === x && latestPlayer.z === z &&
          latestPlayer.angle === angle && latestPlayer.action === action && latestPlayer.seat === seat) return;
      latestPlayer = { x, z, angle, action, seat };
      pending = true;
      scheduleUpdate();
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
