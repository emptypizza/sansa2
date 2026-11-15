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

function sendEvent(response, event, data) {
  if (response.destroyed) return;
  if (response.writableLength > 256 * 1024) {
    response.destroy();
    return;
  }
  response.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

function occupancy() {
  return [...channels.values()].map(({ room, region, instance, clients }) => ({
    room, region, instance, count: clients.size,
  }));
}

function broadcastOccupancy() {
  const entries = occupancy();
  for (const { response } of connections.values()) {
    sendEvent(response, 'occupancy', entries);
  }
}

function broadcastPeers(channel) {
  const peers = [...channel.clients].flatMap(({ player }) => player ? [player] : []);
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

function startPresence(response, params) {
  const id = params.get('id');
  const room = getChannelLabel(params, 'room', 'main');
  const region = getChannelLabel(params, 'region', 'auto');
  const instanceLabel = getChannelLabel(params, 'instance', '1');
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id ?? '') || !room || !region || !instanceLabel) {
    response.writeHead(400).end();
    return;
  }

  const instance = /^(0|[1-9]\d{0,8})$/.test(instanceLabel) ? Number(instanceLabel) : instanceLabel;
  if (room === 'maru' && (!Number.isInteger(instance) || instance >= CHANNEL_COUNT)) {
    response.writeHead(400).end();
    return;
  }
  const key = JSON.stringify([region, room, instance]);
  const channel = channels.get(key) ?? { room, region, instance, clients: new Set() };
  response.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    'X-Accel-Buffering': 'no',
  });
  if (channel.clients.size >= CHANNEL_LIMIT) {
    sendEvent(response, 'capacity', { limit: CHANNEL_LIMIT });
    response.end();
    return;
  }
  const token = randomUUID();
  const connection = { id, channel, response, player: null };
  channels.set(key, channel);
  connections.set(token, connection);
  channel.clients.add(connection);

  response.on('close', () => {
    connections.delete(token);
    channel.clients.delete(connection);
    if (channel.clients.size) {
      schedulePeers(channel);
    } else {
      clearTimeout(channel.broadcastTimer);
      channels.delete(key);
    }
    broadcastOccupancy();
  });

  response.write('retry: 1500\n\n');
  sendEvent(response, 'session', { token });
  broadcastOccupancy();
  schedulePeers(channel);
}

async function updatePresence(request, response) {
  const token = request.headers.authorization?.match(/^Bearer ([a-z0-9-]+)$/i)?.[1];
  const connection = connections.get(token);
  if (!connection) {
    response.writeHead(401).end();
    return;
  }

  let body = '';
  request.setEncoding('utf8');
  for await (const chunk of request) {
    body += chunk;
    if (body.length > 1024) {
      response.writeHead(413).end();
      return;
    }
  }

  let state;
  try {
    state = JSON.parse(body);
  } catch {
    response.writeHead(400).end();
    return;
  }
  const { x, z, angle = 0, action = 'idle', seat = null } = state ?? {};
  const validCoordinate = (value) => Number.isFinite(value) && Math.abs(value) <= 10_000;
  if (![x, z].every(validCoordinate) || !Number.isFinite(angle) ||
      typeof action !== 'string' || !/^[A-Za-z][A-Za-z0-9_-]{0,39}$/.test(action) ||
      (seat !== null && (!Number.isInteger(seat) || !CUSHIONS[seat]))) {
    response.writeHead(400).end();
    return;
  }

  if (!connections.has(token)) {
    response.writeHead(401).end();
    return;
  }

  const taken = seat !== null && [...connection.channel.clients].some((other) => other !== connection && other.player?.seat === seat);
  connection.player = { id: connection.id, x, z, angle, action, seat: taken ? (connection.player?.seat ?? null) : seat };
  schedulePeers(connection.channel);
  if (taken) {
    response.writeHead(409, { 'Content-Type': 'application/json; charset=utf-8' }).end(JSON.stringify({ seat }));
    return;
  }
  response.writeHead(204).end();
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
  for (const { response } of connections.values()) {
    if (!response.destroyed) response.write(': heartbeat\n\n');
  }
}, 15_000).unref();

const port = Number(process.env.PORT ?? 4173);
const host = process.env.HOST ?? '0.0.0.0';
server.listen(port, host, () => {
  console.log(`Sansa is listening on http://localhost:${server.address().port}`);
});
