import { createWalkStick } from './walk-stick.mjs';
import { createWorldLabels } from './world-labels.mjs';
import { createAudio } from './audio.mjs';
import { connectPresence } from './presence.mjs';
import { SOLO_MODE } from './runtime-mode.mjs';
import {
  BOW_ACTION_DURATION, BOW_CYCLE_DURATION, CHANNEL_COUNT, CHANNEL_LIMIT, CUSHIONS,
  INCENSE_APPROACH, INCENSE_EXIT, INCENSE_HOLD_END, INCENSE_HOLD_START, INCENSE_PLANT_DELAY, INCENSE_SEQUENCE_DURATION,
} from './hall-layout.mjs';
import { createPracticeVisual } from './practice.mjs';
import { createCafePanel } from './cafe-panel.mjs';
import { prayerWindow } from './prayer-schedule.mjs';
import { WORK_HAT, WORK_PICKUP, WORK_DROP } from './work-layout.mjs';
import {
  BELL_APPROACH, BELL_CENTER, BELL_COOLDOWN, BELL_EVENT_MAX_AGE, BELL_HEARING_DISTANCE, BELL_IMPACT_DELAY, BELL_REACH,
  PAGODA, PAGODA_APPROACH, PAGODA_BOW_DURATION, PAGODA_LAPS, PAGODA_REACH,
} from './outdoor-rituals.mjs';
import { createPagodaTraffic, pagodaBowAmount, pagodaPosition, pagodaStarts } from './pagoda-walk.mjs';
import { POND_BENCHES, POND_CENTER, nearPondWater, pondBenchForSeat, pondSeatById } from './pond-layout.mjs';
import { riverDistance } from './river-layout.mjs';

const icons = {
  exit: '<path d="M13 4h7v16h-7M15 12H4m0 0 4-4m-4 4 4 4"/>',
  map: '<path d="m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16M15 5v16"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  mute: '<path d="M3 9h4l5-4v14l-5-4H3zM16 9l5 6m0-6-5 6"/>',
  sound: '<path d="M3 9h4l5-4v14l-5-4H3zM16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
  settings: '<path d="M3 6h7m4 0h7M3 17h12m4 0h2"/><circle cx="12" cy="6" r="2"/><circle cx="17" cy="17" r="2"/>',
  greet: '<path d="M12 4c1-2 3-2 3 1l.5 6 2.5 3 3 3-4 4-4-2-1-5M12 4c-1-2-3-2-3 1l-.5 6L6 14l-3 3 4 4 4-2 1-5z"/>',
  bow: '<path d="M12 3a5 5 0 1 0 .01 10A5 5 0 0 0 12 3ZM8 13l-3 2-2 5h5l2-3m6-4 3 2 2 5h-5l-2-3"/>',
  jump: '<path d="M12 16V4m-5 5 5-5 5 5M5 19q7 3 14 0"/>',
  moktak: '<path d="M14 5c-2-3-5-3-8 0L4 8m14 3a8 8 0 1 1-16 0c0-5 3-6 8-5 5 1 8 3 8 5ZM3 12c3 2 8 3 12 1m-1-3 7-7"/>',
  beads: '<circle cx="12" cy="3.8" r="1.7"/><circle cx="18.7" cy="7.8" r="1.7"/><circle cx="19.2" cy="15.2" r="1.7"/><circle cx="12" cy="20" r="1.8"/><circle cx="4.8" cy="15.2" r="1.7"/><circle cx="5.3" cy="7.8" r="1.7"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  camera: '<path d="M5 7h3l2-3h4l2 3h3a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z"/><circle cx="12" cy="13" r="3.1"/>',
  temple: '<path d="M3 20h18M6 20v-8h12v8m-8 0v-5h4v5M2 11c5-.5 8-3 10-7 2 4 5 6.5 10 7M5 11h14"/>',
};

const byId = (id) => document.getElementById(id);
const canvas = byId('world');
const jumpButton = byId('jump');
const panel = byId('panel');
const panelContent = byId('panel-content');
const practice = byId('practice');
const instrument = byId('practice-object');
const entry = byId('entry');
const audio = createAudio();
const steps = ['첫 번째', '두 번째', '세 번째', '네 번째', '다섯 번째'];
const regions = ['apac', 'na', 'eu'];
const MOKTAK_CYCLE = 12000;
const MOKTAK_HITS = [
  [0, .95], [1200, .95], [2400, .94], [3600, .92], [4700, .91], [5650, .90], [6450, .84], [7100, .75],
  [7620, .65], [8020, .54], [8320, .43], [8540, .32], [8700, .23], [8820, .16], [8920, .11], [9010, .07],
];
const prayerTimeFormat = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Seoul', hourCycle: 'h23' });
const points = [
  { id: 'entrance', name: '입구', top: 88, left: 49, x: 0, z: 25 },
  { id: 'cafe', name: '커피', top: 64, left: 79, x: 11, z: 0 },
  { id: 'hall', name: '청연당', top: 35, left: 52, x: 0, z: 2.8 },
  { id: 'trail', name: '숲길', top: 50, left: 22, x: -9, z: -5 },
  { id: 'pond', name: '연못 쉼터', top: 12, left: 71, x: 10, z: -8 },
  { id: 'river', name: '강변 산책로', top: 8, left: 25, x: -12, z: -10 },
  { id: 'bamboo', name: '대나무 숲', top: 29, left: 23, x: -12, z: -7 },
  { id: 'persimmon', name: '곶감 덕장', top: 43, left: 80, x: 13, z: -3 },
  { id: 'bell', name: '범종', top: 68, left: 52, x: 7, z: 4 },
  { id: 'pagoda', name: '탑돌이', top: 72, left: 20, x: -7, z: 3 },
  { id: 'works', name: '공사 현장', top: 24, left: 79, x: 13, z: -7 },
];

function savedSettings() {
  const defaults = { ambient: 35, effects: 35, chant: 26, ambientOn: true, effectsOn: true, background: false };
  try { return { ...defaults, ...JSON.parse(localStorage.getItem('sansa-audio')) }; }
  catch { return defaults; }
}

function nickname(id) {
  const hash = [...id].reduce((value, letter) => (Math.imul(value, 31) + letter.charCodeAt(0)) >>> 0, 0);
  const first = ['고요한', '푸른', '느린', '다정한', '은은한', '조용한', '작은', '따스한', '맑은'];
  const last = ['솔잎', '발걸음', '마루', '달빛', '햇살', '바람', '구름', '이끼', '나뭇잎', '물결', '새벽'];
  return `${first[hash % first.length]} ${last[Math.floor(hash / first.length) % last.length]}`;
}

function setIcon(node, icon) {
  node.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${icons[icon]}</svg>`;
}

document.querySelectorAll('[data-icon]').forEach((node) => setIcon(node, node.dataset.icon));
const query = new URLSearchParams(location.search);
const settings = savedSettings();
const id = globalThis.crypto?.randomUUID?.() ?? `guest-${Date.now()}-${Math.random().toString(36).slice(2)}`;
const player = { id, x: 0, z: 25, angle: Math.PI, action: 'idle', seat: null, bows: 0, jumpHeight: 0 };
const WALK_SPEED = 3.4;
const JUMP_SPEED = 5.8;
const GRAVITY = 17.5;
let jump;
let instance = Math.max(0, Math.min(CHANNEL_COUNT - 1, Number.parseInt(query.get('instance'), 10) || 0));
const region = regions.includes(query.get('region')) ? query.get('region') : 'apac';
let world;
let placesInWorld = [];
let updateMapDot;
let panelOpener;
let peerList = [];
let occupancy = [];
let presence;
let connected = 'connecting';
let frame;
let last = 0;
let lastWorldFrame = 0;
let target;
let targetPlace;
let targetArrival;
let stalled = 0;
let practiceMode;
let practiceVisual;
let moktakTimer;
let moktakAuto = false;
let preparingWorld;
let sound = false;
let personalChant = false;
let totalBeads = 0;
let bowSession;
let greetUntil = 0;
let sipUntil = 0;
let approachingPondSeat = false;
let sipSeated = false;
let cafeState;
let workState;
let workPending;
let incenseState;
let incensePending;
let incenseCancelRequested = false;
let incenseRetryAt = 0;
let incenseFacingSince;
let bellReadyAt = 0;
let bellInputAt = -Infinity;
let bellAudioTimer;
let pagodaWalk;
let near;
let prayerState;
let prayerSilenced = false;
let prayerClock;
let lastPrayerSync = -Infinity;
let syncingPrayer = false;
let toastTimer;
let lastPrayCheck = 0;
let hintTimer;
const movementCodes = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight']);
const keys = new Set();
const labels = createWorldLabels(byId('labels'), [
  ...document.querySelectorAll('.hud .cluster, .hud-right > .pill, .action-area, #toast, #walk-stick, #jump'),
]);
const revealedNames = new Map();
const rejectedSeats = new Map();
let lookPointer;
const walkStick = createWalkStick({
  canvas, pad: byId('walk-stick'), canWalk: canWalkManually, onTap: tapWorld,
  onOrbit: (dx, dy) => world?.orbit(dx, dy),
  onZoom: delta => world?.zoom(delta),
});
const pagodaTraffic = createPagodaTraffic();
const bounds = () => world?.bounds ?? { minX: -14, maxX: 14, minZ: -6.07, maxZ: 36 };
const cafe = createCafePanel({
  panel, showPanel, requestCoffee, notice: status,
  soundVolume: () => sound && settings.effectsOn ? settings.effects / 100 : 0,
});

function point(id) {
  const fallback = points.find((item) => item.id === id);
  if (id === 'bell') return { ...fallback, ...BELL_APPROACH };
  return { ...fallback, ...world?.destinations?.[id] };
}

function status(message) {
  const node = byId('toast');
  node.textContent = message;
  node.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { node.hidden = true; }, 2400);
}

function refreshRooms() {
  document.querySelectorAll('[data-room-instance]').forEach((button) => {
    const item = occupancy.find((entry) => entry.room === 'maru' && entry.region === region && Number(entry.instance) === Number(button.dataset.roomInstance));
    const current = button.getAttribute('aria-current') === 'true';
    const count = item?.count ?? 0;
    button.querySelector('small').textContent = `${count} / ${CHANNEL_LIMIT}명${current ? ' · 이용 중' : ''}`;
    button.disabled = current ? connected === 'online' : count >= CHANNEL_LIMIT;
  });
  const current = occupancy.find((entry) => entry.room === 'maru' && entry.region === region && Number(entry.instance) === instance);
  const visitors = byId('show-visitors');
  if (visitors) visitors.textContent = `${current?.count ?? 0}명 함께 있는 중`;
  const indicator = byId('connection-state');
  if (indicator) indicator.textContent = { online: '연결됨', offline: '재연결 중', connecting: '연결 중', full: '정원 초과' }[connected];
}

function join() {
  presence?.close();
  peerList = [];
  revealedNames.clear();
  rejectedSeats.clear();
  workPending = undefined;
  stopPagoda();
  pagodaTraffic.update([], performance.now());
  resetBell();
  updateCafe(undefined);
  updateWork(undefined);
  resetIncense();
  occupancy = [];
  if (SOLO_MODE) {
    connected = 'solo';
    presence = undefined;
    return;
  }
  connected = 'connecting';
  const url = new URL(location.href);
  url.searchParams.set('room', 'maru');
  url.searchParams.set('instance', instance);
  url.searchParams.set('region', region);
  history.replaceState(null, '', url);
  byId('room-number').textContent = `${instance + 1}`.padStart(2, '0');
  presence = connectPresence({
    id, room: 'maru', instance, region,
    onPeers(next) { peerList = next; pagodaTraffic.update(next, performance.now()); refreshVisitors(); },
    onStatus(next) {
      connected = next;
      refreshRooms();
      if (next === 'full') status('이 서버가 가득 찼어요. 다른 서버를 골라 주세요.');
    },
    onOccupancy(next) { occupancy = next; refreshRooms(); },
    onCafe: updateCafe,
    onWork: updateWork,
    onIncense: updateIncense,
    onBell: updateBell,
    onSeatAccepted(seat) {
      if (player.seat === seat && pondSeatById(seat)) player.pondSeatView = true;
    },
    onSeatRejected(seat) {
      if (player.seat !== seat) return;
      rejectedSeats.set(seat, performance.now() + 1800);
      if (pondSeatById(seat)) {
        const bench = pondBenchForSeat(seat);
        leavePondSeat();
        approachPondBench(bench);
        return;
      }
      if (bowSession) {
        stopTravel();
        player.seat = null;
        bowSession = { phase: 'search', retryAt: 0 };
      } else {
        player.seat = null;
        player.action = 'idle';
        status('다른 순례자가 쓰고 있는 방석이에요.');
      }
    },
  });
  presence.send(player);
}

function updateCafe(next) {
  cafeState = next;
  cafe.update(next);
  const stock = Object.values(next?.shared ?? {}).reduce((total, count) => total + count, 0);
  world?.setCoffeeState?.(next?.held, stock);
  const drink = byId('drink-coffee');
  drink.hidden = !next?.held;
  drink.disabled = Boolean(sipUntil);
}

function requestCoffee(action, kind) {
  return presence?.coffee(action, kind) ?? Promise.resolve({ error: 'offline' });
}

function updateWork(next) {
  workState = next;
  player.workwear = Boolean(next?.wearing);
  player.tileHeld = Boolean(next?.holding);
  world?.setWorkState?.(next);
  const progress = byId('construction-status');
  progress.hidden = !next?.holding;
  if (next?.holding) progress.textContent = `기와 한 장 · 이 서버 ${next.completed.toLocaleString('ko-KR')} / ${next.goal.toLocaleString('ko-KR')}장`;
}

function usingIncense() {
  return Boolean(incenseState && incenseState.phase !== 'idle');
}

function updateIncense(next) {
  const wasUsingIncense = usingIncense();
  incenseState = next;
  if (wasUsingIncense && !usingIncense()) {
    stopTravel();
    incenseFacingSince = undefined;
    player.incensePhase = undefined;
    player.incenseHeld = false;
  }
  world?.setIncenseOfferings?.(next?.burning ?? []);
  const waiting = next?.phase === 'queued';
  byId('incense-queue').hidden = !waiting;
  if (waiting) {
    const message = `대기 중 · 앞에 ${next.ahead}명`;
    if (byId('incense-status').textContent !== message) byId('incense-status').textContent = message;
  }
  byId('labels').hidden = next?.phase === 'offering' || next?.phase === 'clearing';
}

function resetIncense() {
  incensePending = undefined;
  incenseCancelRequested = false;
  incenseRetryAt = 0;
  incenseFacingSince = undefined;
  updateIncense(undefined);
}

async function performIncense(action) {
  if (!presence || incensePending) return;
  const pending = { connection: presence };
  incensePending = pending;
  const result = await pending.connection.incense(action);
  if (incensePending !== pending) return;
  incensePending = undefined;
  incenseRetryAt = performance.now() + (result.error ? 220 : 100);
  if (incenseCancelRequested && action !== 'cancel') {
    performIncense('cancel');
    return;
  }
  if (action === 'cancel') incenseCancelRequested = false;
  if (pending.connection !== presence) return;
  if (result.error) {
    const messages = {
      'already-burning': '올린 향이 타고 있어요.', 'holding-coffee': '들고 있는 커피를 먼저 마셔 주세요.',
      'holding-tile': '들고 있는 기와를 먼저 내려놓으세요.', offline: '산사에 연결된 뒤 다시 시도해 주세요.',
    };
    if (action === 'join' || (action === 'cancel' && result.error === 'offline')) {
      status(messages[result.error] ?? '향로에 잠시 후 다시 와 주세요.');
    }
  } else if (action === 'clear') status('향을 올렸어요.');
}

function offerIncense() {
  if (SOLO_MODE) { showSharedFeature('incense'); return; }
  if (usingIncense() || incensePending) return;
  if ((incenseState?.ownBurningUntil ?? 0) > prayerNow()) { status('올린 향이 타고 있어요.'); return; }
  if (sipUntil || cafeState?.held) { status('들고 있는 커피를 먼저 마셔 주세요.'); return; }
  if (workState?.holding) { status('들고 있는 기와를 먼저 내려놓으세요.'); return; }
  stopPagoda();
  stopBowing();
  stopTravel();
  greetUntil = 0;
  resetMovementInput();
  player.action = 'idle';
  performIncense('join');
}

function cancelIncense() {
  if (!usingIncense() && !incensePending) return;
  incenseCancelRequested = true;
  performIncense('cancel');
}

function advanceIncense(now) {
  if (!usingIncense() || incenseCancelRequested) return;
  const ready = !incensePending && now >= incenseRetryAt;
  if (incenseState.phase === 'reserved') {
    const distance = Math.hypot(player.x - INCENSE_APPROACH.x, player.z - INCENSE_APPROACH.z);
    if (distance > .18) {
      if (!target && !routeTo(INCENSE_APPROACH)) cancelIncense();
    } else {
      player.x = INCENSE_APPROACH.x;
      player.z = INCENSE_APPROACH.z;
      player.angle = INCENSE_APPROACH.angle;
      incenseFacingSince ??= now;
      if (ready && now - incenseFacingSince >= 550) performIncense('offer');
    }
    return;
  }
  if (incenseState.activeSince === null) return;
  const elapsed = prayerNow() - incenseState.activeSince;
  if (incenseState.phase === 'offering' || elapsed <= INCENSE_SEQUENCE_DURATION + 350) {
    player.action = 'incense';
    player.angle = INCENSE_APPROACH.angle;
    player.incensePhase = Math.max(0, Math.min(1, elapsed / INCENSE_SEQUENCE_DURATION));
    player.incenseHeld = elapsed >= INCENSE_HOLD_START && elapsed < INCENSE_HOLD_END;
    if (incenseState.phase === 'offering') {
      if (ready && elapsed >= INCENSE_PLANT_DELAY) performIncense('complete');
    } else {
      const retreat = Math.max(0, Math.min(1, (elapsed - 8050) / 1200));
      player.x = INCENSE_APPROACH.x;
      player.z = INCENSE_APPROACH.z + (INCENSE_EXIT.z - INCENSE_APPROACH.z) * retreat;
    }
    return;
  }
  if (target) return;
  if (Math.hypot(player.x - INCENSE_EXIT.x, player.z - INCENSE_EXIT.z) > .18) {
    if (!routeTo(INCENSE_EXIT)) cancelIncense();
  } else if (ready) performIncense('clear');
}

function resetBell() {
  clearTimeout(bellAudioTimer);
  bellReadyAt = 0;
  bellInputAt = -Infinity;
}

function updateBell(next) {
  bellReadyAt = next.readyAt ?? 0;
  const ring = next.ring;
  if (!ring) return;
  const now = prayerNow();
  const age = Math.max(0, now - ring.at);
  if (age >= BELL_EVENT_MAX_AGE) return;
  world?.ringBell?.(age / 1000);
  clearTimeout(bellAudioTimer);
  bellAudioTimer = setTimeout(() => {
    const distance = Math.hypot(player.x - BELL_CENTER.x, player.z - BELL_CENTER.z);
    if (distance >= BELL_HEARING_DISTANCE) return;
    const indoors = Math.abs(player.x) <= 11.1 && player.z > -11.19 && player.z < 3.48;
    audio.playVillageBell(distance, indoors);
  }, Math.max(0, ring.impactAt - now));
}

function strikeBell() {
  const now = performance.now();
  if (now - bellInputAt < 650 || prayerNow() < bellReadyAt) return;
  bellInputAt = now;
  if (connected === 'online' && presence) {
    presence.send(player);
    presence.ringBell();
    return;
  }
  const at = prayerNow();
  updateBell({ readyAt: at + BELL_COOLDOWN, ring: { at, impactAt: at + BELL_IMPACT_DELAY } });
  if (SOLO_MODE) status('범종을 울렸어요. 혼자 산책 중에는 내게만 들려요.');
}

function stopPagoda() {
  if (!pagodaWalk) return;
  if (pagodaWalk.phase === 'approach') stopTravel();
  pagodaWalk = undefined;
  player.pagodaBow = undefined;
  if (player.action === 'pagoda-bow') player.action = 'idle';
}

function startPagoda(fromMap = false) {
  if (usingIncense() || workState?.holding) return;
  stopPagoda();
  stopBowing();
  closePractice();
  greetUntil = 0;
  player.action = 'idle';
  resetMovementInput();
  const outsideGate = fromMap && player.z >= PAGODA.z + 10;
  const startNear = outsideGate ? PAGODA_APPROACH : player;
  const checkpoints = outsideGate ? [{ x: -4.7, z: PAGODA.z + 9.05 }, { x: PAGODA.x, z: PAGODA.z + 8.7 }] : [];
  for (const start of pagodaStarts(startNear, peerList)) {
    const session = { phase: 'approach', angle: start.orbitAngle, end: start.orbitAngle + 2 * Math.PI * PAGODA_LAPS };
    if (routeTo(start, fromMap, () => {
      if (session !== pagodaWalk) return;
      Object.assign(player, pagodaPosition(session.angle));
      session.phase = 'opening';
      session.bowStartedAt = performance.now();
    }, checkpoints)) {
      pagodaWalk = session;
      return;
    }
  }
}

function advancePagoda(dt, now) {
  const session = pagodaWalk;
  if (!session) return;
  if (session.phase === 'approach') {
    if (!target) stopPagoda();
    return;
  }
  if (session.phase === 'circling') {
    const nextAngle = Math.min(session.end, session.angle + pagodaTraffic.speed(session.angle, now) * dt / PAGODA.radius);
    const next = pagodaPosition(nextAngle);
    const walkable = world.constrainMove?.(player, next) ?? next;
    if (Math.hypot(walkable.x - next.x, walkable.z - next.z) > .025) { stopPagoda(); return; }
    Object.assign(player, next);
    player.angle = -nextAngle - Math.PI / 2;
    player.action = nextAngle === session.angle ? 'idle' : 'walk';
    session.angle = nextAngle;
    if (session.angle >= session.end) {
      session.phase = 'closing';
      session.bowStartedAt = now;
    }
    return;
  }
  const elapsed = now - session.bowStartedAt;
  player.angle = Math.atan2(PAGODA.x - player.x, PAGODA.z - player.z);
  player.action = 'pagoda-bow';
  player.pagodaBow = pagodaBowAmount(elapsed);
  if (elapsed < PAGODA_BOW_DURATION) return;
  if (session.phase === 'closing') stopPagoda();
  else {
    session.phase = 'circling';
    player.pagodaBow = undefined;
  }
}

function workStations() {
  return [
    { ...WORK_HAT, id: 'work-gear', action: workState?.wearing ? 'return' : 'gear', label: workState?.wearing ? '안전모 반납' : '안전모 쓰기', radius: 1.12 },
    { ...WORK_PICKUP, id: 'work-pickup', action: 'pickup', label: '기와 한 장 들기', radius: 1.12 },
    { ...WORK_DROP, id: 'work-deliver', action: 'deliver', label: '기와 내려놓기', radius: .9 },
  ];
}

async function performWork(action) {
  if (!presence || workPending) return;
  const connection = presence;
  workPending = connection;
  try {
    const result = await connection.work(action);
    if (connection !== presence) return;
    if (result.error) {
      const messages = {
        'needs-gear': '안전모 선반에서 안전모를 먼저 써 주세요.', busy: '다른 방문자가 기와를 옮기고 있어요.',
        'has-tile': '손에 든 기와를 공사장에 먼저 내려놓아 주세요.', empty: '청연당 뒤에서 기와 한 장을 들어 주세요.',
        'holding-coffee': '손에 든 커피를 먼저 마셔 주세요.', 'too-far': '공사 자재나 내려놓는 곳에 더 가까이 가 주세요.',
        complete: '모든 서버에서 기와를 다 옮겼어요.', paused: '기와 옮기기를 잠시 쉬고 있어요.',
        waiting: '기와를 받을 서버를 기다리고 있어요.', offline: '산사에 연결된 뒤 다시 시도해 주세요.',
      };
      status(messages[result.error] ?? '공사 현장을 다시 확인해 주세요.');
      return;
    }
    if (result.sentTo) {
      const { instance, completed, goal } = result.sentTo;
      status(`산사 ${instance + 1}번 서버에 기와를 옮겼어요 · ${completed.toLocaleString('ko-KR')} / ${goal.toLocaleString('ko-KR')}장`);
      return;
    }
    const messages = {
      gear: '안전모를 썼어요. 옆 기와 더미에서 한 장을 들어 보세요.',
      pickup: '기와를 들었어요. 공사장 입구에서 내려놓을 수 있어요.',
      deliver: `기와를 놓았어요 · ${result.work.completed.toLocaleString('ko-KR')} / ${result.work.goal.toLocaleString('ko-KR')}장`,
      return: '안전모를 반납했어요.',
    };
    status(messages[action]);
  } finally { if (workPending === connection) workPending = undefined; }
}

function useWorkStation(station) {
  if (SOLO_MODE) { showSharedFeature('works'); return; }
  if (!workState || workPending || usingIncense()) return;
  stopPagoda();
  stopBowing();
  greetUntil = 0;
  const act = () => {
    player.angle = station.angle;
    performWork(station.action);
  };
  if (Math.hypot(player.x - station.x, player.z - station.z) <= station.radius) {
    stopTravel();
    act();
  } else routeTo(station, true, act);
}

function drinkCoffee() {
  if (jump || !cafeState?.held || sipUntil) return;
  stopPagoda();
  const connection = presence;
  sipSeated = player.action === 'sit';
  if (!sipSeated) { stopBowing(); stopTravel(); }
  sipUntil = performance.now() + 1450;
  byId('drink-coffee').disabled = true;
  setTimeout(async () => {
    if (connection !== presence) return;
    const result = await requestCoffee('drink');
    if (connection !== presence) return;
    sipUntil = 0;
    byId('drink-coffee').disabled = false;
    if (result.error) cafe.showError(result.error);
    else status('커피를 마시고 잠시 쉬어가요.');
  }, 1450);
}

function changeSound(enabled) {
  sound = enabled;
  if (!sound && moktakAuto) setMoktakAuto(false);
  audio.setEnabled(sound && (!document.hidden || settings.background));
  for (const button of document.querySelectorAll('.sound')) {
    setIcon(button, sound ? 'sound' : 'mute');
    button.setAttribute('aria-pressed', sound);
    button.setAttribute('aria-label', sound ? '소리 끄기' : '소리 켜기');
  }
  const input = byId('sound-master');
  if (input) input.checked = sound;
  refreshChantControls();
}

function updateMixer() {
  audio.setVolumes({ ambient: settings.ambientOn ? settings.ambient / 100 : 0, chant: settings.chant / 100, effects: settings.effectsOn ? settings.effects / 100 : 0 });
  if ((!settings.effectsOn || settings.effects === 0) && moktakAuto) setMoktakAuto(false);
}

function refreshChantControls() {
  const active = Boolean(prayerState?.active);
  const listeningTogether = active && sound && !prayerSilenced;
  const shortcut = byId('chant');
  const prayerLabel = SOLO_MODE ? '예불 듣기' : '함께 듣기';
  const listeningLabel = SOLO_MODE ? '예불 듣는 중' : '함께 예불 중';
  const label = active ? (listeningTogether ? listeningLabel : prayerLabel) : (personalChant ? '염불 멈추기' : '염불 듣기');
  if (shortcut.textContent !== label) shortcut.textContent = label;
  shortcut.setAttribute('aria-pressed', listeningTogether || (!active && personalChant));
  const input = byId('chant-toggle');
  if (input) {
    input.checked = personalChant;
    input.disabled = active;
  }
  const together = byId('chant-together');
  if (together) {
    together.hidden = !active;
    together.setAttribute('aria-pressed', listeningTogether);
    together.textContent = listeningTogether ? '소리 끄기' : prayerLabel;
  }
  const schedule = byId('prayer-info');
  if (schedule && prayerState) {
    const text = active ? `${prayerState.name} 중 · ${prayerTimeFormat.format(prayerState.startsAt)} 시작` : `다음 ${prayerState.nextName} ${prayerTimeFormat.format(prayerState.nextStartsAt)}`;
    if (schedule.textContent !== text) schedule.textContent = text;
  }
}

function prayerNow() {
  if (!prayerClock) return Date.now();
  return prayerClock.serverAt + (performance.now() - prayerClock.localAt);
}

function updateChant() {
  if (prayerState?.active) {
    const elapsedSeconds = Math.max(0, (prayerNow() - prayerState.startsAt) / 1000);
    audio.setChant(!prayerSilenced, { elapsedSeconds });
  } else audio.setChant(personalChant);
  refreshChantControls();
}

function toggleChant(enabled = !personalChant) {
  if (prayerState?.active) {
    prayerSilenced = sound && !prayerSilenced;
    updateChant();
    if (!sound) changeSound(true);
    return;
  }
  personalChant = enabled;
  updateChant();
  if (enabled) changeSound(true);
}

function trackPrayer() {
  const next = prayerWindow(prayerNow());
  const switched = !prayerState || prayerState.startsAt !== next.startsAt;
  prayerState = next;
  if (switched) {
    prayerSilenced = false;
    if (next.active) {
      personalChant = false;
      status(`${next.name}이 시작됐어요.`);
    }
  }
  if (switched || next.active) updateChant();
  else refreshChantControls();
}

async function syncPrayerClock() {
  if (SOLO_MODE || syncingPrayer) return;
  syncingPrayer = true;
  lastPrayerSync = performance.now();
  const sentAt = lastPrayerSync;
  try {
    const response = await fetch('/api/prayer', { cache: 'no-store', signal: AbortSignal.timeout(5000) });
    if (!response.ok) return;
    const { now } = await response.json();
    const receivedAt = performance.now();
    if (!Number.isFinite(now)) return;
    prayerClock = { serverAt: now + (receivedAt - sentAt) / 2, localAt: receivedAt };
    if (frame) trackPrayer();
  } catch { /* Continue with the last synchronized clock when offline. */ }
  finally { syncingPrayer = false; }
}

function stopChant() {
  personalChant = false;
  prayerState = undefined;
  prayerSilenced = false;
  audio.setChant(false);
  refreshChantControls();
}

function showPanel(title, html) {
  resetMovementInput();
  if (!panel.open) panelOpener = document.activeElement;
  panel.classList.remove('guide-panel');
  const mapPanel = title === '산사 둘러보기';
  if (!mapPanel) updateMapDot = undefined;
  panel.classList.toggle('map-panel', mapPanel);
  byId('panel-title').textContent = title;
  byId('panel-close').setAttribute('aria-label', mapPanel ? '지도 닫기' : '닫기');
  panelContent.innerHTML = html;
  if (!panel.open) panel.showModal();
  byId('panel-close').focus();
}

function occupiedWithAction() {
  const now = performance.now();
  return Boolean(panel.open || practiceMode || bowSession || usingIncense() || incensePending ||
    approachingPondSeat || greetUntil > now || sipUntil > now);
}

function talkToGuide() {
  if (near?.id !== 'guide' || occupiedWithAction() || pagodaWalk) return;
  stopTravel();
  greetUntil = 0;
  const guide = world.guide;
  player.action = 'idle';
  player.angle = Math.atan2(guide.x - player.x, guide.z - player.z);
  showPanel(guide.name, `
    <p class="guide-words">저 처마 아래가 청연당이에요.<br>돌길을 따라 함께 가 볼까요?</p>
    <div class="guide-choices">
      <button id="guide-hall" class="guide-primary">청연당 가는 길 <span aria-hidden="true">→</span></button>
      <button id="guide-later">조금 더 둘러볼게요</button>
    </div>`);
  panel.classList.add('guide-panel');
  byId('guide-hall').onclick = () => {
    closePanel();
    goTo(point('hall'), true);
  };
  byId('guide-later').onclick = () => closePanel();
  byId('guide-hall').focus({ preventScroll: true });
}

function showMap() {
  const map = world.captureMap?.();
  const landmarks = {
    entrance: { ...(world.gatePosition ?? point('entrance')), y: .4 },
    hall: { ...world.hallEntrance, y: 1.5 },
    trail: { ...point('trail'), y: 2.6 },
    pond: { ...POND_CENTER, y: POND_CENTER.height },
    river: world.riverBridges?.at(-1),
    bell: { ...BELL_CENTER, y: 1.5 },
    pagoda: { ...PAGODA, y: 1.1 },
  };
  const markers = points.map((item) => {
    const { top, left } = map ? map.project(landmarks[item.id] ?? point(item.id)) : item;
    return `<button type="button" data-pin="${item.id}" aria-label="${item.name} 위치로 걷기" title="${item.name}" style="top:${top}%;left:${left}%">${map && !['hall', 'pond', 'river'].includes(item.id) ? '' : item.name}</button>`;
  }).join('');
  const destinations = points.map(place =>
    `<button type="button" data-place="${place.id}">${place.name}</button>`).join('');
  showPanel('산사 둘러보기', `<div class="map-board${map ? ' photomap' : ''}" role="group" aria-label="산사 지도">${map ? '<img class="map-image" alt="" draggable="false">' : ''}${markers}<span class="map-position" role="img" aria-label="내 위치"></span></div><nav class="map-places" aria-label="걸어갈 곳">${destinations}</nav>`);
  const board = panelContent.querySelector('.map-board');
  const dot = board.querySelector('.map-position');
  if (map) {
    const image = board.querySelector('img');
    image.addEventListener('load', () => board.classList.add('map-ready'), { once: true });
    image.addEventListener('error', () => {
      if (!board.isConnected) return;
      closePanel();
      status('지도를 불러오지 못했어요. 다시 열어 주세요.');
    }, { once: true });
    image.src = map.url;
  }
  updateMapDot = () => {
    const { top, left } = map ? map.project(player) : points[0];
    dot.hidden = top < 0 || top > 100 || left < 0 || left > 100;
    dot.style.top = `${top}%`;
    dot.style.left = `${left}%`;
  };
  updateMapDot();
  for (const button of panelContent.querySelectorAll('[data-place], [data-pin]')) button.addEventListener('click', () => {
    const destination = button.dataset.place ?? button.dataset.pin;
    closePanel();
    if (destination === 'pagoda') startPagoda(true);
    else goTo(point(destination), true);
  });
}

function showSharedFeature(feature) {
  const details = {
    incense: ['청연당 향로', '서버 산사에서 다른 순례자와 차례로 향을 올릴 수 있어요. 방석에서 절하고 염주를 굴리는 수행은 여기서도 할 수 있어요.'],
    works: ['기와 공사', '기와 나르기는 서버 산사에서 함께하는 일입니다. 돌길을 따라 공사 현장을 둘러보세요.'],
    cafe: ['산사 찻집', '서버 산사에서는 커피를 내려 이웃과 나눕니다. 여기서는 한마디를 담은 초대 카드를 만들 수 있어요.'],
  };
  const [title, description] = details[feature];
  const invitation = feature === 'cafe' ? '<button type="button" id="solo-invite" class="panel-action">초대 카드 만들기</button>' : '';
  showPanel(title, `<p>${description}</p>${invitation}`);
  if (invitation) byId('solo-invite').onclick = cafe.openInvitation;
}

if (SOLO_MODE) {
  const rooms = byId('rooms');
  const arrow = rooms.querySelector('[data-icon="down"]');
  rooms.replaceChildren(document.createTextNode('혼자 산책 중'), arrow);
  rooms.setAttribute('aria-label', '혼자 산책 중 · 이용 안내');
}

function showRooms() {
  if (SOLO_MODE) {
    showPanel('혼자 산책 중', '<p>돌길을 걷고 청연당에서 수행하거나 연못 벤치에서 사진을 남겨 보세요. 예불은 한국 시간 새벽 5시와 저녁 6시에 시작합니다.</p><p>채널 방문객, 공동 향 올리기, 커피 내리기, 기와 공사는 Node 서버로 운영하는 산사에서 이용할 수 있어요.</p>');
    return;
  }
  showPanel('산사 서버', `<p>어느 서버에서도 같은 산사를 이용할 수 있어요.</p><div class="region-row"><span>현재 · 산사 서버 ${instance + 1}</span><button id="show-visitors" class="panel-action" aria-haspopup="dialog"></button></div><div class="region-row"><span id="connection-state" role="status"></span><button id="room-refresh" class="panel-action">인원 새로고침</button></div><div class="room-grid" aria-label="산사 서버 목록">${Array.from({ length: CHANNEL_COUNT }, (_, number) => `<button data-room-instance="${number}" ${number === instance ? 'class="current" aria-current="true"' : ''}>산사 서버 ${number + 1}<small></small></button>`).join('')}</div>`);
  refreshRooms();
  byId('show-visitors').onclick = showVisitors;
  byId('room-refresh').onclick = async (event) => {
    const button = event.currentTarget;
    button.disabled = true;
    try {
      const response = await fetch('/api/occupancy', { cache: 'no-store' });
      if (!response.ok) throw Error('occupancy');
      occupancy = await response.json();
      refreshRooms();
    } catch { status('인원을 다시 확인하지 못했어요.'); }
    finally { button.disabled = false; }
  };
  panelContent.querySelectorAll('[data-room-instance]').forEach((button) => button.addEventListener('click', () => {
    const selection = Number(button.dataset.roomInstance);
    if (selection !== instance) { instance = selection; resetPosition(); join(); }
    else if (connected === 'full' || connected === 'offline') join();
    closePanel();
  }));
}

function refreshVisitors() {
  const list = byId('visitor-list');
  if (!list) return;
  const ids = connected === 'online' ? [player.id, ...peerList.map((peer) => peer.id)] : [];
  byId('visitor-count').textContent = `${ids.length}/${CHANNEL_LIMIT}`;
  list.replaceChildren(...ids.map((id) => {
    const item = document.createElement('li');
    item.textContent = `${nickname(id)}${id === player.id ? ' · 나' : ''}`;
    return item;
  }));
}

function showVisitors() {
  showPanel('함께 있는 사람', '<p id="visitor-count"></p><ul class="visitors" id="visitor-list" aria-label="함께 있는 사람"></ul><p>동자승을 누르면 이름이 잠깐 보여요. 합장을 눌러 함께 있는 사람들에게 인사해 보세요.</p>');
  refreshVisitors();
}

function showSettings() {
  const channels = [
    { key: 'ambient', title: '환경음', label: '바람과 새소리' },
    { key: 'chant', title: '염불', label: '듣고 싶을 때 나에게만 들려요.' },
    { key: 'effects', title: '효과음', label: '내 종소리와 염주·목탁 소리' },
  ];
  trackPrayer();
  const channelControls = channels.map(({ key, title, label }) => {
    const chant = key === 'chant';
    const checked = chant ? personalChant : settings[`${key}On`];
    return `<section class="setting">
      <h3>${title}</h3><p>${label}</p>
      <label><input type="checkbox" data-toggle="${chant ? 'chant' : `${key}On`}" ${chant ? 'id="chant-toggle"' : ''} ${checked ? 'checked' : ''}>${chant ? '개인 염불 듣기' : `${title} 켜기`}</label>
      <label>${title} 크기 <input aria-label="${title} 크기" type="range" data-volume="${key}" min="0" max="100" value="${settings[key]}"> <output>${settings[key]}%</output></label>
      ${chant ? '<button id="chant-together" class="panel-action" type="button" aria-pressed="false" hidden>함께 듣기</button><p><span id="prayer-info"></span><br>매일 05:00 · 18:00, 한국 시간<br>예불 시간에는 그날의 예불을 들을 수 있어요.</p>' : ''}
    </section>`;
  }).join('');
  showPanel('설정', `
    <h3>내가 듣는 소리</h3><p>세 가지 소리를 내 취향대로</p>
    <div class="setting"><label><input type="checkbox" id="sound-master" ${sound ? 'checked' : ''}> 기본 소리</label></div>
    ${channelControls}
    <div class="setting"><label><input type="checkbox" data-toggle="background" ${settings.background ? 'checked' : ''}> 백그라운드 재생</label></div>
    <details class="setting"><summary>음원 정보</summary><p>염불소리1·목탁2 · 김용배 · 한국저작권위원회 공유마당 · CC BY 4.0. <a href="./assets/SOUND-LICENSES.txt" target="_blank" rel="noreferrer">원본과 변경 내역</a></p></details>
    <details class="setting"><summary>불상 자료</summary><p><a href="https://www.museum.go.kr/MUSEUM/contents/M0505000000.do?relicId=1116&amp;schM=view&amp;searchId=search" target="_blank" rel="noreferrer">국립중앙박물관 소장 금동불좌상·금동보살입상(덕수2116)</a>의 좌상 3D 자료 · 공공누리 제1유형. <a href="./assets/BUDDHA-LICENSE.txt" target="_blank" rel="noreferrer">변경 내역</a></p></details>
    <details class="setting"><summary>조작 방법</summary><p>WASD·ㅈㅁㄴㅇ·방향키로 걷고 스페이스바로 점프합니다. 휴대폰에서는 왼쪽 화면을 밀어 걷고, 오른쪽의 점프 버튼으로 뛰거나 빈 곳을 밀어 시점을 돌립니다. 바닥을 톡 누르면 그곳까지 걷습니다. 두 손가락을 먼저 대거나 마우스 휠을 써서 확대·축소합니다. F 가까운 행동 · Esc 닫기/멈추기 · 1·E 절하기 · 2 염주 · 3 합장 · 5 목탁 · P 사진 찍기.</p></details>
    <button id="capture" class="panel-action">산사 사진 찍기</button>
    <p>공개 산사 체험을 바탕으로 제작한 재현 프로젝트입니다. <a href="https://sansatemple.com/" target="_blank" rel="noreferrer">원본 산사</a></p>
  `);
  byId('capture').addEventListener('click', () => { closePanel(); capture(); });
  byId('chant-together').onclick = () => toggleChant();
  refreshChantControls();
  byId('sound-master').addEventListener('change', (event) => changeSound(event.target.checked));
  panelContent.querySelectorAll('[data-volume], [data-toggle]').forEach((input) => input.addEventListener('input', () => {
    if (input.dataset.toggle === 'chant') { toggleChant(input.checked); return; }
    if (input.dataset.volume) {
      settings[input.dataset.volume] = Number(input.value);
      input.nextElementSibling.textContent = `${input.value}%`;
    } else settings[input.dataset.toggle] = input.checked;
    updateMixer();
    try { localStorage.setItem('sansa-audio', JSON.stringify(settings)); } catch { /* settings still work for this visit */ }
  }));
}

function stopTravel() {
  target = undefined;
  targetPlace = undefined;
  targetArrival = undefined;
  stalled = 0;
  approachingPondSeat = false;
  const button = byId('stop-travel');
  button.hidden = true;
  button.textContent = '이동 멈추기';
}

function resetPosition() {
  resetMovementInput();
  landJump();
  const start = point('entrance');
  stopPagoda();
  stopTravel();
  stopBowing();
  player.x = start.x;
  player.z = start.z;
  player.angle = Math.PI;
  player.action = 'idle';
  sipUntil = 0;
  world?.setRoom?.('maru');
}

function stopBowing() {
  bowSession = undefined;
  if (player.action === 'bow' || player.seat !== null) player.action = 'idle';
  player.seat = null;
  player.pondSeatView = false;
  player.bowPhase = undefined;
  byId('bow').setAttribute('aria-pressed', false);
  byId('bow-text').textContent = '절하기';
}

function routeTo(destination, fromMap = false, onArrival, checkpoints = []) {
  stopTravel();
  const path = [];
  let from = player;
  for (const stop of [...checkpoints, destination]) {
    const segment = world?.route?.(from, stop) ?? [stop];
    if (!segment.length) return false;
    path.push(...segment);
    from = segment.at(-1);
  }
  const [next, ...remaining] = path;
  if (!next) return false;
  target = { ...next, path: remaining };
  targetPlace = fromMap ? destination : undefined;
  targetArrival = onArrival;
  byId('stop-travel').hidden = !fromMap;
  byId('hint').classList.add('dim');
  if (fromMap && !panel.open) canvas.focus({ preventScroll: true });
  return true;
}

function goTo(destination, fromMap = false) {
  if (usingIncense()) return;
  closePractice();
  stopPagoda();
  leavePondSeat();
  stopBowing();
  greetUntil = 0;
  const faceDestination = destination.id === 'bell' ? () => { player.angle = BELL_APPROACH.angle; } : undefined;
  const crossings = destination.id === 'river' && fromMap ? world.riverWaypoints?.(player) ?? [] : [];
  routeTo(destination, fromMap, faceDestination, crossings.slice(0, -1));
}

function greet() {
  if (jump || !entry.hidden || practiceMode || usingIncense()) return;
  if (workState?.holding) { status('들고 있는 기와를 먼저 내려놓으세요.'); return; }
  leavePondSeat();
  stopPagoda();
  if (bowSession?.phase === 'active' || bowSession?.phase === 'finish') {
    bowSession.greetAfter = true;
    return;
  }
  stopTravel();
  stopBowing();
  resetMovementInput();
  greetUntil = performance.now() + 1750;
  audio.play('greet');
}

function seatAvailable({ id }) {
  return (rejectedSeats.get(id) ?? 0) <= performance.now() && !peerList.some((peer) => peer.seat === id);
}

function bow() {
  if (jump || usingIncense()) return;
  if (workState?.holding) { status('들고 있는 기와를 먼저 내려놓으세요.'); return; }
  leavePondSeat();
  stopPagoda();
  if (bowSession?.phase === 'active') {
    if (bowSession.completed) { stopBowing(); return; }
    bowSession.phase = 'finish';
    byId('bow-text').textContent = '멈추는 중';
    return;
  }
  if (bowSession) {
    if (bowSession.phase !== 'finish') { stopBowing(); stopTravel(); }
    return;
  }
  resetMovementInput();
  closePractice();
  stopTravel();
  greetUntil = 0;
  player.action = 'idle';
  const entrance = world.hallEntrance;
  const outside = entrance && (player.z >= 3.48 || player.z < -11.19 || Math.abs(player.x) > 11.1);
  const approaching = outside && Math.hypot(player.x - entrance.x, player.z - entrance.z) > 1.3 && routeTo(entrance);
  bowSession = { phase: approaching ? 'entrance' : 'search', retryAt: 0 };
  byId('bow').setAttribute('aria-pressed', true);
  byId('bow-text').textContent = '멈추기';
}

function startBowCycle(session, now) {
  session.phase = 'active';
  session.started = now;
  session.completed = false;
  audio.play('bow');
}

function advanceBow(now) {
  const session = bowSession;
  if (!session) return;
  if (session.phase === 'entrance' && !target) {
    stopBowing();
    status('청연당 안에서 빈 방석을 찾아 절할 수 있어요.');
  } else if (session.phase === 'search' && now >= session.retryAt) {
    const candidates = (world.cushions ?? CUSHIONS).filter(seatAvailable).sort((a, b) =>
      Math.hypot(player.x - a.x, player.z - a.z) - Math.hypot(player.x - b.x, player.z - b.z));
    const cushion = candidates.find((seat) => routeTo(seat));
    if (!cushion) {
      if (!session.retryAt) status('빈 방석이 나면 절을 시작할게요.');
      session.retryAt = now + 600;
      return;
    }
    player.seat = cushion.id;
    session.cushion = cushion;
    session.phase = 'travel';
  } else if (session.phase === 'travel' && !target) {
    const { cushion } = session;
    if (Math.hypot(player.x - cushion.x, player.z - cushion.z) > .25) {
      rejectedSeats.set(cushion.id, now + 1800);
      player.seat = null;
      session.phase = 'search';
      session.retryAt = now + 250;
      return;
    }
    player.x = cushion.x;
    player.z = cushion.z;
    player.angle = Math.PI;
    startBowCycle(session, now);
  } else if (session.phase === 'greeting' && now >= greetUntil) {
    startBowCycle(session, now);
  }
  if (session.phase !== 'active' && session.phase !== 'finish') return;
  const elapsed = now - session.started;
  if (elapsed >= BOW_ACTION_DURATION) {
    if (!session.completed) {
      session.completed = true;
      player.bows += 1;
    }
    if (session.phase === 'finish') {
      stopBowing();
      if (session.greetAfter) greet();
      return;
    }
    if (session.greetAfter) {
      session.greetAfter = false;
      session.phase = 'greeting';
      greetUntil = now + 1750;
      player.bowPhase = undefined;
      audio.play('greet');
      return;
    }
    if (elapsed >= BOW_CYCLE_DURATION) startBowCycle(session, now);
  }
  player.action = 'bow';
  player.bowPhase = Math.min(1, (now - session.started) / BOW_ACTION_DURATION);
}

function renderInstrument() {
  if (practiceMode !== 'beads') return;
  const round = Math.floor(Math.max(0, totalBeads - 1) / 108);
  byId('count').textContent = totalBeads === 0 ? 0 : ((totalBeads - 1) % 108) + 1;
  byId('round').textContent = `${steps[round] ?? `${round + 1}번째`} 바퀴`;
}

function strike(direction = 1, strength = .95) {
  if (practiceMode === 'beads') {
    totalBeads += 1;
    audio.play(totalBeads % 108 === 0 ? 'bell' : 'bead');
    if (totalBeads % 108 === 0) status('염주 한 바퀴를 돌았어요.');
  } else if (practiceMode === 'moktak') {
    audio.play('moktak', { strength });
  }
  practiceVisual?.advance(direction);
  const art = instrument.querySelector('.bead-loop, .moktak-art');
  if (art) {
    art.classList.remove('hit');
    requestAnimationFrame(() => art.classList.add('hit'));
  }
  renderInstrument();
}

function nextMoktakHit(startedAt, index) {
  if (!moktakAuto) return;
  const [delay, strength] = MOKTAK_HITS[index];
  if (performance.now() < startedAt + delay + 220) strike(1, strength);
  const next = index + 1;
  const start = next === MOKTAK_HITS.length ? startedAt + MOKTAK_CYCLE : startedAt;
  const hit = next % MOKTAK_HITS.length;
  moktakTimer = setTimeout(() => nextMoktakHit(start, hit), Math.max(0, start + MOKTAK_HITS[hit][0] - performance.now()));
}

function setMoktakAuto(enabled) {
  clearTimeout(moktakTimer);
  moktakAuto = enabled && practiceMode === 'moktak' && sound && settings.effectsOn && settings.effects > 0 && !document.hidden;
  if (moktakAuto) nextMoktakHit(performance.now(), 0);
  else if (enabled) status('목탁 자동재생을 들으려면 소리와 효과음을 켜 주세요.');
  byId('practice-auto').setAttribute('aria-pressed', moktakAuto);
  byId('practice-auto').textContent = moktakAuto ? 'Ⅱ  일시정지' : '▷  자동재생';
}

function closePractice() {
  if (!practiceMode) return;
  const previous = practiceMode;
  setMoktakAuto(false);
  practiceVisual?.dispose();
  practiceVisual = undefined;
  practiceMode = undefined;
  practice.hidden = true;
  byId('beads').setAttribute('aria-pressed', false);
  byId('moktak').setAttribute('aria-pressed', false);
  if (!frame) {
    byId('game').classList.remove('beads-only');
    entry.hidden = false;
    (world ? byId('enter') : byId('loading-practice')).focus();
  } else byId(previous).focus();
}

function openPractice(mode) {
  if (usingIncense()) return;
  stopPagoda();
  if (workState?.holding) { status('들고 있는 기와를 먼저 내려놓으세요.'); return; }
  if (practiceMode === mode) { closePractice(); return; }
  if (practiceMode) closePractice();
  resetMovementInput();
  if (bowSession) {
    const cushion = bowSession.cushion;
    const settled = cushion && Math.hypot(player.x - cushion.x, player.z - cushion.z) < .25;
    stopBowing();
    if (settled) Object.assign(player, { seat: cushion.id, action: 'sit' });
  }
  stopTravel();
  practiceMode = mode;
  practice.hidden = false;
  const beads = mode === 'beads';
  practice.dataset.mode = mode;
  practice.setAttribute('aria-label', beads ? '염주 돌리기' : '목탁 두드리기');
  byId('beads').setAttribute('aria-pressed', beads);
  byId('moktak').setAttribute('aria-pressed', !beads);
  byId('practice-count').hidden = !beads;
  byId('practice-auto').hidden = beads;
  byId('practice-sound').hidden = !beads;
  byId('practice-close').textContent = beads ? '←  접기' : '×';
  byId('practice-close').setAttribute('aria-label', beads ? '염주 접기' : '목탁 닫기');
  instrument.setAttribute('aria-label', beads ? '염주 한 알 굴리기' : '목탁 두드리기');
  instrument.replaceChildren();
  practiceVisual = createPracticeVisual(instrument, mode);
  if (!practiceVisual) instrument.innerHTML = beads ? `<span aria-hidden="true" class="bead-loop">${Array.from({ length: 20 }, (_, n) => {
    const angle = n * Math.PI / 10;
    return `<i style="left:${50 + Math.sin(angle) * 40}%;top:${50 + Math.cos(angle) * 40}%"></i>`;
  }).join('')}</span>` : '<span aria-hidden="true" class="moktak-art"></span>';
  renderInstrument();
  instrument.focus({ preventScroll: true });
}

function leavePondSeat() {
  const seat = pondSeatById(player.seat);
  if (!seat) return;
  Object.assign(player, seat.approach);
  stopBowing();
}

function approachPondBench(bench, requestedSeat) {
  if (usingIncense() || Math.hypot(player.x - bench.x, player.z - bench.z) > 14) return;
  if (workState?.holding) { status('들고 있는 기와를 먼저 내려놓으세요.'); return; }
  leavePondSeat();
  stopPagoda();
  stopBowing();
  resetMovementInput();
  const distance = ({ x, z }) => Math.hypot(player.x - x, player.z - z);
  const candidates = bench.slots.filter(seatAvailable).sort((a, b) =>
    Number(b.id === requestedSeat) - Number(a.id === requestedSeat) || distance(a) - distance(b));
  for (const seat of candidates) {
    if (!routeTo(seat.approach, true, () => {
      if (distance(seat.approach) > .55) return;
      if (!seatAvailable(seat)) { approachPondBench(bench); return; }
      resetMovementInput();
      Object.assign(player, { x: seat.x, z: seat.z, angle: seat.angle, seat: seat.id, action: 'sit', pondSeatView: connected !== 'online' });
    })) continue;
    approachingPondSeat = true;
    byId('stop-travel').textContent = '의자로 걸어가는 중 · 취소';
    return;
  }
  status('이 의자는 자리가 다 찼어요. 다른 의자를 이용해 주세요.');
}

function walkingTargets() {
  return [
    { ...world.guide, label: '말 걸기', radius: world.guide.reach },
    { ...INCENSE_APPROACH, id: 'incense', name: '청연당 향로', label: SOLO_MODE ? '공동 향 안내' : '향 올리기', labelHeight: 1.0, radius: 2.1 },
    { ...BELL_APPROACH, id: 'bell', name: '범종', label: '범종 치기', labelHeight: 1.8, radius: BELL_REACH },
    { ...world.cafePickup, id: 'cafe', name: '산사 찻집', label: SOLO_MODE ? '커피 안내' : '커피 내리기', radius: 1.9 },
    ...world.cafeBenches.map(bench => ({
      ...bench, id: 'cafe-bench', name: '찻집 벤치', label: '앉아 쉬기', labelHeight: .95, radius: 1.2,
    })),
    ...POND_BENCHES.map(bench => ({
      ...bench, id: 'pond-bench', bench, name: '연못 벤치', label: '앉아 쉬기', labelHeight: 1.15, radius: 5.4,
    })),
  ];
}

function nearbyPlace() {
  const button = byId('interact');
  const occupied = occupiedWithAction();
  const busy = occupied || Boolean(jump);
  const hideJump = !jumpAvailable(occupied);
  if (jumpButton && jumpButton.hidden !== hideJump) jumpButton.hidden = hideJump;
  const distance = place => Math.hypot(player.x - place.x, player.z - place.z);
  const resting = pondBenchForSeat(player.seat);
  const seated = player.action === 'sit';
  near = undefined;
  let best = Infinity;
  // Choose once. The prompt, projected label and activation all use this same object.
  function consider(place, radius) {
    const gap = distance(place);
    if (gap <= radius && gap < best) { near = place; best = gap; }
  }
  if (!busy) {
    for (const place of placesInWorld) consider(place, place.radius);
    const cushion = world.nearestCushion(player.x, player.z);
    consider({ ...cushion, id: 'hall', name: '청연당 방석', label: seated ? '자리에서 일어나기' : '방석에 앉기', labelHeight: .48 }, 1.24);
    for (const station of (workState || SOLO_MODE) ? workStations() : []) {
      if (station.action !== 'deliver' || workState?.holding || SOLO_MODE) {
        consider({ ...station, name: '기와 공사', label: SOLO_MODE ? '기와 공사 안내' : station.label }, station.radius);
      }
    }
    const pagoda = { ...PAGODA, id: 'pagoda', name: '석탑', labelHeight: 2.4,
      label: pagodaWalk ? '탑돌이 멈추기' : pagodaTraffic.hasWalkers(performance.now()) ? '탑돌이 함께하기' : '탑돌이 시작' };
    consider(pagoda, PAGODA_REACH);
    if (pagodaWalk && pagodaWalk.phase !== 'approach') near = pagoda;
    if (resting && near?.id === 'pond-bench') near = { ...near, label: '일어나기' };
    else if (seated && near?.id === 'cafe-bench') near = { ...near, label: '자리에서 일어나기' };
  }
  button.hidden = !near;
  if (near && button.textContent !== near.label) button.textContent = near.label;
  byId('pond-capture').hidden = busy || !player.pondSeatView;
  const box = world.offeringBox;
  byId('incense-support').hidden = busy || !box || (near?.id !== 'incense' && distance(box) > 2.5);
}

function interact() {
  if (jump || !near || byId('interact').hidden || occupiedWithAction()) return;
  if (near.id === 'guide') { talkToGuide(); return; }
  if (near.id === 'incense') offerIncense();
  else if (near.id === 'pond-bench') {
    if (pondSeatById(player.seat)) leavePondSeat();
    else approachPondBench(near.bench);
  }
  else if (near.action) useWorkStation(near);
  else if (workState?.holding) status('들고 있는 기와를 먼저 내려놓으세요.');
  else if (near.id === 'cafe') {
    stopPagoda();
    stopTravel();
    if (Number.isFinite(near.angle)) player.angle = near.angle;
    if (SOLO_MODE) showSharedFeature('cafe');
    else cafe.open();
  } else if (near.id === 'bell') strikeBell();
  else if (near.id === 'pagoda') {
    if (pagodaWalk) stopPagoda();
    else startPagoda();
  } else {
    stopPagoda();
    resetMovementInput();
    const wasSeated = player.action === 'sit';
    stopTravel();
    stopBowing();
    if (wasSeated) player.action = 'idle';
    else {
      const cushion = near.id === 'hall' && CUSHIONS.find(({ x, z }) => x === near.x && z === near.z);
      if (cushion) {
        if (!seatAvailable(cushion)) { status('다른 순례자가 쓰고 있는 방석이에요.'); return; }
        player.x = cushion.x;
        player.z = cushion.z;
        player.angle = Math.PI;
        player.seat = cushion.id;
      } else if (near.id === 'cafe-bench') {
        player.x = near.x;
        player.z = near.z;
        player.angle = near.angle;
      }
      player.action = 'sit';
    }
    nearbyPlace();
    status(player.action === 'sit' ? '잠시 앉아 쉬어가요.' : '자리에서 일어났어요.');
  }
}

async function capture(filename = `sansa-${new Date().toISOString().slice(0, 10)}.png`) {
  if (!world?.capture) return;
  try {
    const photo = await world.capture();
    if (!photo) throw new Error('빈 사진');
    const url = URL.createObjectURL(photo);
    const download = document.createElement('a');
    download.href = url;
    download.download = filename;
    document.body.append(download);
    download.click();
    download.remove();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
    status('산사 풍경을 사진으로 담았어요.');
  } catch {
    status('사진을 저장하지 못했어요. 다시 눌러 주세요.');
  }
}

function updateLabels() {
  labels.begin();
  if (!practiceMode && !panel.open && !usingIncense()) {
    if (near && !player.pondSeatView) {
      const height = near.labelHeight ?? 1.55;
      const besidePlayer = Math.hypot(near.x - player.x, near.z - player.z) < 1.75;
      const anchor = besidePlayer ? Math.max(height, player.action === 'sit' ? 1.58 : 2.12) : height;
      labels.place('target', world.project(near.x, near.z, anchor), near.name, near.label, 'target');
    }
    for (const peer of peerList) {
      if (!revealedNames.has(peer.id)) continue;
      const height = peer.action === 'bow' ? 1.25 : peer.action === 'sit' ? 1.85 : 2.04;
      labels.place(peer.id, world.project(peer.x, peer.z, height + (peer.jumpHeight ?? 0)), nickname(peer.id), '', 'peer');
    }
    const nearGuide = world.guide && Math.hypot(player.x - world.guide.x, player.z - world.guide.z) < 12;
    if (!player.pondSeatView && !near && !nearGuide) {
      const height = player.action === 'bow' ? 1.25 : player.action === 'sit' ? 1.48 : 2.04;
      labels.place('self', world.project(player.x, player.z, height + player.jumpHeight), '나 · ' + nickname(id), '', 'self');
    }
  }
  labels.end(revealedNames);
}

function canWalkManually() {
  return Boolean(world && entry.hidden && !document.hidden && !panel.open && !practiceMode &&
    !usingIncense() && !incensePending && !pondSeatById(player.seat));
}

function jumpAvailable(occupied = occupiedWithAction()) {
  return world && entry.hidden && !document.hidden && !occupied && !pagodaWalk &&
    player.seat === null && (player.action === 'idle' || player.action === 'walk');
}

function startJump() {
  if (jump || !jumpAvailable()) return;
  const moving = !target && player.action === 'walk';
  const strength = keys.size ? 1 : walkStick.input.strength;
  jump = { started: performance.now(), floor: world.floorHeight(player.x, player.z), speed: moving ? WALK_SPEED * strength : 0 };
  byId('hint').classList.add('dim');
}

function landJump() {
  jump = undefined;
  player.jumpHeight = 0;
}

function advanceJump(now) {
  if (!jump) return;
  const seconds = Math.max(0, (now - jump.started) / 1000);
  const elevation = jump.floor + seconds * (JUMP_SPEED - .5 * GRAVITY * seconds);
  const height = elevation - world.floorHeight(player.x, player.z);
  if (height <= 0 && seconds > 0) landJump();
  else player.jumpHeight = Math.max(0, height);
}

function resetMovementInput() {
  if (jump) jump.speed = 0;
  keys.clear();
  lookPointer = undefined;
  walkStick.reset();
}

function animate(now) {
  const dt = Math.min(.05, (now - (last || now)) / 1000);
  last = now;
  for (const [id, expiry] of revealedNames) if (expiry <= now) revealedNames.delete(id);
  if (now - lastPrayCheck > 500) {
    trackPrayer();
    lastPrayCheck = now;
    audio.setAmbience(nearPondWater(player.x, player.z, 4.5) || riverDistance(player.x, player.z) < 4.5 ? 'path' : 'maru');
  }
  if (!SOLO_MODE && now - lastPrayerSync > 60000) syncPrayerClock();
  let dx = Number(keys.has('KeyD') || keys.has('ArrowRight')) - Number(keys.has('KeyA') || keys.has('ArrowLeft'));
  let dz = Number(keys.has('KeyS') || keys.has('ArrowDown')) - Number(keys.has('KeyW') || keys.has('ArrowUp'));
  const stick = walkStick.input;
  const usingStick = !dx && !dz && stick.strength > 0;
  if (usingStick) { dx = stick.x; dz = stick.z; }
  if (!canWalkManually()) dx = dz = 0;
  if (dx || dz) {
    if (pagodaWalk) stopPagoda();
    if (target) stopTravel();
    if (bowSession || player.seat !== null || player.action === 'sit') stopBowing();
    if (player.action !== 'walk') byId('hint').classList.add('dim');
  } else if (target) {
    dx = target.x - player.x;
    dz = target.z - player.z;
    if (Math.hypot(dx, dz) < .15) {
      const path = target.path;
      if (path?.length) target = { ...path[0], path: path.slice(1) };
      else {
        const arrival = targetArrival;
        if (targetPlace?.name && !arrival) status(targetPlace.name);
        stopTravel();
        arrival?.();
      }
      dx = 0;
      dz = 0;
    }
  }
  const coasting = jump && jump.speed > 0 && !target && !dx && !dz;
  if (dx || dz || coasting) {
    const length = Math.hypot(dx, dz);
    const direction = coasting ? { x: Math.sin(player.angle), z: Math.cos(player.angle) }
      : !target ? world.walkVector(dx, dz, !usingStick) : { x: dx / length, z: dz / length };
    const limit = bounds();
    const speed = coasting ? jump.speed : WALK_SPEED * (usingStick && !target ? stick.strength : 1);
    const velocity = Math.min(speed * dt, target ? length : Infinity);
    const desired = {
      x: Math.max(limit.minX, Math.min(limit.maxX, player.x + direction.x * velocity)),
      z: Math.max(limit.minZ, Math.min(limit.maxZ, player.z + direction.z * velocity)),
    };
    const next = world.constrainMove?.(player, desired) ?? desired;
    const motion = Math.hypot(next.x - player.x, next.z - player.z);
    if (jump) jump.speed = !target && dt > 0 ? motion / dt : 0;
    if (motion > .0001) {
      player.angle = Math.atan2(next.x - player.x, next.z - player.z);
      player.x = next.x;
      player.z = next.z;
      player.action = 'walk';
      stalled = 0;
    } else {
      player.action = 'idle';
      if (target) {
        stalled += dt;
        if (stalled > 1.2) stopTravel();
      }
    }
  } else {
    if (sipUntil && now < sipUntil) player.action = sipSeated ? 'sip-sit' : 'sip';
    else if (player.action === 'sip-sit') player.action = 'sit';
    else if (now < greetUntil) player.action = 'greet';
    else if (player.action !== 'sit') player.action = 'idle';
    advanceBow(now);
  }
  advanceJump(now);
  advanceIncense(now);
  advancePagoda(dt, now);
  nearbyPlace();
  if ((!practiceMode && !panel.open) || now - lastWorldFrame >= 100) {
    const worldDt = Math.min(.07, (now - (lastWorldFrame || now)) / 1000);
    world.update(worldDt, player, peerList, { autoTravel: Boolean(target) });
    updateLabels();
    if (panel.open) updateMapDot?.();
    lastWorldFrame = now;
  }
  presence?.send(player);
  frame = requestAnimationFrame(animate);
}

function start() {
  if (frame) return;
  byId('game').classList.remove('beads-only');
  resetPosition();
  audio.setAmbience('maru');
  updateMixer();
  trackPrayer();
  syncPrayerClock();
  join();
  entry.hidden = true;
  canvas.focus({ preventScroll: true });
  byId('hint').classList.remove('dim');
  clearTimeout(hintTimer);
  hintTimer = setTimeout(() => byId('hint').classList.add('dim'), 11000);
  last = 0;
  lastWorldFrame = 0;
  frame = requestAnimationFrame(animate);
}

function leave() {
  resetMovementInput();
  landJump();
  closePractice();
  totalBeads = 0;
  stopBowing();
  stopPagoda();
  resetBell();
  stopTravel();
  changeSound(false);
  stopChant();
  presence?.close();
  presence = undefined;
  sipUntil = 0;
  updateCafe(undefined);
  updateWork(undefined);
  resetIncense();
  cancelAnimationFrame(frame);
  frame = undefined;
  byId('entry-message').textContent = '산사에서 잠깐 쉬었다 왔어요.';
  byId('progress').hidden = true;
  byId('loading-practice').hidden = true;
  byId('enter').textContent = '다시 들어가기';
  byId('enter').hidden = false;
  entry.hidden = false;
  byId('enter').focus();
}

function tapWorld(clientX, clientY) {
  if (jump || panel.open || practiceMode || usingIncense()) return;
  if (world?.pickGuide?.(clientX, clientY)) {
    if (occupiedWithAction() || pagodaWalk) return;
    if (near?.id === 'guide') talkToGuide();
    else goTo(world.guide.approach, true);
    return;
  }
  const incense = world?.pickIncense?.(clientX, clientY);
  if (incense === 'incense') { offerIncense(); return; }
  if (incense === 'support') { byId('support').click(); return; }
  const pondSeat = world?.pickPondSeat?.(clientX, clientY);
  const bench = pondBenchForSeat(pondSeat);
  if (bench && Math.hypot(player.x - bench.x, player.z - bench.z) <= 14) {
    approachPondBench(bench, pondSeat);
    return;
  }
  if (Math.hypot(player.x - BELL_CENTER.x, player.z - BELL_CENTER.z) <= 20 && world?.pickBell?.(clientX, clientY)) {
    if (Math.hypot(player.x - BELL_APPROACH.x, player.z - BELL_APPROACH.z) <= BELL_REACH) {
      if (!workState?.holding) strikeBell();
    } else goTo(point('bell'), true);
    return;
  }
  if (Math.hypot(player.x - PAGODA.x, player.z - PAGODA.z) <= PAGODA_REACH && world?.pickPagoda?.(clientX, clientY)) {
    if (pagodaWalk) stopPagoda();
    else startPagoda();
    return;
  }
  const work = world?.pickWork?.(clientX, clientY);
  if (work && (workState || SOLO_MODE)) {
    const station = workStations().find(({ action, id }) => action === work || (work === 'gear' && id === 'work-gear'));
    if (station) { useWorkStation(station); return; }
  }
  const peer = world?.pickPeer?.(clientX, clientY);
  if (peer) {
    revealedNames.set(peer, performance.now() + 2600);
    return;
  }
  const destination = world?.moveTarget(clientX, clientY);
  if (destination) goTo(destination);
}

canvas.addEventListener('pointerdown', event => {
  if (event.pointerType === 'touch' || lookPointer) return;
  canvas.setPointerCapture(event.pointerId);
  lookPointer = { id: event.pointerId, x: event.clientX, y: event.clientY, dragging: false };
});
canvas.addEventListener('pointermove', event => {
  if (event.pointerId !== lookPointer?.id) return;
  const dx = event.clientX - lookPointer.x;
  const dy = event.clientY - lookPointer.y;
  if (!lookPointer.dragging && Math.hypot(dx, dy) <= 4) return;
  lookPointer.dragging = true;
  lookPointer.x = event.clientX;
  lookPointer.y = event.clientY;
  world?.orbit(dx, dy);
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  canvas.addEventListener(type, event => {
    if (event.pointerId !== lookPointer?.id) return;
    const tap = type === 'pointerup' && !lookPointer.dragging;
    lookPointer = undefined;
    if (tap) tapWorld(event.clientX, event.clientY);
  });
}
canvas.addEventListener('wheel', (event) => { event.preventDefault(); world?.zoom(event.deltaY); }, { passive: false });

let beadStart;
let beadMoved = false;
instrument.addEventListener('pointerdown', (event) => { beadStart = event.clientY; beadMoved = false; instrument.setPointerCapture(event.pointerId); });
instrument.addEventListener('pointermove', (event) => {
  if (practiceMode !== 'beads' || beadStart === undefined) return;
  const distance = event.clientY - beadStart;
  const count = Math.trunc(Math.abs(distance) / 32);
  for (let step = 0; step < count; step += 1) strike(Math.sign(distance));
  if (count) { beadStart += Math.sign(distance) * count * 32; beadMoved = true; }
});
instrument.addEventListener('pointerup', () => { beadStart = undefined; });
instrument.addEventListener('pointercancel', () => { beadStart = undefined; });
instrument.addEventListener('click', (event) => {
  if (practiceMode === 'moktak' && moktakAuto) setMoktakAuto(false);
  if (!beadMoved || event.detail === 0) strike();
  beadMoved = false;
});
instrument.addEventListener('wheel', (event) => { if (practiceMode === 'beads') { event.preventDefault(); strike(Math.sign(event.deltaY) || 1); } }, { passive: false });

// Physical codes survive IME composition and layout changes between down and up.
// Fall back to the key value for keyboards that do not report a physical code.
const movementKeyFallback = new Map(Object.entries({
  w: 'KeyW', 'ㅈ': 'KeyW', a: 'KeyA', 'ㅁ': 'KeyA',
  s: 'KeyS', 'ㄴ': 'KeyS', d: 'KeyD', 'ㅇ': 'KeyD',
}));
function movementCode(event) {
  if (event.code && event.code !== 'Unidentified') return event.code;
  return movementKeyFallback.get(event.key.toLowerCase()) ?? event.key;
}

document.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  const editing = event.target.isContentEditable || event.target.matches?.('input, select, textarea');
  if (editing && (key !== 'escape' || event.isComposing)) return;
  if (key === 'escape') {
    event.preventDefault();
    if (event.repeat) return;
    resetMovementInput();
    if (panel.open) closePanel();
    else if (practiceMode) closePractice();
    else if (usingIncense() || incensePending) cancelIncense();
    else if (pagodaWalk) stopPagoda();
    else if (bowSession) { stopTravel(); stopBowing(); }
    else if (target) stopTravel();
    else if (pondSeatById(player.seat)) leavePondSeat();
    else if (player.action === 'sit') stopBowing();
    return;
  }
  if (panel.open || !entry.hidden) return;
  if (practiceMode) {
    if (practiceMode === 'beads' && (key === 'arrowdown' || key === 'arrowup' || (key === ' ' && event.target === instrument))) {
      event.preventDefault();
      if (!event.repeat) strike(key === 'arrowup' ? -1 : 1);
    }
    return;
  }
  const code = movementCode(event);
  if (movementCodes.has(code)) {
    event.preventDefault();
    if (canWalkManually() && (!event.repeat || keys.has(code))) {
      keys.add(code);
      if (event.target.closest('button')) canvas.focus({ preventScroll: true });
    }
    return;
  }
  if (code === 'Space' || key === ' ') {
    if (event.target.closest('button, a[href]') || event.isComposing) return;
    event.preventDefault();
    if (!event.repeat) startJump();
    return;
  }
  const shortcut = ({ f: interact, 1: bow, e: bow, 2: () => openPractice('beads'), 3: greet, 5: () => openPractice('moktak'), p: capture })[key];
  if (shortcut) {
    event.preventDefault();
    if (!event.repeat) shortcut();
  }
});
document.addEventListener('keyup', (event) => keys.delete(movementCode(event)));
window.addEventListener('blur', resetMovementInput);
window.addEventListener('resize', resetMovementInput);
document.addEventListener('focusin', event => {
  if (event.target.isContentEditable || event.target.matches?.('input, select, textarea')) resetMovementInput();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    resetMovementInput();
    landJump();
    presence?.send(player);
    if (moktakAuto) setMoktakAuto(false);
  }
  if (frame && !document.hidden) {
    trackPrayer();
    syncPrayerClock();
  }
  audio.setEnabled(sound && (!document.hidden || settings.background));
});
window.addEventListener('pagehide', () => {
  resetMovementInput();
  presence?.close();
});
window.addEventListener('pageshow', (event) => { if (event.persisted && frame) join(); });

byId('stop-travel').onclick = () => { stopPagoda(); stopTravel(); };
jumpButton?.addEventListener('pointerdown', (event) => {
  if (event.button !== 0) return;
  event.preventDefault();
  startJump();
});
jumpButton?.addEventListener('click', (event) => {
  if (event.detail === 0) startJump();
});
byId('interact').onclick = interact;
byId('pond-capture').onclick = () => capture('산사-호숫가.png');
byId('incense-cancel').onclick = cancelIncense;
byId('incense-support').onclick = () => byId('support').click();
byId('drink-coffee').onclick = drinkCoffee;
byId('places').onclick = showMap;
byId('rooms').onclick = showRooms;
byId('settings').onclick = showSettings;
byId('sound').onclick = byId('practice-sound').onclick = () => changeSound(!sound);
byId('chant').onclick = () => toggleChant();
byId('greet').onclick = greet;
byId('bow').onclick = bow;
byId('beads').onclick = () => openPractice('beads');
byId('moktak').onclick = () => openPractice('moktak');
byId('practice-close').onclick = closePractice;
byId('practice-auto').onclick = () => setMoktakAuto(!moktakAuto);
byId('panel-close').onclick = () => closePanel();
panel.addEventListener('click', (event) => { if (event.target === panel) closePanel(); });
function restorePanelFocus() {
  if (panel.open || !panelOpener) return;
  updateMapDot = undefined;
  if (world && frame) nearbyPlace();
  const opener = panelOpener;
  panelOpener = undefined;
  const fallback = practiceMode ? instrument : canvas;
  const canReturn = opener instanceof HTMLElement && opener !== document.body &&
    !panel.contains(opener) && opener.isConnected && opener.getClientRects().length;
  (canReturn ? opener : fallback).focus({ preventScroll: true });
}

function closePanel() {
  panel.close();
  restorePanelFocus();
}

panel.addEventListener('close', restorePanelFocus);
byId('exit').onclick = leave;
byId('support').onclick = () => showPanel('공양미 보태기', '<p>원본 산사의 후원 메뉴는 공식 사이트에서 확인할 수 있어요.</p><p><a href="https://sansatemple.com/" target="_blank" rel="noreferrer">원본 산사 열기 ↗</a></p>');
byId('loading-practice').onclick = () => {
  byId('game').classList.add('beads-only');
  entry.hidden = true;
  openPractice('beads');
};

async function boot() {
  byId('enter').hidden = true;
  preparingWorld = setTimeout(() => { byId('loading-practice').hidden = false; }, 2200);
  try {
    byId('entry-message').textContent = '산사의 풍경을 불러오고 있어요.';
    byId('progress').value = 2;
    const { createWorld } = await import('./world.mjs');
    byId('progress').value = 3;
    world = createWorld(canvas, { room: 'maru' });
    placesInWorld = walkingTargets();
    byId('loading-practice').hidden = true;
    byId('enter').onclick = start;
    byId('progress').value = 4;
    if (practiceMode) {
      byId('entry-message').textContent = '돌길을 걸을 준비가 되었어요.';
      byId('progress').hidden = true;
      byId('enter').textContent = '산사 들어가기';
      byId('enter').hidden = false;
    } else start();
  } catch (error) {
    console.error(error);
    byId('entry-message').textContent = '풍경을 불러오지 못했어요. 3D를 지원하는 브라우저에서 다시 시도해 주세요.';
    byId('loading-practice').hidden = false;
    byId('enter').hidden = false;
    byId('enter').onclick = () => location.reload();
  } finally {
    clearTimeout(preparingWorld);
  }
}

boot();
