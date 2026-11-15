import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CHANNEL_COUNT, CHANNEL_LIMIT, CUSHIONS } from './public/hall-layout.mjs';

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
const coffeeKinds = ['regular', 'decaf'];
const coffeePrice = 25;
const cafePickup = { x: 14.03, z: 15.82 };
const bowDuration = 2600;
const bowTimingTolerance = 200;
const idleRetention = 2 * 60 * 60 * 1000;

function sendEvent(response, event, data) {
  if (response.destroyed) return;
  if (response.writableLength > 256 * 1024) {
    response.destroy();
    return;
  }
  response.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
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
  const peers = [...channel.clients].flatMap(({ player, visitor }) =>
    player ? [{ ...player, coffeeHeld: visitor.held }] : []);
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

function disconnect(connection) {
  if (!connections.delete(connection.token)) return;
  const { channel, visitor } = connection;
  channel.clients.delete(connection);
  if (visitor.connection === connection) {
    visitor.connection = null;
    visitor.disconnectedAt = Date.now();
  }
  if (channel.clients.size) {
    schedulePeers(channel);
  } else {
    clearTimeout(channel.broadcastTimer);
    channel.broadcastTimer = null;
    if (coffeeKinds.some((kind) => channel.cups[kind].size)) {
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
  const key = JSON.stringify([region, room, instance]);
  const channel = channels.get(key) ?? {
    key, room, region, instance, clients: new Set(), cups: { regular: new Map(), decaf: new Map() },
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
  const connection = { token, id, channel, visitor, response, player: null, reportedBows: null, bowRun: null };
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
    const possible = Math.floor((now - run.started + bowTimingTolerance) / bowDuration) - run.earned;
    if (earned <= possible) {
      connection.reportedBows = reported;
      run.earned += earned;
      connection.visitor.bows += earned;
      sendCafe(connection);
    }
  }

  const cushion = CUSHIONS[player.seat];
  const onCushion = player.action === 'bow' && cushion &&
    Math.hypot(player.x - cushion.x, player.z - cushion.z) <= 0.5;
  if (onCushion && run?.seat === player.seat) return;

  // Rebaseline on a new run so time offline or outside a cushion never earns credit.
  if (reported !== undefined) connection.reportedBows = Math.max(connection.reportedBows ?? 0, reported);
  connection.bowRun = onCushion ? { seat: player.seat, started: now, earned: 0 } : null;
}

async function updatePresence(request, response) {
  const connection = authorizedConnection(request);
  if (!connection) {
    response.writeHead(401).end();
    return;
  }
  const state = await readJSON(request, response);
  if (!state) return;
  const { x, z, angle = 0, action = 'idle', seat = null, bows } = state;
  const validCoordinate = (value) => Number.isFinite(value) && Math.abs(value) <= 10_000;
  if (![x, z].every(validCoordinate) || !Number.isFinite(angle) ||
      typeof action !== 'string' || !/^[A-Za-z][A-Za-z0-9_-]{0,39}$/.test(action) ||
      (bows !== undefined && (!Number.isSafeInteger(bows) || bows < 0)) ||
      (seat !== null && (!Number.isInteger(seat) || !CUSHIONS[seat]))) {
    response.writeHead(400).end();
    return;
  }

  if (!connections.has(connection.token)) {
    response.writeHead(401).end();
    return;
  }

  const taken = seat !== null && [...connection.channel.clients].some((other) => other !== connection && other.player?.seat === seat);
  connection.player = { id: connection.id, x, z, angle, action, seat: taken ? (connection.player?.seat ?? null) : seat };
  accountForBows(connection, connection.player, taken ? undefined : bows, performance.now());
  schedulePeers(connection.channel);
  if (taken) {
    response.writeHead(409, { 'Content-Type': 'application/json; charset=utf-8' }).end(JSON.stringify({ seat }));
    return;
  }
  response.writeHead(204).end();
}

function cafeReply(response, status, connection, error) {
  const payload = {};
  if (connection) payload.coffee = cafeState(connection);
  if (error) payload.error = error;
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  }).end(JSON.stringify(payload));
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
  response.writeHead(200, {
    'Content-Type': mediaTypes[extname(file).toLowerCase()] ?? 'application/octet-stream',
    'Content-Length': metadata.size,
    'Cache-Control': 'no-cache',
    'X-Content-Type-Options': 'nosniff',
  });
  if (request.method === 'HEAD') {
    response.end();
    return;
  }
  const stream = createReadStream(file);
  stream.on('error', () => response.destroy());
  response.on('close', () => stream.destroy());
  stream.pipe(response);
}

const server = createServer(async (request, response) => {
  try {
    const { pathname, searchParams } = new URL(request.url, 'http://localhost');
    if (pathname === '/api/presence' && request.method === 'GET') {
      startPresence(response, searchParams);
    } else if (pathname === '/api/presence' && request.method === 'POST') {
      await updatePresence(request, response);
    } else if (pathname === '/api/cafe' && request.method === 'POST') {
      await updateCafe(request, response);
    } else if (pathname === '/api/occupancy' && request.method === 'GET') {
      response.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      }).end(JSON.stringify(occupancy()));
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
  const cutoff = Date.now() - idleRetention;
  for (const [key, visitor] of visitors) {
    if (visitor.disconnectedAt !== null && visitor.disconnectedAt <= cutoff) visitors.delete(key);
  }
  for (const [key, channel] of channels) {
    if (channel.disconnectedAt !== null && channel.disconnectedAt <= cutoff) channels.delete(key);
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
