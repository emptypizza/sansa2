/*
 * Drive the real game through Chromium's keyboard, pointer and touchscreen.
 * Install playwright-core separately, or point PLAYWRIGHT_MODULE at its ESM entry.
 * Chrome DevTools reads live coordinates solely to aim input and verify outcomes.
 */
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright-core');

const [
  url = 'http://localhost:4173/',
  profile = 'desktop',
  output = 'verification/first-walk',
  task = 'route',
] = process.argv.slice(2);
assert.ok(['desktop', 'mobile'].includes(profile), 'Choose desktop or mobile');
const mobile = profile === 'mobile';
const viewport = mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 };
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || 'chrome',
  headless: true,
  args: ['--disable-background-timer-throttling', '--disable-renderer-backgrounding'],
});
const context = await browser.newContext({
  viewport,
  hasTouch: mobile,
  isMobile: mobile,
  deviceScaleFactor: 1,
});
const page = await context.newPage();
page.setDefaultTimeout(16000);
const client = await context.newCDPSession(page);
const errors = [],
  failures = [],
  api = [],
  responses = new Map(),
  checks = [];
page.on('pageerror', (error) => errors.push(error.message));
page.on('response', (res) => {
  const path = new URL(res.url()).pathname;
  responses.set(path, res.status());
  if (res.status() >= 400 && !path.endsWith('/favicon.ico')) failures.push([path, res.status()]);
});
page.on('request', (req) => {
  if (/\/api\//.test(new URL(req.url()).pathname)) api.push(req.method() + ' ' + new URL(req.url()).pathname);
});
const tap = (selector) => (mobile ? page.locator(selector).tap() : page.locator(selector).click());
const aim = ({ x, y }) => (mobile ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
const wait = (callback, arg, timeout = 30000) => page.waitForFunction(callback, arg, { timeout });
const record = (name, details) => {
  checks.push({ name, details });
  console.log(name, details ?? '');
};
const shot = (name) =>
  page.screenshot({
    path: join(output, 'after-' + profile + '-' + name + '.jpg'),
    type: 'jpeg',
    quality: 89,
  });
const map = async (id) => {
  await tap('#places');
  await tap('[data-place="' + id + '"]');
};
const frameSample = () =>
  page.evaluate(async () => {
    const times = [];
    await new Promise((resolve) => {
      const tick = (t) => {
        times.push(t);
        if (times.length === 121) resolve();
        else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    const intervals = times
      .slice(1)
      .map((time, i) => time - times[i])
      .sort((a, b) => a - b);
    const round = (n) => Math.round(n * 100) / 100;
    return {
      frames: 120,
      fps: round(120000 / (times[120] - times[0])),
      medianMs: round(intervals[59]),
      p95Ms: round(intervals[113]),
    };
  });
const idleTravel = () => wait(() => !window.walkRead().travelling, null, 120000);
const getState = () => page.evaluate(() => window.walkRead());

async function observeRuntime() {
  let appId;
  client.on('Debugger.scriptParsed', (script) => {
    if (script.url.split('?')[0].endsWith('/app.mjs')) appId = script.scriptId;
  });
  await client.send('Debugger.enable');
  assert.ok(appId, 'app.mjs script loaded');
  const { scriptSource } = await client.send('Debugger.getScriptSource', { scriptId: appId });
  const lineNumber = scriptSource.split('\n').findIndex((line) => line.startsWith('function animate(')) + 1;
  const paused = new Promise((resolve) => client.once('Debugger.paused', resolve));
  const { breakpointId } = await client.send('Debugger.setBreakpoint', {
    location: { scriptId: appId, lineNumber },
  });
  const { callFrames } = await paused;
  const result = await client.send('Debugger.evaluateOnCallFrame', {
    callFrameId: callFrames[0].callFrameId,
    expression: `window.walkRead = () => ({
      x:player.x, z:player.z, action:player.action, seat:player.seat, bows:player.bows, bow:bowSession?.phase,
      travelling:!!target, pagoda:pagodaWalk?.phase, near:near?.id, practice:practiceMode,
      guide:world.guide ? world.project(world.guide.x, world.guide.z, .9) : null,
      guideGround:world.guide ? world.project(world.guide.approach.x, world.guide.approach.z, .04) : null,
      seat104:(() => {
        const seat = POND_BENCHES[2].slots[0], screen = world.project(seat.x,seat.z,.54);
        return {...screen, target:document.elementFromPoint(screen.x,screen.y)?.id, hit:world.pickPondSeat(screen.x,screen.y), approach:seat.approach};
      })(),
      localScreen:world.project(player.x,player.z,1.1), hall:world.destinations.hall,
      pond:world.destinations.pond, river:world.destinations.river
    })`,
  });
  await client.send('Debugger.removeBreakpoint', { breakpointId });
  await client.send('Debugger.resume');
  await client.send('Debugger.disable');
  assert.ok(!result.exceptionDetails, result.exceptionDetails?.text);
}
async function layout() {
  const result = await page.evaluate(() => {
    const rect = (el) => {
      const { left, right, top, bottom } = el.getBoundingClientRect();
      return {
        id: el.id || el.textContent,
        label: el.parentElement.id === 'labels',
        left,
        right,
        top,
        bottom,
      };
    };
    const bounds = [...document.querySelectorAll('#game button, #labels > *')]
      .filter((el) => el.checkVisibility() && !el.closest('[hidden]'))
      .map(rect);
    const clipped = bounds
      .filter((r) => r.right > innerWidth + 1 || r.left < -1 || r.top < -1 || r.bottom > innerHeight + 1)
      .map((r) => r.id);
    const labelOverlaps = bounds.flatMap((a, i) =>
      bounds
        .slice(i + 1)
        .filter(
          (b) =>
            (a.label || b.label) &&
            a.left < b.right &&
            a.right > b.left &&
            a.top < b.bottom &&
            a.bottom > b.top,
        )
        .map((b) => [a.id, b.id]),
    );
    return { width: innerWidth, scroll: document.documentElement.scrollWidth, clipped, labelOverlaps };
  });
  assert.equal(result.width, result.scroll);
  assert.deepEqual(result.clipped, []);
  assert.deepEqual(result.labelOverlaps, []);
}
const destDistance = (s, p) => Math.hypot(s.x - p.x, s.z - p.z);
async function route() {
  await observeRuntime();
  await shot('entry');
  await layout();
  assert.equal(await page.getAttribute('#sound', 'aria-pressed'), 'false');
  const start = await getState();
  assert.ok(start.guide?.visible, 'Guide appears in opening frame');
  if (task === 'route-manual') {
    if (mobile) {
      const point = { id: 1, x: 90, y: viewport.height * .68 };
      await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
      await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ ...point, x: point.x - 12, y: point.y - 60 }] });
    } else {
      await client.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', code: 'KeyW', key: 'ㅈ', windowsVirtualKeyCode: 87 });
    }
    await wait(() => window.walkRead().near === 'guide', null, 7000);
    if (mobile) await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    else await client.send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'KeyW', key: 'w', windowsVirtualKeyCode: 87 });
    await wait(() => window.walkRead().action === 'idle');
    assert.equal((await getState()).travelling, false);
    record('manual walk from the entrance to Dodam', { input: mobile ? 'touch stick' : 'ㅈ / KeyW' });
  } else await aim(start.guideGround);
  await wait(() => window.walkRead().near === 'guide');
  await idleTravel();
  const guidePosition = await getState();
  await (mobile ? tap('#greet') : page.keyboard.press('3'));
  await wait(() => window.walkRead().action === 'greet');
  assert.ok(await page.locator('#interact').isHidden(), 'Greeting suspends nearby action');
  if (mobile) await aim((await getState()).guide);
  else await page.keyboard.press('f');
  assert.ok(!(await page.locator('#panel').isVisible()), 'No dialog interrupts greeting');
  assert.equal((await getState()).travelling, false);
  await wait(() => window.walkRead().action !== 'greet' && window.walkRead().near === 'guide');
  assert.ok(destDistance(guidePosition, await getState()) < 0.01, 'Greet and talk inputs did not move');
  record('greeting completes before guide interaction');
  const greetGuide = async () => {
    await wait(() => window.walkRead().near === 'guide');
    await (mobile ? tap('#interact') : page.keyboard.press('f'));
  };
  assert.equal(await page.locator('#interact').innerText(), '말 걸기');
  await wait(() => document.querySelector('#labels .target:not([hidden]) small')?.textContent === '말 걸기');
  await layout();
  await greetGuide();
  await page.locator('#guide-hall').waitFor();
  assert.equal((await getState()).bow, undefined);
  await wait(() => ![...document.querySelectorAll('#labels > *')].some((el) => el.checkVisibility()));
  await shot('dialog');
  await (mobile ? tap('#panel-close') : page.keyboard.press('Escape'));
  assert.ok(!(await page.locator('#panel').isVisible()));
  await wait(() => document.activeElement.checkVisibility() && !document.activeElement.closest('dialog'));
  const closedFocus = await page.evaluate(() => document.activeElement.id);
  await greetGuide();
  await tap('#guide-hall');
  await wait(() => window.walkRead().travelling);
  await (mobile ? tap('#stop-travel') : page.keyboard.press('Escape'));
  assert.equal((await getState()).travelling, false);
  await greetGuide();
  await tap('#guide-hall');
  await idleTravel();
  let state = await getState();
  assert.ok(destDistance(state, state.hall) < 0.45, 'Hall route arrived');
  await page.waitForTimeout(650);
  await shot('hall');
  await layout();
  assert.match(await page.locator('#interact').innerText(), /방석|앉기/);
  if (!mobile) {
    const local = state.localScreen;
    await page.mouse.move(local.x, local.y - 100);
    await page.mouse.down();
    await page.mouse.move(local.x + 245, local.y - 182, { steps: 15 });
    await page.mouse.up();
    await page.mouse.wheel(0, -180);
    await page.waitForTimeout(250);
    await layout();
    const turned = (await getState()).localScreen;
    assert.ok(turned.visible && turned.x > 0 && turned.x < viewport.width, 'Orbit keeps avatar in view');
    record('hall eave orbit and wheel', { avatar: turned });
  }
  await tap('#interact');
  await wait(() => Number.isInteger(window.walkRead().seat));
  const cushion = (await getState()).seat;
  assert.ok(cushion < 100);
  await (mobile ? tap('#bow') : page.keyboard.press('e'));
  await wait(() => window.walkRead().bow === 'active');
  assert.equal((await getState()).action, 'bow');
  await wait(() => window.walkRead().bows > 0);
  if (!mobile) await page.keyboard.press('f');
  assert.ok(!(await page.locator('#panel').isVisible()));
  await (mobile ? tap('#beads') : page.keyboard.press('2'));
  await page.locator('#practice-object').waitFor();
  const prev = Number(await page.locator('#count').textContent());
  await tap('#practice-object');
  assert.equal(Number(await page.locator('#count').textContent()), prev + 1);
  await (mobile ? tap('#practice-close') : page.keyboard.press('Escape'));
  assert.ok(!(await page.locator('#practice').isVisible()));
  record('guide round trip, cancel, hall cushion, bow and bead', { closedFocus, cushion });

  await map('pond');
  await idleTravel();
  state = await getState();
  assert.ok(destDistance(state, state.pond) < 0.5, 'Map pond destination arrived');
  assert.match(await page.locator('#interact').innerText(), /앉|쉬/);
  await tap('#interact');
  await page.waitForSelector('#pond-capture', { timeout: 20000 });
  await page.waitForTimeout(1450);
  await shot('bench');
  await layout();
  const sitting = await getState();
  const pending = page.waitForEvent('download');
  await (mobile ? tap('#pond-capture') : page.keyboard.press('p'));
  const download = await pending;
  const photoPath = join(output, 'pond-' + profile + '.png');
  await download.saveAs(photoPath);
  const bytes = await readFile(photoPath);
  assert.equal(bytes.subarray(1, 4).toString(), 'PNG');
  assert.ok(bytes.length > 12000);
  await tap('#interact');
  await wait(() => window.walkRead().seat == null);
  const standing = await getState();
  assert.ok(destDistance(standing, sitting) < 2, 'Stand near original bench');
  record('pond route, photo download and stand', {
    seat: sitting.seat,
    pixelWidth: bytes.readUInt32BE(16),
    pixelHeight: bytes.readUInt32BE(20),
    bytes: bytes.length,
  });
}
async function sharedRouteBenchmark() {
  await observeRuntime();
  await map('pond');
  await idleTravel();
  await page.waitForTimeout(1000);
  for (let i = 0; i < 32; i++) {
    const { seat104 } = await getState();
    if (seat104.visible && seat104.target === 'world' && seat104.hit === 104) {
      await aim(seat104);
      break;
    }
    await page.mouse.move(viewport.width * 0.5, 380);
    await page.mouse.down();
    await page.mouse.move(viewport.width * 0.5 + 105, 380, { steps: 12 });
    await page.mouse.up();
    await page.waitForTimeout(270);
  }
  await page.locator('#pond-capture').waitFor();
  assert.equal((await getState()).seat, 104);
  await tap('#interact');
  await wait(() => window.walkRead().seat == null);
  await page.waitForTimeout(1600);
  const start = await getState();
  assert.ok(destDistance(start, start.seat104.approach) < 0.00001, 'Known seat 104 standing coordinate');
  await map('river');
  const frames = await frameSample(),
    end = await getState();
  assert.ok(end.travelling && destDistance(start, end) > 2, 'Measured while walking');
  record('from standing point of seat 104 toward southern bridge', {
    from: { x: start.x, z: start.z },
    toAfter120Frames: { x: end.x, z: end.z },
    ...frames,
  });
}
async function checkReentryControls() {
  const start = await getState();
  if (mobile) {
    const points = (dx) =>
      [-1, 1].map((sign, i) => ({ id: i, x: viewport.width * 0.5 + sign * dx, y: viewport.height * 0.55 }));
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points(25) });
    for (const delta of [35, 45, 65, 80])
      await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: points(delta) });
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(350);
    assert.ok(destDistance(start, await getState()) < 0.01, 'Pinch does not walk');
    record('two-finger zoom without locomotion');
    return;
  }
  await page.keyboard.down('ArrowUp');
  await wait(() => window.walkRead().near === 'guide', null, 6000);
  await page.keyboard.up('ArrowUp');
  await page.keyboard.press('f');
  await page.locator('#guide-hall').waitFor();
  await page.keyboard.press('Escape');
  let maxTurn = 0;
  for (const key of ['s', 'a']) {
    const p = await getState();
    await page.keyboard.down(key);
    await page.waitForTimeout(430);
    const q = await getState();
    await page.waitForTimeout(430);
    await page.keyboard.up(key);
    const r = await getState();
    const m = destDistance(p, q) * destDistance(q, r);
    assert.ok(m > 0.4, 'Both intervals moved');
    const dot = ((q.x - p.x) * (r.x - q.x) + (q.z - p.z) * (r.z - q.z)) / m;
    const degrees = (Math.acos(Math.max(-1, Math.min(1, dot))) * 180) / Math.PI;
    assert.ok(degrees < 12, 'A held backward or sideways key keeps its heading');
    maxTurn = Math.max(maxTurn, degrees);
  }
  record('guide reached by arrow key, sustained side and back movement', {
    maxTurnDegrees: Math.round(maxTurn * 100) / 100,
  });
}
async function extras() {
  await page.evaluate(async () => {
    const r = await import('./river-layout.mjs'),
      p = await import('./pond-layout.mjs');
    window.bridgeTrace = { samples: 0, crossings: {}, waterOffBridge: 0 };
    window.bridgeWatch = setInterval(() => {
      const { x, z } = window.walkRead(),
        bridge = r.riverBridgeAt(x, z);
      const t = window.bridgeTrace;
      t.samples++;
      if (bridge && r.isRiverWater(x, z)) t.crossings[bridge.id] = (t.crossings[bridge.id] || 0) + 1;
      if (r.isRiverBlocked(x, z) || !p.pondAllowsWalking(x, z)) t.waterOffBridge++;
    }, 90);
  });
  await map('river');
  await idleTravel();
  const state = await getState();
  assert.ok(destDistance(state, state.river) < 0.5, 'River trail arrived');
  const trace = await page.evaluate(() => {
    clearInterval(window.bridgeWatch);
    return window.bridgeTrace;
  });
  const south = await page.evaluate(async () => (await import('./river-layout.mjs')).RIVER_BRIDGES.at(-1).id);
  assert.deepEqual(Object.keys(trace.crossings), [south]);
  assert.equal(trace.waterOffBridge, 0);
  record('southern river bridge', trace);
  await map('pagoda');
  await wait(() => window.walkRead().pagoda === 'circling', null, 120000);
  await tap('#interact');
  assert.equal((await getState()).pagoda, undefined);
  await page.keyboard.press('3');
  await wait(() => window.walkRead().action === 'greet');
  await tap('#sound');
  assert.equal(await page.getAttribute('#sound', 'aria-pressed'), 'true');
  await page.keyboard.press('5');
  await tap('#practice-object');
  await tap('#practice-close');
  await tap('#chant');
  await page.waitForTimeout(800);
  const proto = await client.send('Runtime.evaluate', { expression: 'HTMLAudioElement.prototype' });
  const objects = await client.send('Runtime.queryObjects', { prototypeObjectId: proto.result.objectId });
  const track = await client.send('Runtime.callFunctionOn', {
    objectId: objects.objects.objectId,
    returnByValue: true,
    functionDeclaration:
      'function(){return this.filter(el=>el.src.includes("temple-chant.mp3")).map(el=>({readyState:el.readyState,playing:!el.paused,time:el.currentTime}));}',
  });
  const audioState = {
    chantTrack: track.result.value,
    files: [...responses].filter(([p]) => p.endsWith('.mp3')),
  };
  assert.ok(
    audioState.chantTrack.some((track) => track.playing && track.time > 0 && track.readyState >= 2),
    'Chant media plays',
  );
  assert.ok(
    audioState.files.some(([p, status]) => p.endsWith('/moktak.mp3') && status === 200),
    'Moktak sample loaded',
  );
  await tap('#chant');
  await tap('#sound');
  record('pagoda circling and stop, greet, moktak, audio', audioState);
}
try {
  await mkdir(output, { recursive: true });
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#entry', { state: 'hidden', timeout: 45000 });
  await page.waitForTimeout(1000);
  const renderer = await page.evaluate(() => {
    const g = document.querySelector('#world').getContext('webgl2');
    return g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL);
  });
  if (task === 'benchmark-shared') await sharedRouteBenchmark();
  else if (task === 'benchmark') {
    record('entry stationary', await frameSample());
    await map('hall');
    record('first 120 frames walking from entry to hall', await frameSample());
  } else {
    await route();
    if (!mobile) await extras();
    await tap('#exit');
    await tap('#enter');
    await wait(() => window.walkRead().guide?.visible && window.walkRead().seat == null);
    await checkReentryControls();
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#entry', { state: 'hidden' });
    const solo = await page.evaluate(async () => (await import('./runtime-mode.mjs')).SOLO_MODE);
    if (solo) assert.equal(api.length, 0, 'Static mode made API requests');
    else
      assert.ok(
        api.some((request) => request.includes('/api/presence')),
        'Node SSE connected',
      );
    assert.deepEqual(errors, []);
    assert.deepEqual(failures, []);
    record('re-entry and refresh', {
      apiRequests: api.length,
      pageErrors: errors.length,
      failedResources: failures.length,
    });
  }
  const result = {
    url,
    profile,
    viewport,
    deviceScaleFactor: 1,
    browser: browser.version(),
    renderer,
    checks,
    assets: [...responses.keys()]
      .filter((p) => /\.(glb|mp3|m4a|ogg|webp|jpe?g|png)$/i.test(p))
      .map((p) => ({ path: p, status: responses.get(p) })),
  };
  await writeFile(join(output, profile + '-' + task + '.json'), JSON.stringify(result, null, 2) + '\n');
} catch (error) {
  console.error(error);
  console.error(
    await page
      .evaluate(() => ({
        state: window.walkRead?.(),
        focus: document.activeElement.id,
        panel: document.querySelector('#panel-title')?.textContent,
        action: document.querySelector('#interact')?.textContent,
      }))
      .catch(() => null),
  );
  await page.screenshot({ path: join(output, 'failure-' + profile + '.jpg') }).catch(() => {});
  process.exitCode = 1;
} finally {
  await browser.close();
}
