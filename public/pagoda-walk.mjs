import { PAGODA, PAGODA_SPEED } from './outdoor-rituals.mjs';

const fullCircle = 2 * Math.PI;
const startCount = 24;
const followerLimit = 2.6;
const minimumGap = 1.15;

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const wrap = (angle) => ((angle % fullCircle) + fullCircle) % fullCircle;
const shortAngle = (angle) => wrap(angle + Math.PI) - Math.PI;
const ringAngle = ({ x, z }) => Math.atan2(PAGODA.x - x, z - PAGODA.z);

export function pagodaPosition(angle) {
  return { x: PAGODA.x - Math.sin(angle) * PAGODA.radius, z: PAGODA.z + Math.cos(angle) * PAGODA.radius };
}

export function pagodaStarts(player, peers) {
  const points = Array.from({ length: startCount }, (_, index) => {
    const angle = index * fullCircle / startCount;
    return { ...pagodaPosition(angle), orbitAngle: angle };
  }).sort((a, b) => distance(a, player) - distance(b, player));
  const free = (point) => peers.every((peer) => distance(point, peer) >= 1.8);
  return [...points.filter(free), ...points.filter((point) => !free(point))];
}

export function pagodaBowAmount(elapsed) {
  const ratio = clamp((elapsed - 600) / (1980 - 600), 0, 1);
  return Math.sin(Math.PI * ratio) ** 2;
}

export function createPagodaTraffic() {
  const motion = new Map();
  function update(peers, now) {
    const present = new Set(peers.map(({ id }) => id));
    for (const id of motion.keys()) if (!present.has(id)) motion.delete(id);
    for (const peer of peers) {
      const previous = motion.get(peer.id);
      const angle = ringAngle(peer);
      const nearRing = Math.abs(distance(peer, PAGODA) - PAGODA.radius) <= PAGODA.width / 2;
      const elapsed = previous ? now - previous.sampledAt : Infinity;
      if (previous && distance(peer, previous) < .008 && elapsed < 1500 && nearRing) continue;
      const moving = peer.action === 'walk' && nearRing && previous?.nearRing && elapsed <= 1500
        && shortAngle(angle - previous.angle) > .002 && Math.abs(shortAngle(peer.angle - (-angle - Math.PI / 2))) < .7;
      motion.set(peer.id, { ...peer, angle, nearRing, sampledAt: now, walkingAt: moving ? now : previous?.walkingAt });
    }
  }
  function walkers(now) {
    return [...motion.values()].filter((entry) => entry.nearRing && now - (entry.walkingAt ?? -Infinity) <= 1450);
  }
  return {
    update,
    hasWalkers(now) { return walkers(now).length > 0; },
    speed(angle, now) {
      const ahead = walkers(now).map((peer) => wrap(peer.angle - angle) * PAGODA.radius);
      const gap = Math.min(followerLimit, ...ahead);
      return PAGODA_SPEED * clamp((gap - minimumGap) / (followerLimit - minimumGap), 0, 1);
    },
  };
}
