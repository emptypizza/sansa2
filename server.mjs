import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BOW_ACTION_DURATION, BOW_CYCLE_DURATION, BOW_REST_DURATION, CHANNEL_COUNT, CHANNEL_LIMIT, CUSHIONS,
  INCENSE_APPROACH, INCENSE_BURN_DURATION, INCENSE_HOLD_END, INCENSE_HOLD_START, INCENSE_PLANT_DELAY,
  INCENSE_SEQUENCE_DURATION,
} from './public/hall-layout.mjs';
import { prayerWindow } from './public/prayer-schedule.mjs';
import { WORK_DROP, WORK_GOAL, WORK_HAT, WORK_PICKUP, WORK_REACH } from './public/work-layout.mjs';
import { BELL_APPROACH, BELL_COOLDOWN, BELL_IMPACT_DELAY, BELL_REACH } from './public/outdoor-rituals.mjs';
import { pondSeatById } from './public/pond-layout.mjs';

const publicDirectory = fileURLToPath(new URL('./public', import.meta.url));
const mediaTypes = {
  '.css': 'text/css; charset=utf-8',
  '.glb': 'model/gltf-binary',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.wav': 'audio/wav',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};

const channels = new Map();
const connections = new Map();
const visitors = new Map();
const roofProgress = new Map();
const bellStrikes = new Map();
const workStations = new Map([
  ['gear', WORK_HAT], ['pickup', WORK_PICKUP], ['deliver', WORK_DROP], ['return', WORK_HAT],
]);
const coffeeKinds = ['regular', 'decaf'];
const coffeePrice = 25;
const cafePickup = { x: 14.03, z: 15.82 };
const bowTimingTolerance = 200;
const incenseArrivalLease = 30_000;
const incenseRitualLease = INCENSE_SEQUENCE_DURATION + 8_000;
const incenseApproachRadius = 0.25;
const incenseClearDistance = 0.45;
const idleRetention = 2 * 60 * 60 * 1000;

function sendEvent(response, event, data) {
  if (response.destroyed) return;
  if (response.writableLength > 256 * 1024) {
    response.destroy();
    return;
  }
  response.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

function sendJSON(response, status, data) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  }).end(JSON.stringify(data));
}

function occupancy() {
  return [...channels.values()].filter(({ clients }) => clients.size)
    .map(({ room, region, instance, clients }) => ({ room, region, instance, count: clients.size }));
}

function broadcastOccupancy() {
  const entries = occupancy();
  for (const { response } of connections.values()) {
    sendEvent(response, 'occupancy', entries);
  }
}

function broadcastPeers(channel) {
  const now = Date.now();
  const peers = [];
  for (const client of channel.clients) {
    if (!client.player) continue;
    const incenseStartedAt = client.incense?.activeSince ?? null;
    const incenseElapsed = incenseStartedAt === null ? -1 : Math.max(0, now - incenseStartedAt);
    peers.push({
      ...client.player,
      coffeeHeld: client.visitor.held,
      workwear: client.workwear,
      tileHeld: channel.tileCarrier === client,
      incenseHeld: incenseElapsed >= INCENSE_HOLD_START && incenseElapsed < INCENSE_HOLD_END,
      incensePhase: incenseElapsed < 0 ? null : Math.min(1, incenseElapsed / INCENSE_SEQUENCE_DURATION),
      incenseStartedAt,
    });
  }
  for (const { response } of channel.clients) {
    sendEvent(response, 'peers', peers);
  }
}

function schedulePeers(channel) {
  if (channel.broadcastTimer) return;
  channel.broadcastTimer = setTimeout(() => {
    channel.broadcastTimer = null;
    broadcastPeers(channel);
  }, 80);
}

function getChannelLabel(params, field, fallback) {
  const label = params.get(field) ?? fallback;
  if (!label.trim() || label.length > 64 || /[\u0000-\u001f\u007f]/.test(label)) return null;
  return label.trim();
}

function channelKey(region, room, instance) {
  return JSON.stringify([region, room, instance]);
}

function cafeState({ channel, visitor }) {
  const shared = {};
  const available = {};
  for (const kind of coffeeKinds) {
    const cups = channel.cups[kind];
    shared[kind] = [...cups.values()].reduce((total, count) => total + count, 0);
    available[kind] = shared[kind] - (cups.get(visitor.key) ?? 0);
  }
  return { bows: visitor.bows, shared, available, held: visitor.held, brewed: visitor.brewed };
}

function sendCafe(connection) {
  sendEvent(connection.response, 'cafe', cafeState(connection));
}

function bellState(channel, now = Date.now(), ring = null) {
  const lastRungAt = bellStrikes.get(channel.key) ?? null;
  return { now, lastRungAt, readyAt: lastRungAt === null ? null : lastRungAt + BELL_COOLDOWN, ring };
}

function hasCafeCups(channel) {
  return coffeeKinds.some((kind) => channel.cups[kind].size);
}

function ownIncense(connection) {
  return connection.channel.burningIncense.find(({ owner }) => owner === connection.visitor.key);
}

function incenseState(connection) {
  const { channel, incense } = connection;
  return {
    phase: incense?.phase ?? 'idle',
    ahead: Math.max(0, channel.incenseQueue.indexOf(connection)),
    activeSince: incense?.activeSince ?? null,
    expiresAt: incense?.expiresAt ?? null,
    ownBurningUntil: ownIncense(connection)?.expiresAt ?? null,
    burning: channel.burningIncense.map(({ id, startedAt, expiresAt, slot }) => ({ id, startedAt, expiresAt, slot })),
  };
}

function sendIncense(connection) {
  sendEvent(connection.response, 'incense', incenseState(connection));
}

function incenseInProgress(connection) {
  return connection.incense?.phase === 'offering' || connection.incense?.phase === 'clearing';
}

function leaveIncense(connection) {
  const { incenseQueue } = connection.channel;
  const position = incenseQueue.indexOf(connection);
  if (position === -1) return false;
  incenseQueue.splice(position, 1);
  connection.incense = null;
  return true;
}

function syncIncense(channel, now, changed = false) {
  const previousCount = channel.burningIncense.length;
  channel.burningIncense = channel.burningIncense.filter(({ expiresAt }) => expiresAt > now);
  if (channel.burningIncense.length !== previousCount) changed = true;

  const active = channel.incenseQueue[0];
  if (active?.incense.expiresAt <= now) {
    leaveIncense(active);
    changed = true;
  }
  const next = channel.incenseQueue[0];
  if (next?.incense.phase === 'queued') {
    next.incense = { phase: 'reserved', expiresAt: now + incenseArrivalLease };
    changed = true;
  }

  clearTimeout(channel.incenseTimer);
  const startedAt = next?.incense.activeSince;
  const visualDeadlines = startedAt === undefined ? [] :
    [INCENSE_HOLD_START, INCENSE_HOLD_END, INCENSE_SEQUENCE_DURATION]
      .map((offset) => startedAt + offset).filter((boundary) => boundary > now);
  const deadline = Math.min(next?.incense.expiresAt ?? Infinity,
    ...visualDeadlines, ...channel.burningIncense.map(({ expiresAt }) => expiresAt));
  if (Number.isFinite(deadline)) {
    channel.incenseTimer = setTimeout(() => {
      syncIncense(channel, Date.now());
      broadcastPeers(channel);
      if (!channel.clients.size && !channel.burningIncense.length && !hasCafeCups(channel)) {
        channels.delete(channel.key);
      }
    }, Math.max(1, deadline - now));
    channel.incenseTimer.unref();
  }
  if (changed) {
    for (const client of channel.clients) sendIncense(client);
    schedulePeers(channel);
  }
}

function workTarget(channel) {
  if (channel.room !== 'maru') return null;
  if ((roofProgress.get(channel.key) ?? 0) < WORK_GOAL) return channel;

  let fallback = null;
  for (let instance = 0; instance < CHANNEL_COUNT; instance++) {
    const key = channelKey(channel.region, channel.room, instance);
    if ((roofProgress.get(key) ?? 0) >= WORK_GOAL) continue;
    const target = { key, instance };
    if (channels.get(key)?.clients.size) return target;
    fallback ??= target;
  }
  return fallback;
}

function workState(connection) {
  const { channel } = connection;
  const holding = channel.tileCarrier === connection;
  const target = workTarget(channel);
  let mode = 'paused';
  if (channel.room === 'maru') {
    if (!target) mode = 'complete';
    else if (channel.tileCarrier && !holding) mode = 'waiting';
    else mode = target.key === channel.key ? 'local' : 'shared';
  }
  return {
    wearing: connection.workwear,
    holding,
    completed: roofProgress.get(channel.key) ?? 0,
    goal: WORK_GOAL,
    available: Boolean(target && !channel.tileCarrier),
    mode,
  };
}

function sendWork(connection) {
  sendEvent(connection.response, 'work', workState(connection));
}

function broadcastWork(channel) {
  for (const client of channel.clients) sendWork(client);
}

function disconnect(connection) {
  if (!connections.delete(connection.token)) return;
  const { channel, visitor } = connection;
  channel.clients.delete(connection);
  if (leaveIncense(connection)) syncIncense(channel, Date.now(), true);
  if (channel.tileCarrier === connection) {
    channel.tileCarrier = null;
    broadcastWork(channel);
  }
  if (visitor.connection === connection) {
    visitor.connection = null;
    visitor.disconnectedAt = Date.now();
  }
  if (channel.clients.size) {
    schedulePeers(channel);
  } else {
    clearTimeout(channel.broadcastTimer);
    channel.broadcastTimer = null;
    if (hasCafeCups(channel) || channel.burningIncense.length) {
      channel.disconnectedAt = Date.now();
    } else {
      channels.delete(channel.key);
    }
  }
  broadcastOccupancy();
}

function startPresence(response, params) {
  const id = params.get('id');
  const resume = params.get('resume');
  const room = getChannelLabel(params, 'room', 'main');
  const region = getChannelLabel(params, 'region', 'auto');
  const instanceLabel = getChannelLabel(params, 'instance', '1');
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id ?? '') || !room || !region || !instanceLabel ||
      (resume !== null && !/^[A-Za-z0-9_-]{20,96}$/.test(resume))) {
    response.writeHead(400).end();
    return;
  }

  const instance = /^(0|[1-9]\d{0,8})$/.test(instanceLabel) ? Number(instanceLabel) : instanceLabel;
  if (room === 'maru' && (!Number.isInteger(instance) || instance >= CHANNEL_COUNT)) {
    response.writeHead(400).end();
    return;
  }
  const key = channelKey(region, room, instance);
  const channel = channels.get(key) ?? {
    key, room, region, instance, clients: new Set(), cups: { regular: new Map(), decaf: new Map() },
    incenseQueue: [], burningIncense: [],
  };
  const token = randomUUID();
  const visitorKey = resume ? JSON.stringify([id, resume]) : token;
  const visitor = visitors.get(visitorKey) ?? { key: visitorKey, bows: 0, held: null, brewed: 0 };
  const previous = visitor.connection;
  const admittedCount = channel.clients.size - (previous?.channel === channel ? 1 : 0);
  response.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    'X-Accel-Buffering': 'no',
  });
  if (admittedCount >= CHANNEL_LIMIT) {
    sendEvent(response, 'capacity', { limit: CHANNEL_LIMIT });
    response.end();
    return;
  }
  if (previous) {
    disconnect(previous);
    previous.response.end();
  }
  const connection = {
    token, id, channel, visitor, response, player: null, reportedBows: null, bowRun: null, workwear: false, incense: null,
  };
  if (resume) visitors.set(visitorKey, visitor);
  visitor.connection = connection;
  visitor.disconnectedAt = null;
  channel.disconnectedAt = null;
  channels.set(key, channel);
  connections.set(token, connection);
  channel.clients.add(connection);

  response.on('close', () => disconnect(connection));

  response.write('retry: 1500\n\n');
  sendEvent(response, 'session', { token });
  sendCafe(connection);
  sendWork(connection);
  sendIncense(connection);
  sendEvent(response, 'bell', bellState(channel));
  broadcastOccupancy();
  schedulePeers(channel);
}

function authorizedConnection(request) {
  const token = request.headers.authorization?.match(/^Bearer ([a-z0-9-]+)$/i)?.[1];
  return connections.get(token);
}

async function readJSON(request, response) {
  let body = '';
  request.setEncoding('utf8');
  for await (const chunk of request) {
    body += chunk;
    if (body.length > 1024) {
      response.writeHead(413).end();
      return;
    }
  }

  try {
    const parsed = JSON.parse(body);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
  } catch {
    // Invalid JSON is rejected below.
  }
  response.writeHead(400).end();
}

function accountForBows(connection, player, reported, now) {
  const run = connection.bowRun;
  if (reported !== undefined && connection.reportedBows === null) {
    connection.reportedBows = reported;
  } else if (reported !== undefined && run && reported > connection.reportedBows) {
    const earned = reported - connection.reportedBows;
    const elapsed = now - run.started + bowTimingTolerance;
    const possible = 1 + Math.floor((elapsed - BOW_ACTION_DURATION) / BOW_CYCLE_DURATION) - run.earned;
    if (earned <= possible) {
      connection.reportedBows = reported;
      run.earned += earned;
      connection.visitor.bows += earned;
      connection.visitor.lastBowCompletedAt = run.started + BOW_ACTION_DURATION + (run.earned - 1) * BOW_CYCLE_DURATION;
      sendCafe(connection);
    }
  }

  const cushion = CUSHIONS[player.seat];
  const onCushion = player.action === 'bow' && cushion &&
    Math.hypot(player.x - cushion.x, player.z - cushion.z) <= 0.5;
  if (onCushion && run?.seat === player.seat) return;

  // Rebaseline on a new run so time offline or outside a cushion never earns credit.
  if (reported !== undefined) connection.reportedBows = Math.max(connection.reportedBows ?? 0, reported);
  const restUntil = (connection.visitor.lastBowCompletedAt ?? -Infinity) + BOW_REST_DURATION;
  connection.bowRun = onCushion ? { seat: player.seat, started: Math.max(now, restUntil), earned: 0 } : null;
}

async function updatePresence(request, response) {
  const connection = authorizedConnection(request);
  if (!connection) {
    response.writeHead(401).end();
    return;
  }
  const state = await readJSON(request, response);
  if (!state) return;
  const { x, z, angle = 0, action = 'idle', seat = null, bows, jumpHeight = 0 } = state;
  const pondSeat = Number.isInteger(seat) && pondSeatById(seat);
  const validCoordinate = (value) => Number.isFinite(value) && Math.abs(value) <= 10_000;
  if (![x, z].every(validCoordinate) || !Number.isFinite(angle) ||
      !Number.isFinite(jumpHeight) || jumpHeight < 0 || jumpHeight > 2 ||
      typeof action !== 'string' || !/^[A-Za-z][A-Za-z0-9_-]{0,39}$/.test(action) ||
      (bows !== undefined && (!Number.isSafeInteger(bows) || bows < 0)) ||
      (seat !== null && (!Number.isInteger(seat) || (!CUSHIONS[seat] && !pondSeat))) ||
      (pondSeat && ((action !== 'sit' && action !== 'sip-sit') || Math.hypot(x - pondSeat.x, z - pondSeat.z) > .40))) {
    response.writeHead(400).end();
    return;
  }

  if (!connections.has(connection.token)) {
    response.writeHead(401).end();
    return;
  }

  const taken = seat !== null && [...connection.channel.clients].some((other) => other !== connection && other.player?.seat === seat);
  if (taken) {
    sendJSON(response, 409, { seat });
    return;
  }
  connection.player = { id: connection.id, x, z, angle, action, seat, jumpHeight };
  accountForBows(connection, connection.player, bows, performance.now());
  schedulePeers(connection.channel);
  response.writeHead(204).end();
}

function cafeReply(response, status, connection, error) {
  const payload = {};
  if (connection) payload.coffee = cafeState(connection);
  if (error) payload.error = error;
  sendJSON(response, status, payload);
}

function cupFromOthers(cups, visitor) {
  return [...cups.keys()].find((maker) => maker !== visitor.key);
}

async function updateCafe(request, response) {
  const connection = authorizedConnection(request);
  if (!connection) return cafeReply(response, 401, null, 'unauthorized');
  const state = await readJSON(request, response);
  if (!state) return;
  if (!connections.has(connection.token)) return cafeReply(response, 401, null, 'unauthorized');

  const { action, kind } = state;
  const { channel, player, visitor } = connection;
  if (action === 'drink' || action === 'discard') {
    visitor.held = null;
    sendCafe(connection);
    schedulePeers(channel);
    return cafeReply(response, 200, connection);
  }
  if (!['brew-share', 'brew-self', 'take'].includes(action)) {
    return cafeReply(response, 400, connection, 'invalid-action');
  }
  if (kind !== undefined && !coffeeKinds.includes(kind)) {
    return cafeReply(response, 400, connection, 'invalid-kind');
  }
  if (channel.tileCarrier === connection) return cafeReply(response, 409, connection, 'holding-tile');
  if (incenseInProgress(connection)) return cafeReply(response, 409, connection, 'holding-incense');
  if (!player || Math.hypot(player.x - cafePickup.x, player.z - cafePickup.z) > 2.3) {
    return cafeReply(response, 409, connection, 'too-far');
  }
  if (action !== 'brew-share' && visitor.held) {
    return cafeReply(response, 409, connection, 'holding');
  }

  if (action === 'brew-share') {
    const cups = channel.cups[kind ?? 'regular'];
    cups.set(visitor.key, (cups.get(visitor.key) ?? 0) + 1);
    visitor.brewed++;
  } else if (action === 'brew-self') {
    if (visitor.bows < coffeePrice) return cafeReply(response, 409, connection, 'needs-bows');
    visitor.bows -= coffeePrice;
    visitor.held = kind ?? 'regular';
    visitor.brewed++;
  } else {
    const selectedKind = kind ?? coffeeKinds.find((option) => cupFromOthers(channel.cups[option], visitor));
    const cups = channel.cups[selectedKind];
    const maker = cups && cupFromOthers(cups, visitor);
    if (!maker) return cafeReply(response, 409, connection, 'empty');
    const count = cups.get(maker);
    if (count === 1) cups.delete(maker);
    else cups.set(maker, count - 1);
    visitor.held = selectedKind;
  }

  if (action !== 'brew-self') {
    for (const client of channel.clients) sendCafe(client);
  } else {
    sendCafe(connection);
  }
  schedulePeers(channel);
  return cafeReply(response, 200, connection);
}

function workReply(response, status, connection, { error, sentTo } = {}) {
  const data = {};
  if (connection) data.work = workState(connection);
  if (sentTo) data.sentTo = sentTo;
  if (error) data.error = error;
  sendJSON(response, status, data);
}

async function updateWork(request, response) {
  const connection = authorizedConnection(request);
  if (!connection) return workReply(response, 401, null, { error: 'unauthorized' });
  const state = await readJSON(request, response);
  if (!state) return;
  if (!connections.has(connection.token)) return workReply(response, 401, null, { error: 'unauthorized' });

  const { action } = state;
  const { channel, player, visitor } = connection;
  const station = workStations.get(action);
  if (!station) return workReply(response, 400, connection, { error: 'invalid-action' });
  if (channel.room !== 'maru') return workReply(response, 409, connection, { error: 'unavailable' });
  if (!player || Math.hypot(player.x - station.x, player.z - station.z) > WORK_REACH) {
    return workReply(response, 409, connection, { error: 'too-far' });
  }
  if (visitor.held && action !== 'return') {
    return workReply(response, 409, connection, { error: 'holding-coffee' });
  }
  if (incenseInProgress(connection) && action !== 'return') {
    return workReply(response, 409, connection, { error: 'holding-incense' });
  }

  const holding = channel.tileCarrier === connection;
  if (action === 'gear' || action === 'return') {
    if (action === 'return' && holding) return workReply(response, 409, connection, { error: 'has-tile' });
    if (action === 'gear' && !workTarget(channel)) return workReply(response, 409, connection, { error: 'complete' });
    connection.workwear = action === 'gear';
    sendWork(connection);
  } else if (action === 'pickup') {
    if (!connection.workwear) return workReply(response, 409, connection, { error: 'needs-gear' });
    if (holding) return workReply(response, 409, connection, { error: 'has-tile' });
    if (channel.tileCarrier) return workReply(response, 409, connection, { error: 'busy' });
    if (!workTarget(channel)) return workReply(response, 409, connection, { error: 'complete' });
    channel.tileCarrier = connection;
    broadcastWork(channel);
  } else {
    if (!holding) return workReply(response, 409, connection, { error: 'empty' });
    const target = workTarget(channel);
    channel.tileCarrier = null;
    schedulePeers(channel);
    if (!target) {
      broadcastWork(channel);
      return workReply(response, 409, connection, { error: 'complete' });
    }

    const completed = (roofProgress.get(target.key) ?? 0) + 1;
    roofProgress.set(target.key, completed);
    for (const nearby of channels.values()) {
      if (nearby.room === channel.room && nearby.region === channel.region) broadcastWork(nearby);
    }
    const sentTo = target.key !== channel.key ? { instance: target.instance, completed, goal: WORK_GOAL } : undefined;
    return workReply(response, 200, connection, { sentTo });
  }
  schedulePeers(channel);
  return workReply(response, 200, connection);
}

function incenseReply(response, status, connection, error) {
  const data = {};
  if (connection) data.incense = incenseState(connection);
  if (error) data.error = error;
  sendJSON(response, status, data);
}

async function updateIncense(request, response) {
  const connection = authorizedConnection(request);
  if (!connection) return incenseReply(response, 401, null, 'unauthorized');
  const state = await readJSON(request, response);
  if (!state) return;
  if (!connections.has(connection.token)) return incenseReply(response, 401, null, 'unauthorized');

  const { action } = state;
  const { channel, player, visitor } = connection;
  const now = Date.now();
  syncIncense(channel, now);
  const { incense } = connection;
  if (action === 'cancel') {
    if (leaveIncense(connection)) syncIncense(channel, now, true);
    return incenseReply(response, 200, connection);
  }
  if (!['join', 'offer', 'complete', 'clear'].includes(action)) {
    return incenseReply(response, 400, connection, 'invalid-action');
  }
  if (channel.room !== 'maru') return incenseReply(response, 409, connection, 'unavailable');
  if ((action === 'join' || action === 'offer') && (visitor.held || channel.tileCarrier === connection)) {
    return incenseReply(response, 409, connection, visitor.held ? 'holding-coffee' : 'holding-tile');
  }

  const distance = player ? Math.hypot(player.x - INCENSE_APPROACH.x, player.z - INCENSE_APPROACH.z) : Infinity;
  if (action === 'join') {
    if (incense) return incenseReply(response, 200, connection);
    if (ownIncense(connection)) return incenseReply(response, 409, connection, 'already-burning');
    connection.incense = { phase: 'queued' };
    channel.incenseQueue.push(connection);
  } else if (action === 'offer') {
    if (incense?.phase === 'offering') return incenseReply(response, 200, connection);
    if (incense?.phase !== 'reserved') return incenseReply(response, 409, connection, 'not-reserved');
    if (distance > incenseApproachRadius) return incenseReply(response, 409, connection, 'too-far');
    connection.incense = { phase: 'offering', activeSince: now, expiresAt: now + incenseRitualLease };
  } else if (action === 'complete') {
    if (incense?.phase === 'clearing') return incenseReply(response, 200, connection);
    if (incense?.phase !== 'offering') return incenseReply(response, 409, connection, 'not-offering');
    if (now - incense.activeSince < INCENSE_PLANT_DELAY) return incenseReply(response, 409, connection, 'not-ready');
    if (distance > incenseApproachRadius) return incenseReply(response, 409, connection, 'too-far');

    const occupiedSlots = new Set(channel.burningIncense.map(({ slot }) => slot));
    let slot = 0;
    while (occupiedSlots.has(slot)) slot++;
    channel.burningIncense.push({
      id: randomUUID(), owner: visitor.key, startedAt: now, expiresAt: now + INCENSE_BURN_DURATION, slot,
    });
    incense.phase = 'clearing';
  } else {
    if (!incense && ownIncense(connection)) return incenseReply(response, 200, connection);
    if (incense?.phase !== 'clearing') return incenseReply(response, 409, connection, 'not-clearing');
    if (now - incense.activeSince < INCENSE_SEQUENCE_DURATION) return incenseReply(response, 409, connection, 'not-ready');
    if (!player || distance < incenseClearDistance) return incenseReply(response, 409, connection, 'not-clear');
    leaveIncense(connection);
  }

  syncIncense(channel, now, true);
  return incenseReply(response, 200, connection);
}

async function ringBell(request, response) {
  const connection = authorizedConnection(request);
  if (!connection) return sendJSON(response, 401, { error: 'unauthorized' });
  const state = await readJSON(request, response);
  if (!state) return;
  if (!connections.has(connection.token)) return sendJSON(response, 401, { error: 'unauthorized' });

  const { channel, player } = connection;
  const now = Date.now();
  const bell = bellState(channel, now);
  if (state.action !== 'ring') return sendJSON(response, 400, { bell, error: 'invalid-action' });
  if (!player || Math.hypot(player.x - BELL_APPROACH.x, player.z - BELL_APPROACH.z) > BELL_REACH) {
    return sendJSON(response, 409, { bell, error: 'too-far' });
  }
  if (bell.readyAt !== null && now < bell.readyAt) {
    return sendJSON(response, 409, { bell, error: 'cooldown' });
  }

  const ring = { id: randomUUID(), at: now, impactAt: now + BELL_IMPACT_DELAY };
  bellStrikes.set(channel.key, now);
  const next = bellState(channel, now, ring);
  for (const client of channel.clients) sendEvent(client.response, 'bell', next);
  return sendJSON(response, 200, { bell: next });
}

function parseAudioRange(header, size) {
  const range = /^bytes=(\d*)-(\d*)$/i.exec(header?.trim() ?? '');
  if (!range || (!range[1] && !range[2])) return undefined;
  const [, from, to] = range;
  const start = from ? Number(from) : Math.max(0, size - Number(to));
  const end = from && to ? Math.min(Number(to), size - 1) : size - 1;
  if (start >= size || start > end) return null;
  return { start, end };
}

async function serveFile(request, response, pathname) {
  let relativePath;
  try {
    relativePath = pathname === '/' ? 'index.html' : decodeURIComponent(pathname).slice(1);
  } catch {
    response.writeHead(400).end();
    return;
  }
  const file = resolve(publicDirectory, relativePath);
  if (!file.startsWith(`${publicDirectory}${sep}`)) {
    response.writeHead(404).end();
    return;
  }
  const metadata = await stat(file).catch(() => null);
  if (!metadata?.isFile()) {
    response.writeHead(404).end('Not found');
    return;
  }
  const headers = {
    'Content-Type': mediaTypes[extname(file).toLowerCase()] ?? 'application/octet-stream',
    'Content-Length': metadata.size,
    'Cache-Control': 'no-cache',
    'X-Content-Type-Options': 'nosniff',
  };
  let range;
  if (headers['Content-Type'].startsWith('audio/')) {
    headers['Accept-Ranges'] = 'bytes';
    if (request.method === 'GET' && !request.headers['if-range']) {
      range = parseAudioRange(request.headers.range, metadata.size);
    }
    if (range === null) {
      headers['Content-Range'] = `bytes */${metadata.size}`;
      headers['Content-Length'] = 0;
      response.writeHead(416, headers).end();
      return;
    }
    if (range) {
      headers['Content-Range'] = `bytes ${range.start}-${range.end}/${metadata.size}`;
      headers['Content-Length'] = range.end - range.start + 1;
    }
  }
  response.writeHead(range ? 206 : 200, headers);
  if (request.method === 'HEAD') {
    response.end();
    return;
  }
  const stream = createReadStream(file, range);
  stream.on('error', () => response.destroy());
  response.on('close', () => stream.destroy());
  stream.pipe(response);
}

const server = createServer(async (request, response) => {
  try {
    const { pathname, searchParams } = new URL(request.url, 'http://localhost');
    if (pathname === '/runtime-mode.mjs' && (request.method === 'GET' || request.method === 'HEAD')) {
      response.writeHead(200, {
        'Content-Type': mediaTypes['.mjs'],
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      response.end(request.method === 'HEAD' ? undefined : 'export const SOLO_MODE = false;\n');
    } else if (pathname === '/api/presence' && request.method === 'GET') {
      startPresence(response, searchParams);
    } else if (pathname === '/api/presence' && request.method === 'POST') {
      await updatePresence(request, response);
    } else if (pathname === '/api/cafe' && request.method === 'POST') {
      await updateCafe(request, response);
    } else if (pathname === '/api/work' && request.method === 'POST') {
      await updateWork(request, response);
    } else if (pathname === '/api/incense' && request.method === 'POST') {
      await updateIncense(request, response);
    } else if (pathname === '/api/bell' && request.method === 'POST') {
      await ringBell(request, response);
    } else if (pathname === '/api/prayer' && request.method === 'GET') {
      sendJSON(response, 200, prayerWindow());
    } else if (pathname === '/api/occupancy' && request.method === 'GET') {
      sendJSON(response, 200, occupancy());
    } else if (request.method === 'GET' || request.method === 'HEAD') {
      await serveFile(request, response, pathname);
    } else {
      response.writeHead(405, { Allow: 'GET, HEAD' }).end();
    }
  } catch {
    if (!response.headersSent) response.writeHead(500);
    response.end();
  }
});

setInterval(() => {
  const now = Date.now();
  const cutoff = now - idleRetention;
  for (const [key, visitor] of visitors) {
    if (visitor.disconnectedAt !== null && visitor.disconnectedAt <= cutoff) visitors.delete(key);
  }
  for (const [key, channel] of channels) {
    if (channel.disconnectedAt !== null && channel.disconnectedAt <= cutoff) channels.delete(key);
  }
  for (const [key, at] of bellStrikes) {
    if (at + BELL_COOLDOWN <= now && !channels.has(key)) bellStrikes.delete(key);
  }
  for (const { response } of connections.values()) {
    if (!response.destroyed) response.write(': heartbeat\n\n');
  }
}, 15_000).unref();

const port = Number(process.env.PORT ?? 4173);
const host = process.env.HOST ?? '0.0.0.0';
server.listen(port, host, () => {
  console.log(`Sansa is listening on http://localhost:${server.address().port}`);
});
