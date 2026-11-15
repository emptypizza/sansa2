import { createAudio } from './audio.mjs';
import { connectPresence } from './presence.mjs';

const icons = {
  exit: '<path d="M13 4h7v16h-7M15 12H4m0 0 4-4m-4 4 4 4"/>',
  map: '<path d="m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16M15 5v16"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  mute: '<path d="M3 9h4l5-4v14l-5-4H3zM16 9l5 6m0-6-5 6"/>',
  sound: '<path d="M3 9h4l5-4v14l-5-4H3zM16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
  settings: '<path d="M3 6h7m4 0h7M3 17h12m4 0h2"/><circle cx="12" cy="6" r="2"/><circle cx="17" cy="17" r="2"/>',
  greet: '<path d="M12 4c1-2 3-2 3 1l.5 6 2.5 3 3 3-4 4-4-2-1-5M12 4c-1-2-3-2-3 1l-.5 6L6 14l-3 3 4 4 4-2 1-5z"/>',
  bow: '<path d="M12 3a5 5 0 1 0 .01 10A5 5 0 0 0 12 3ZM8 13l-3 2-2 5h5l2-3m6-4 3 2 2 5h-5l-2-3"/>',
  moktak: '<path d="M14 5c-2-3-5-3-8 0L4 8m14 3a8 8 0 1 1-16 0c0-5 3-6 8-5 5 1 8 3 8 5ZM3 12c3 2 8 3 12 1m-1-3 7-7"/>',
  beads: '<circle cx="12" cy="3.8" r="1.7"/><circle cx="18.7" cy="7.8" r="1.7"/><circle cx="19.2" cy="15.2" r="1.7"/><circle cx="12" cy="20" r="1.8"/><circle cx="4.8" cy="15.2" r="1.7"/><circle cx="5.3" cy="7.8" r="1.7"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  temple: '<path d="M3 20h18M6 20v-8h12v8m-8 0v-5h4v5M2 11c5-.5 8-3 10-7 2 4 5 6.5 10 7M5 11h14"/>',
};

const byId = (id) => document.getElementById(id);
const canvas = byId('world');
const panel = byId('panel');
const panelContent = byId('panel-content');
const practice = byId('practice');
const instrument = byId('practice-object');
const entry = byId('entry');
const audio = createAudio();
const steps = ['첫 번째', '두 번째', '세 번째', '네 번째', '다섯 번째'];
const regions = { apac: '아시아', na: '북미', eu: '유럽' };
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
const player = { id, x: 0, z: 25, angle: Math.PI, action: 'idle' };
let instance = Math.max(0, Math.min(99, Number.parseInt(query.get('instance'), 10) || 0));
let region = Object.hasOwn(regions, query.get('region')) ? query.get('region') : 'apac';
let world;
let peerList = [];
let occupancy = [];
let presence;
let connected = 'connecting';
let frame;
let last = 0;
let target;
let targetPlace;
let stalled = 0;
let practiceMode;
let sound = false;
let personalChant = false;
let totalBeads = 0;
let moktakCount = 0;
let bowStarted = 0;
let greetUntil = 0;
let totalBows = 0;
let near;
let prayerActive = false;
let toastTimer;
let lastPrayCheck = 0;
let hintTimer;
const keys = new Set();
const labels = new Map();
const pointers = new Map();
const bounds = () => world?.bounds ?? { minX: -14, maxX: 14, minZ: -6.07, maxZ: 36 };

function point(id) {
  const fallback = points.find((item) => item.id === id);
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
    button.querySelector('small').textContent = `${item?.count ?? 0} / 100`;
  });
  const indicator = byId('connection-state');
  if (indicator) indicator.textContent = { online: '연결됨', offline: '재연결 중', connecting: '연결 중', full: '정원 초과' }[connected];
}

function join() {
  presence?.close();
  peerList = [];
  occupancy = [];
  connected = 'connecting';
  const url = new URL(location.href);
  url.searchParams.set('room', 'maru');
  url.searchParams.set('instance', instance);
  url.searchParams.set('region', region);
  history.replaceState(null, '', url);
  byId('room-number').textContent = `${instance + 1}`.padStart(2, '0');
  presence = connectPresence({
    id, room: 'maru', instance, region,
    onPeers(next) { peerList = next; },
    onStatus(next) {
      connected = next;
      refreshRooms();
      if (next === 'full') status('이 서버가 가득 찼어요. 다른 서버를 골라 주세요.');
    },
    onOccupancy(next) { occupancy = next; refreshRooms(); },
  });
  presence.send(player);
}

function changeSound(enabled) {
  sound = enabled;
  audio.setEnabled(sound && (!document.hidden || settings.background));
  for (const button of document.querySelectorAll('.sound')) {
    setIcon(button, sound ? 'sound' : 'mute');
    button.setAttribute('aria-pressed', sound);
    button.setAttribute('aria-label', sound ? '소리 끄기' : '소리 켜기');
  }
  const input = byId('sound-master');
  if (input) input.checked = sound;
}

function updateMixer() {
  audio.setVolumes({ ambient: settings.ambientOn ? settings.ambient / 100 : 0, chant: settings.chant / 100, effects: settings.effectsOn ? settings.effects / 100 : 0 });
}

function updateChant() {
  audio.setChant(prayerActive || personalChant);
  byId('chant').setAttribute('aria-pressed', prayerActive || personalChant);
  byId('chant').textContent = prayerActive ? '함께 예불 중' : personalChant ? '염불 멈추기' : '염불 듣기';
  const input = byId('chant-toggle');
  if (input) input.checked = personalChant;
}

function toggleChant(enabled = !personalChant) {
  if (prayerActive) return;
  personalChant = enabled;
  if (enabled) changeSound(true);
  updateChant();
}

function nextPrayer() {
  const [hour, minute] = new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit' }).split(':').map(Number);
  const time = hour * 60 + minute;
  const active = (time >= 300 && time < 307) || (time >= 1080 && time < 1087);
  if (active !== prayerActive) {
    prayerActive = active;
    if (active) personalChant = false;
    updateChant();
    if (active) status('함께 예불이 시작됐어요.');
  }
  return time < 300 || time >= 1080 ? '새벽 예불 05:00' : '저녁 예불 18:00';
}

function showPanel(title, html) {
  panel.classList.toggle('map-panel', title === '산사 둘러보기');
  byId('panel-title').textContent = title;
  panelContent.innerHTML = html;
  if (!panel.open) panel.showModal();
  byId('panel-close').focus();
}

function showMap() {
  const map = world.captureMap?.();
  const photo = map ? `<img class="map-image" src="${map.url}" alt="" draggable="false">` : '';
  const position = ({ x, z, top, left }) => map ? {
    top: 100 * (z - map.minZ) / (map.maxZ - map.minZ),
    left: 100 * (x - map.minX) / (map.maxX - map.minX),
  } : { top, left };
  const markers = points.map((item) => {
    const { top, left } = position(point(item.id));
    return `<button type="button" data-place="${item.id}" aria-label="${item.name}" style="top:${top}%;left:${left}%" ${near?.id === item.id ? 'class="current" aria-current="location"' : ''}><span>${item.name}</span></button>`;
  }).join('');
  const current = position({ ...player, ...(!map && { top: 88, left: 49 }) });
  showPanel('산사 둘러보기', `<div class="map-board${map ? ' photomap' : ''}" aria-label="산사 지도">${photo}${markers}<span class="map-position" role="img" aria-label="내 위치" style="top:${current.top}%;left:${current.left}%"></span></div>`);
  for (const button of panelContent.querySelectorAll('[data-place]')) button.addEventListener('click', () => {
    panel.close();
    goTo(point(button.dataset.place), true);
  });
}

function showRooms() {
  showPanel('산사 서버 선택', `<div class="region-row"><label>지역 <select id="region">${Object.entries(regions).map(([key, name]) => `<option value="${key}" ${region === key ? 'selected' : ''}>${name}</option>`).join('')}</select></label><span id="connection-state"></span></div><div class="room-grid">${Array.from({ length: 100 }, (_, number) => `<button data-room-instance="${number}" ${number === instance ? 'class="current" aria-current="true"' : ''}>산사 ${`${number + 1}`.padStart(2, '0')}<small></small></button>`).join('')}</div>`);
  refreshRooms();
  byId('region').addEventListener('change', (event) => { region = event.target.value; join(); });
  panelContent.querySelectorAll('[data-room-instance]').forEach((button) => button.addEventListener('click', () => {
    const selection = Number(button.dataset.roomInstance);
    if (selection !== instance) { instance = selection; resetPosition(); join(); }
    else if (connected === 'full' || connected === 'offline') join();
    panel.close();
  }));
}

function showSettings() {
  const channels = [
    { key: 'ambient', title: '환경음', label: '바람과 새소리' },
    { key: 'chant', title: '염불', label: '듣고 싶을 때 나에게만 들려요.' },
    { key: 'effects', title: '효과음', label: '내 종소리와 염주·목탁 소리' },
  ];
  const prayerTime = nextPrayer();
  const channelControls = channels.map(({ key, title, label }) => {
    const chant = key === 'chant';
    const checked = chant ? personalChant : settings[`${key}On`];
    return `<section class="setting">
      <h3>${title}</h3><p>${label}</p>
      <label><input type="checkbox" data-toggle="${chant ? 'chant' : `${key}On`}" ${chant ? 'id="chant-toggle"' : ''} ${checked ? 'checked' : ''}>${chant ? '개인 염불 듣기' : `${title} 켜기`}</label>
      <label>${title} 크기 <input aria-label="${title} 크기" type="range" data-volume="${key}" min="0" max="100" value="${settings[key]}"> <output>${settings[key]}%</output></label>
      ${chant ? `<p>다음 ${prayerTime}<br>매일 05:00 · 18:00, 한국 시간</p>` : ''}
    </section>`;
  }).join('');
  showPanel('설정', `
    <h3>내가 듣는 소리</h3><p>세 가지 소리를 내 취향대로</p>
    <div class="setting"><label><input type="checkbox" id="sound-master" ${sound ? 'checked' : ''}> 기본 소리</label></div>
    ${channelControls}
    <div class="setting"><label><input type="checkbox" data-toggle="background" ${settings.background ? 'checked' : ''}> 백그라운드 재생</label></div>
    <details class="setting"><summary>음원 정보</summary><p>염불소리1·목탁2 · 김용배 · 한국저작권위원회 공유마당 · CC BY 4.0. <a href="./assets/SOUND-LICENSES.txt" target="_blank" rel="noreferrer">원본과 변경 내역</a></p></details>
    <details class="setting"><summary>불상 자료</summary><p><a href="https://www.museum.go.kr/MUSEUM/contents/M0505000000.do?relicId=1116&amp;schM=view&amp;searchId=search" target="_blank" rel="noreferrer">국립중앙박물관 소장 금동불좌상·금동보살입상(덕수2116)</a>의 좌상 3D 자료 · 공공누리 제1유형. <a href="./assets/BUDDHA-LICENSE.txt" target="_blank" rel="noreferrer">변경 내역</a></p></details>
    <details class="setting"><summary>조작 방법</summary><p>바닥 클릭 또는 방향키·WASD로 이동합니다. 드래그로 시점을 돌리고 휠이나 두 손가락으로 확대합니다. 1 절하기 · 2 목탁 · 3 합장 · 4 염주 · P 사진 찍기.</p></details>
    <button id="capture" class="panel-action">산사 사진 찍기</button>
    <p>공개 산사 체험을 바탕으로 제작한 재현 프로젝트입니다. <a href="https://sansatemple.com/" target="_blank" rel="noreferrer">원본 산사</a></p>
  `);
  byId('capture').addEventListener('click', () => { panel.close(); capture(); });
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
  stalled = 0;
  byId('stop-travel').hidden = true;
}

function resetPosition() {
  const start = point('entrance');
  stopTravel();
  player.x = start.x;
  player.z = start.z;
  player.angle = Math.PI;
  player.action = 'idle';
  world?.setRoom?.('maru');
}

function stopBowing() {
  bowStarted = 0;
  byId('bow').setAttribute('aria-pressed', false);
  byId('bow-text').textContent = '절하기';
}

function goTo(destination, fromMap = false) {
  stopBowing();
  greetUntil = 0;
  stopTravel();
  const [next, ...remaining] = world?.route?.(player, destination) ?? [destination];
  if (!next) return;
  target = { ...next, path: remaining };
  targetPlace = fromMap ? destination : undefined;
  byId('stop-travel').hidden = !fromMap;
  byId('hint').classList.add('dim');
}

function greet() {
  if (entry.hidden && !practiceMode) {
    stopTravel();
    stopBowing();
    greetUntil = performance.now() + 1750;
    audio.play('greet');
  }
}

function bow() {
  if (bowStarted) { stopBowing(); return; }
  closePractice();
  stopTravel();
  greetUntil = 0;
  const cushion = world?.nearestCushion?.(player.x, player.z);
  if (cushion && Math.hypot(cushion.x - player.x, cushion.z - player.z) < 2) {
    player.x = cushion.x;
    player.z = cushion.z;
  }
  if (player.z < 3 && Math.abs(player.x) < 6) player.angle = Math.PI;
  bowStarted = performance.now();
  totalBows = 0;
  byId('bow').setAttribute('aria-pressed', true);
  byId('bow-text').textContent = '절 멈추기';
  audio.play('bow');
}

function renderInstrument() {
  if (practiceMode !== 'beads') {
    byId('count').textContent = moktakCount;
    return;
  }
  const round = Math.floor(totalBeads / 108);
  byId('count').textContent = totalBeads % 108;
  byId('round').textContent = `${steps[round] ?? `${round + 1}번째`} 바퀴`;
  const loop = instrument.firstElementChild;
  if (loop) loop.style.transform = `rotate(${totalBeads * 18}deg)`;
}

function strike() {
  if (practiceMode === 'beads') {
    totalBeads += 1;
    audio.play(totalBeads % 108 === 0 ? 'bell' : 'bead');
    if (totalBeads % 108 === 0) status('염주 한 바퀴를 돌았어요.');
  } else if (practiceMode === 'moktak') {
    moktakCount += 1;
    audio.play('moktak');
    const wood = instrument.firstElementChild;
    wood.classList.remove('hit');
    requestAnimationFrame(() => wood.classList.add('hit'));
  }
  renderInstrument();
}

function closePractice() {
  if (!practiceMode) return;
  const previous = practiceMode;
  practiceMode = undefined;
  practice.hidden = true;
  byId('beads').setAttribute('aria-pressed', false);
  byId('moktak').setAttribute('aria-pressed', false);
  byId(previous).focus();
}

function openPractice(mode) {
  if (practiceMode === mode) { closePractice(); return; }
  stopBowing();
  stopTravel();
  practiceMode = mode;
  practice.hidden = false;
  const beads = mode === 'beads';
  practice.setAttribute('aria-label', beads ? '염주 돌리기' : '목탁 두드리기');
  byId('beads').setAttribute('aria-pressed', beads);
  byId('moktak').setAttribute('aria-pressed', !beads);
  byId('count-unit').textContent = beads ? ' / 108' : ' 번';
  byId('round').hidden = !beads;
  byId('practice-hint').textContent = beads ? '잡고 쓸어 넘기기' : '눌러서 목탁 두드리기';
  instrument.setAttribute('aria-label', beads ? '염주 한 알 굴리기' : '목탁 두드리기');
  instrument.innerHTML = beads ? `<span aria-hidden="true" class="bead-loop">${Array.from({ length: 20 }, (_, n) => {
    const angle = n * Math.PI / 10;
    return `<i style="left:${50 + Math.sin(angle) * 35}%;top:${50 + Math.cos(angle) * 39}%"></i>`;
  }).join('')}</span>` : '<span aria-hidden="true" class="moktak-art"></span>';
  renderInstrument();
  instrument.focus({ preventScroll: true });
}

function nearbyPlace() {
  const interact = byId('interact');
  const available = [point('bell'), point('pagoda'), point('hall'), point('pond')];
  const cushion = world?.nearestCushion?.(player.x, player.z);
  const closest = available.find((place) => Math.hypot(player.x - place.x, player.z - place.z) < 1.4)
    ?? (cushion?.distance < .85 ? point('hall') : undefined);
  if (closest?.id === near?.id) return;
  near = closest;
  interact.hidden = !near;
  if (near) interact.textContent = { bell: '범종 울리기', pagoda: '탑돌이', hall: '방석에 앉기', pond: '잠깐 앉기' }[near.id];
}

function interact() {
  if (!near) return;
  if (near.id === 'bell') { audio.play('bell'); status('범종 소리가 산사에 울려 퍼져요.'); }
  else if (near.id === 'pagoda') {
    const center = world?.pagoda ?? { x: near.x - 1.6, z: near.z };
    const radius = center.radius ?? 2.86;
    const circle = Array.from({ length: 12 }, (_, index) => ({ x: center.x + radius * Math.cos((index + 1) * Math.PI / 6), z: center.z + radius * Math.sin((index + 1) * Math.PI / 6) }));
    goTo(circle[0], true);
    if (target) target.path.push(...circle.slice(1));
  } else {
    stopTravel();
    stopBowing();
    if (player.action === 'sit') player.action = 'idle';
    else {
      const cushion = near.id === 'hall' ? world?.nearestCushion?.(player.x, player.z) : undefined;
      if (cushion) {
        player.x = cushion.x;
        player.z = cushion.z;
        player.angle = Math.PI;
      }
      player.action = 'sit';
    }
    byId('interact').textContent = player.action === 'sit' ? '자리에서 일어나기' : near.id === 'hall' ? '방석에 앉기' : '잠깐 앉기';
    status(player.action === 'sit' ? '잠시 앉아 쉬어가요.' : '자리에서 일어났어요.');
  }
}

function capture() {
  if (!world?.capture) return;
  const download = document.createElement('a');
  download.href = world.capture();
  download.download = `sansa-${new Date().toISOString().slice(0, 10)}.png`;
  download.click();
  status('산사 풍경을 사진으로 담았어요.');
}

function updateLabels() {
  if (!world.project) return;
  const shown = new Set();
  for (const actor of [player, ...peerList]) {
    const own = actor === player;
    const labelHeight = actor.action === 'sit' ? 1.48 : actor.action === 'bow' ? 1.25 : 2.04;
    const projected = world.project(actor.x, actor.z, labelHeight);
    if (!projected || projected.visible === false || !Number.isFinite(projected.x) || (!own && Math.hypot(actor.x - player.x, actor.z - player.z) > 11)) continue;
    shown.add(actor.id);
    let label = labels.get(actor.id);
    if (!label) {
      label = document.createElement('span');
      label.className = `nameplate${own ? '' : ' peer'}`;
      if (own) label.innerHTML = '<i>나</i>';
      label.append(document.createTextNode(nickname(actor.id)));
      byId('labels').append(label);
      labels.set(actor.id, label);
    }
    label.style.left = `${projected.x}px`;
    label.style.top = `${projected.y}px`;
  }
  for (const [id, label] of labels) if (!shown.has(id)) { label.remove(); labels.delete(id); }
}

function animate(now) {
  const dt = Math.min(.05, (now - (last || now)) / 1000);
  last = now;
  if (now - lastPrayCheck > 15000) { nextPrayer(); lastPrayCheck = now; }
  let dx = Number(keys.has('d') || keys.has('arrowright')) - Number(keys.has('a') || keys.has('arrowleft'));
  let dz = Number(keys.has('s') || keys.has('arrowdown')) - Number(keys.has('w') || keys.has('arrowup'));
  if (dx || dz) { stopTravel(); stopBowing(); }
  else if (target) {
    dx = target.x - player.x;
    dz = target.z - player.z;
    if (Math.hypot(dx, dz) < .15) {
      const path = target.path;
      if (path?.length) target = { ...path[0], path: path.slice(1) };
      else {
        if (targetPlace?.id) status(targetPlace.name);
        stopTravel();
      }
      dx = 0;
      dz = 0;
    }
  }
  if (dx || dz) {
    const length = Math.hypot(dx, dz);
    const direction = world.walkVector && !target ? world.walkVector(dx, dz) : { x: dx / length, z: dz / length };
    const limit = bounds();
    const velocity = Math.min(3.4 * dt, target ? length : Infinity);
    const desired = {
      x: Math.max(limit.minX, Math.min(limit.maxX, player.x + direction.x * velocity)),
      z: Math.max(limit.minZ, Math.min(limit.maxZ, player.z + direction.z * velocity)),
    };
    const next = world.constrainMove?.(player, desired) ?? desired;
    const motion = Math.hypot(next.x - player.x, next.z - player.z);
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
  } else if (bowStarted) {
    player.action = 'bow';
    const completed = Math.floor((now - bowStarted) / 2600);
    if (completed > totalBows) { audio.play('bow'); totalBows = completed; }
  } else if (now < greetUntil) player.action = 'greet';
  else if (player.action !== 'sit') player.action = 'idle';
  world.update(dt, player, peerList);
  updateLabels();
  nearbyPlace();
  presence?.send(player);
  frame = requestAnimationFrame(animate);
}

function start() {
  if (frame) return;
  resetPosition();
  audio.setAmbience('maru');
  updateMixer();
  nextPrayer();
  join();
  entry.hidden = true;
  byId('hint').classList.remove('dim');
  clearTimeout(hintTimer);
  hintTimer = setTimeout(() => byId('hint').classList.add('dim'), 11000);
  last = 0;
  frame = requestAnimationFrame(animate);
}

function leave() {
  closePractice();
  stopBowing();
  stopTravel();
  changeSound(false);
  toggleChant(false);
  presence?.close();
  presence = undefined;
  cancelAnimationFrame(frame);
  frame = undefined;
  byId('entry-message').textContent = '산사에서 잠깐 쉬었다 왔어요.';
  byId('progress').hidden = true;
  byId('enter').textContent = '다시 들어가기';
  byId('enter').hidden = false;
  entry.hidden = false;
  byId('enter').focus();
}

let dragging = false;
let touchDistance;
canvas.addEventListener('pointerdown', (event) => {
  canvas.setPointerCapture(event.pointerId);
  if (pointers.size === 0) dragging = false;
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  if (pointers.size > 1) dragging = true;
});
canvas.addEventListener('pointermove', (event) => {
  const previous = pointers.get(event.pointerId);
  if (!previous) return;
  const now = { x: event.clientX, y: event.clientY };
  const dx = now.x - previous.x;
  const dy = now.y - previous.y;
  if (pointers.size > 1) {
    pointers.set(event.pointerId, now);
    const [a, b] = [...pointers.values()];
    const distance = Math.hypot(a.x - b.x, a.y - b.y);
    if (touchDistance) world?.zoom((touchDistance - distance) * 5);
    touchDistance = distance;
  } else if (dragging || Math.hypot(dx, dy) > 4) {
    pointers.set(event.pointerId, now);
    dragging = true;
    world?.orbit(dx, dy);
  }
});
for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, (event) => {
  const tracked = pointers.delete(event.pointerId);
  touchDistance = undefined;
  if (tracked && !dragging && type === 'pointerup') {
    const destination = world?.moveTarget(event.clientX, event.clientY);
    if (destination) goTo(destination);
  }
});
canvas.addEventListener('wheel', (event) => { event.preventDefault(); world?.zoom(event.deltaY); }, { passive: false });

let beadStart;
let beadMoved = false;
instrument.addEventListener('pointerdown', (event) => { beadStart = event.clientY; beadMoved = false; instrument.setPointerCapture(event.pointerId); });
instrument.addEventListener('pointermove', (event) => {
  if (practiceMode !== 'beads' || beadStart === undefined) return;
  const distance = event.clientY - beadStart;
  const count = Math.trunc(Math.abs(distance) / 32);
  for (let step = 0; step < count; step += 1) strike();
  if (count) { beadStart += Math.sign(distance) * count * 32; beadMoved = true; }
});
instrument.addEventListener('pointerup', () => { beadStart = undefined; });
instrument.addEventListener('pointercancel', () => { beadStart = undefined; });
instrument.addEventListener('click', (event) => { if (!beadMoved || event.detail === 0) strike(); beadMoved = false; });
instrument.addEventListener('wheel', (event) => { if (practiceMode === 'beads') { event.preventDefault(); strike(); } }, { passive: false });

document.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (panel.open || !entry.hidden || event.ctrlKey || event.metaKey || event.altKey) return;
  if (practiceMode) {
    if (key === 'escape') closePractice();
    if (key === 'arrowdown' || key === 'arrowup') { event.preventDefault(); if (!event.repeat) strike(); }
    return;
  }
  if (['input', 'select', 'textarea'].includes(event.target.tagName?.toLowerCase())) return;
  if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) { event.preventDefault(); keys.add(key); }
  if (!event.repeat) ({ 1: bow, 2: () => openPractice('moktak'), 3: greet, 4: () => openPractice('beads'), p: capture })[key]?.();
});
document.addEventListener('keyup', (event) => keys.delete(event.key.toLowerCase()));
window.addEventListener('blur', () => keys.clear());
document.addEventListener('visibilitychange', () => { audio.setEnabled(sound && (!document.hidden || settings.background)); });
window.addEventListener('pagehide', () => presence?.close());
window.addEventListener('pageshow', (event) => { if (event.persisted && frame) join(); });

byId('stop-travel').onclick = stopTravel;
byId('interact').onclick = interact;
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
byId('panel-close').onclick = () => panel.close();
panel.addEventListener('click', (event) => { if (event.target === panel) panel.close(); });
byId('exit').onclick = leave;
byId('support').onclick = () => showPanel('공양미 보태기', '<p>원본 산사의 후원 메뉴는 공식 사이트에서 확인할 수 있어요.</p><p><a href="https://sansatemple.com/" target="_blank" rel="noreferrer">원본 산사 열기 ↗</a></p>');

async function boot() {
  byId('enter').hidden = true;
  try {
    byId('entry-message').textContent = '산사의 풍경을 불러오고 있어요.';
    byId('progress').value = 2;
    const { createWorld } = await import('./world.mjs');
    byId('progress').value = 3;
    world = createWorld(canvas, { room: 'maru' });
    byId('enter').onclick = start;
    byId('progress').value = 4;
    start();
  } catch (error) {
    console.error(error);
    byId('entry-message').textContent = '풍경을 불러오지 못했어요. 3D를 지원하는 브라우저에서 다시 시도해 주세요.';
    byId('enter').hidden = false;
    byId('enter').onclick = () => location.reload();
  }
}

boot();
