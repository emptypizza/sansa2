/* Run against a Node or Pages URL with Chrome and an external playwright-core installation. */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const [url = 'http://localhost:4173/', profile = 'desktop', output = 'verification/walk-controls'] =
  process.argv.slice(2);
const viewports = {
  desktop: { width: 1440, height: 900 },
  portrait: { width: 390, height: 844 },
  landscape: { width: 844, height: 390 },
};
assert.ok(Object.hasOwn(viewports, profile), 'Choose desktop, portrait or landscape');
const viewport = viewports[profile],
  mobile = profile !== 'desktop';
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome', headless: true });
const context = await browser.newContext({
  viewport,
  locale: 'ko-KR',
  deviceScaleFactor: 1,
  isMobile: mobile,
  hasTouch: mobile,
});
const page = await context.newPage(),
  cdp = await context.newCDPSession(page);
const checks = [],
  issues = [],
  api = [];
const record = (name, details) => {
  checks.push({ name, ...details });
  console.log(name, details ?? '');
};
const wait = (predicate, arg, timeout = 15000) => page.waitForFunction(predicate, arg, { timeout });
const state = () => page.evaluate(() => window.controlRead());
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const tap = (selector) => (mobile ? page.locator(selector).tap() : page.locator(selector).click());
const sleep = (ms) => page.waitForTimeout(ms);
const screenshot = (name) =>
  page.screenshot({ path: join(output, profile + '-' + name + '.jpg'), type: 'jpeg', quality: 86 });
page.on('pageerror', (e) => issues.push(e.message));
page.on('response', (r) => {
  if (r.status() >= 400) issues.push(r.status() + ' ' + r.url());
});
page.on('request', (r) => {
  if (new URL(r.url()).pathname.includes('/api/')) api.push(r.url());
});

// Read live state from the actual app. All game actions below go through browser input.
async function observe() {
  let scriptId;
  cdp.on('Debugger.scriptParsed', (s) => {
    if (s.url.split('?')[0].endsWith('/app.mjs')) scriptId = s.scriptId;
  });
  await cdp.send('Debugger.enable');
  const source = await cdp.send('Debugger.getScriptSource', { scriptId });
  const lineNumber = source.scriptSource.split('\n').findIndex((s) => s.startsWith('function animate(')) + 1;
  const paused = new Promise((resolve) => cdp.once('Debugger.paused', resolve));
  const { breakpointId } = await cdp.send('Debugger.setBreakpoint', { location: { scriptId, lineNumber } });
  const { callFrames } = await paused;
  const result = await cdp.send('Debugger.evaluateOnCallFrame', {
    callFrameId: callFrames[0].callFrameId,
    expression: `window.controlRead=()=>{const g=world.guide;return {
      x:player.x,z:player.z,t:performance.now(),walking:player.action==='walk',travelling:!!target,
      yaw:Math.atan2(world.project(player.x,player.z+.05,1).x-world.project(player.x,player.z,1).x,world.project(player.x+.05,player.z,1).x-world.project(player.x,player.z,1).x),
      near:near?.id,seat:player.seat,guide:world.project(g.x,g.z,1),aim:world.project(g.approach.x,g.approach.z,.05),
      height:Math.abs(world.project(player.x,player.z,1.7).y-world.project(player.x,player.z,.04).y)
    }}`,
  });
  await cdp.send('Debugger.removeBreakpoint', { breakpointId });
  await cdp.send('Debugger.resume');
  await cdp.send('Debugger.disable');
  assert.ok(!result.exceptionDetails);
}
async function freshEntry() {
  await tap('#exit');
  await tap('#enter');
  await wait(() => !!window.controlRead().guide.visible);
  await sleep(250);
}
async function stationary(label) {
  const a = await state();
  await sleep(190);
  const b = await state();
  assert.ok(distance(a, b) < 0.025 && !b.travelling, label + ' left movement or a path active');
  return b;
}
async function key(type, code, key, text) {
  let vk = code.startsWith('Key')
    ? code.charCodeAt(3)
    : { ArrowUp: 38, ArrowDown: 40, ArrowLeft: 37, ArrowRight: 39 }[code];
  await cdp.send('Input.dispatchKeyEvent', {
    type,
    code,
    key,
    windowsVirtualKeyCode: vk,
    nativeVirtualKeyCode: vk,
    ...(text ? { text, unmodifiedText: text } : {}),
  });
}
async function hold(code, keyValue, upValue = keyValue) {
  const from = await state();
  await key('rawKeyDown', code, keyValue);
  await sleep(320);
  await key('keyUp', code, upValue);
  const to = await stationary(code);
  return { dx: to.x - from.x, dz: to.z - from.z };
}
// A separate document can receive genuine window blur even in headless Chrome.
// This temporary focus target takes no game input and is removed before play resumes.
async function focusAnotherDocument() {
  await page.evaluate(() => {
    window.controlBlurred = false;
    window.addEventListener(
      'blur',
      (e) => {
        window.controlBlurred = e.isTrusted;
      },
      { once: true },
    );
    const frame = document.createElement('iframe');
    frame.id = 'control-focus-fixture';
    frame.style.cssText = 'position:fixed;z-index:999999;right:10px;top:35%;width:110px;height:42px';
    frame.srcdoc = '<button type="button">Focus</button>';
    document.body.append(frame);
  });
  await page.frameLocator('#control-focus-fixture').locator('button').click();
  await wait(() => window.controlBlurred);
  await page.locator('#control-focus-fixture').evaluate((frame) => frame.remove());
}
async function keyboard() {
  const motions = {};
  for (const [code, ko, english] of [
    ['KeyW', 'ㅈ', 'w'],
    ['KeyS', 'ㄴ', 's'],
    ['KeyA', 'ㅁ', 'a'],
    ['KeyD', 'ㅇ', 'd'],
  ]) {
    motions[code] = await hold(code, ko, english);
  }
  assert.ok(
    motions.KeyW.dz < -0.6 && motions.KeyS.dz > 0.6 && motions.KeyA.dx < -0.6 && motions.KeyD.dx > 0.6,
    'Korean key values follow four physical directions',
  );
  const englishDown = await hold('KeyW', 'w', 'ㅈ');
  assert.ok(englishDown.dz < -0.6);
  record('Korean WASD and English/Korean release changes', { motions });
  const processDown = await hold('KeyW', 'Process', 'w');
  assert.ok(processDown.dz < -0.6, 'IME Process key resolves to the physical key');
  await key('rawKeyDown', 'KeyD', 'ㅇ');
  await sleep(140);
  await focusAnotherDocument();
  await stationary('trusted window blur with D held');
  await key('keyUp', 'KeyD', 'd');
  record('IME Process key and trusted window blur stop');

  await key('rawKeyDown', 'KeyW', 'ㅈ');
  await key('rawKeyDown', 'ArrowUp', 'ArrowUp');
  await key('keyUp', 'KeyW', 'ㅈ');
  const a = await state();
  await sleep(310);
  await key('keyUp', 'ArrowUp', 'ArrowUp');
  const b = await stationary('Arrow release');
  assert.ok(distance(a, b) > 0.6, 'Arrow remains active after releasing W');
  record('W plus Up independently release', { stillMoved: distance(a, b) });

  await key('rawKeyDown', 'KeyW', 'ㅈ');
  await sleep(140);
  await tap('#places');
  await key('keyUp', 'KeyW', 'w');
  await stationary('map opened with key held');
  await page.keyboard.press('Escape');
  await stationary('map close');
  const cards = await page.evaluate(() => ({
    panel: document.querySelector('#panel').open,
    focus: document.activeElement.id,
  }));
  assert.ok(!cards.panel && cards.focus, 'Closed map restores focus');
  record('map focus and held key release', cards);

  await tap('#places');
  await tap('[data-place="cafe"]');
  await wait(() => !window.controlRead().travelling && window.controlRead().near === 'cafe', null, 65000);
  await tap('#interact');
  await tap('#solo-invite, #coffee-invite');
  const field = page.locator('#invite-note');
  await field.click();
  const before = await state();
  for (const [code, jamo] of [
    ['KeyW', 'ㅈ'],
    ['KeyA', 'ㅁ'],
    ['KeyS', 'ㄴ'],
    ['KeyD', 'ㅇ'],
  ]) {
    await key('keyDown', code, jamo, jamo);
    await key('keyUp', code, jamo);
  }
  await cdp.send('Input.imeSetComposition', { text: '산사', selectionStart: 2, selectionEnd: 2 });
  await cdp.send('Input.insertText', { text: '산사' });
  assert.equal(await field.inputValue(), 'ㅈㅁㄴㅇ산사');
  await stationary('invitation typing');
  assert.ok(distance(before, await state()) < 0.025);
  await page.keyboard.press('Escape');
  record('invitation textarea preserves Hangul composition', { text: 'ㅈㅁㄴㅇ산사' });
}
const point = (id, x, y) => ({ id, x: Math.round(x), y: Math.round(y), radiusX: 4, radiusY: 4, force: 0.6 });
const touch = (type, ...points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
const hidden = () => page.locator('#walk-stick').isHidden();
const { width, height } = viewport;
const origin = point(1, width * 0.24, height * 0.59),
  right = point(2, width * 0.74, height * 0.52);
const shift = (p, dx, dy) => point(p.id, p.x + dx, p.y + dy);
async function speedSample() {
  const a = await state();
  await sleep(370);
  const b = await state();
  return (distance(a, b) * 1000) / (b.t - a.t);
}
async function touchLayout() {
  const report = await page.evaluate(() => {
    const ring = document.querySelector('#walk-stick'),
      knob = document.querySelector('#walk-stick-knob');
    const bounds = ring.getBoundingClientRect(),
      thumb = knob.getBoundingClientRect();
    const hits = [...document.querySelectorAll('#game button')]
      .filter((b) => b.checkVisibility())
      .filter((b) => {
        const r = b.getBoundingClientRect();
        return (
          r.left < bounds.right && r.right > bounds.left && r.top < bounds.bottom && r.bottom > bounds.top
        );
      })
      .map((b) => b.id);
    return {
      centerX: (bounds.left + bounds.right) / 2,
      centerY: (bounds.top + bounds.bottom) / 2,
      thumbX: (thumb.left + thumb.right) / 2,
      thumbY: (thumb.top + thumb.bottom) / 2,
      hits,
      scroll: document.documentElement.scrollWidth,
    };
  });
  assert.ok(
    Math.abs(report.centerX - origin.x) < 2 && Math.abs(report.centerY - origin.y) < 2,
    'Ring origin matches contact',
  );
  assert.deepEqual(report.hits, [], 'Pad covers no HUD controls at walking contact');
  assert.equal(report.scroll, width);
  return report;
}
async function touchControls() {
  assert.ok(await hidden());
  const start = await state();
  await touch('touchStart', origin);
  await page.locator('#walk-stick').waitFor();
  await touchLayout();
  await touch('touchMove', shift(origin, 3, -3));
  await sleep(190);
  assert.ok(distance(start, await state()) < 0.015, 'Dead zone remains still');
  await touch('touchMove', shift(origin, 0, -21));
  await wait(() => window.controlRead().walking);
  const slow = await speedSample();
  await touch('touchMove', shift(origin, 0, -70));
  const full = await speedSample();
  assert.ok(
    slow > 0.3 && slow < full * 0.7 && full > 2.6 && full < 3.9,
    'Small displacement scales walking speed',
  );
  const layout = await touchLayout();
  assert.ok(
    Math.abs(layout.thumbY - layout.centerY) < 53 && layout.thumbY < layout.centerY - 15,
    'Thumb stays inside travel range',
  );
  await screenshot('walk');
  await touch('touchEnd');
  assert.ok(await hidden());
  await stationary('stick up');
  record('floating origin, dead zone, analog strength and release', { slow, full, layout });

  await freshEntry();
  await touch('touchStart', origin);
  await touch('touchMove', shift(origin, 43, -43));
  await wait(() => window.controlRead().walking);
  const diagonal = await speedSample();
  assert.ok(diagonal > full * 0.8 && diagonal < full * 1.2, 'Diagonal speed stays capped');
  const beforeOrbit = await state();
  const left = shift(origin, 43, -43);
  await touch('touchStart', left, right);
  for (let i = 1; i <= 6; i++) {
    await touch('touchMove', left, shift(right, -12 * i, 0));
    await sleep(35);
  }
  const afterOrbit = await state();
  assert.ok(!(await hidden()) && afterOrbit.walking);
  const yawDelta =
    (Math.abs(
      Math.atan2(Math.sin(afterOrbit.yaw - beforeOrbit.yaw), Math.cos(afterOrbit.yaw - beforeOrbit.yaw)),
    ) *
      180) /
    Math.PI;
  assert.ok(
    distance(beforeOrbit, afterOrbit) > 0.4 && yawDelta > 8,
    'Simultaneous orbit and walk: ' + yawDelta + ' degrees',
  );
  await touch('touchCancel');
  assert.ok(await hidden());
  await stationary('touch cancel');
  record('diagonal cap, dual-thumb orbit while walking and cancellation', {
    diagonal,
    cameraTurnDegrees: yawDelta,
  });

  await freshEntry();
  const beforeZoom = await state();
  await touch('touchStart', origin);
  await touch('touchStart', origin, right);
  assert.ok(await hidden(), 'Two fingers before commitment change to pinch');
  for (let i = 1; i <= 4; i++) await touch('touchMove', shift(origin, -i * 9, 0), shift(right, i * 9, 0));
  await touch('touchEnd');
  await sleep(400);
  const zoomed = await stationary('pinch');
  assert.ok(
    distance(beforeZoom, zoomed) < 0.025 && Math.abs(zoomed.height / beforeZoom.height - 1) > 0.045,
    'Pinch zooms without moving',
  );
  record('two-finger pinch without walking', { avatarPixelHeight: [beforeZoom.height, zoomed.height] });

  await freshEntry();
  const beforeLook = await state();
  await touch('touchStart', right);
  await touch('touchMove', shift(right, -80, 0));
  await touch('touchEnd');
  await sleep(330);
  const looked = await stationary('right drag');
  assert.ok(Math.abs(looked.guide.x - beforeLook.guide.x) > 20 && distance(looked, beforeLook) < 0.025);
  record('right-only camera drag', { viewShift: looked.guide.x - beforeLook.guide.x });
  await freshEntry();
  await touch('touchStart', origin);
  await touch('touchMove', shift(origin, 0, -53));
  await wait(() => window.controlRead().walking);
  await focusAnotherDocument();
  assert.ok(await hidden());
  await stationary('trusted window blur with stick held');
  await touch('touchEnd');
  record('trusted blur clears held stick without a tap');

  await freshEntry();
  const beforeTap = await state();
  // A short left-side tap projects to the ground and requests a real route.
  await page.touchscreen.tap(origin.x, origin.y);
  await wait(() => window.controlRead().travelling);
  await sleep(260);
  assert.ok(distance(beforeTap, await state()) > 0.35);
  assert.ok(await hidden());
  await freshEntry();
  await touch('touchStart', origin);
  await touch('touchMove', shift(origin, 0, -62));
  await wait(() => window.controlRead().near === 'guide', null, 7000);
  await touch('touchEnd');
  await stationary('release near guide');
  await tap('#interact');
  await page.locator('#guide-hall').waitFor();
  assert.ok(await hidden());
  await screenshot('guide');
  await tap('#guide-hall');
  await wait(() => window.controlRead().travelling);
  await tap('#stop-travel');
  await stationary('cancel guide travel');
  await tap('#beads');
  await page.locator('#practice-object').waitFor();
  await tap('#practice-object');
  assert.ok(await hidden());
  await tap('#practice-close');
  await stationary('practice close');
  record('tap-to-walk, joystick approach, guide route cancellation, practice and focus', {
    focus: await page.evaluate(() => document.activeElement.id),
  });
}
try {
  await mkdir(output, { recursive: true });
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#entry', { state: 'hidden', timeout: 45000 });
  await sleep(350);
  await observe();
  if (mobile) await touchControls();
  else await keyboard();
  const solo = await page.evaluate(async () => (await import('./runtime-mode.mjs')).SOLO_MODE);
  if (solo) assert.equal(api.length, 0);
  assert.deepEqual(issues, []);
  await writeFile(
    join(output, profile + '.json'),
    JSON.stringify(
      {
        url,
        profile,
        viewport,
        browser: browser.version(),
        deviceScaleFactor: 1,
        checks,
        apiRequests: api.length,
        pageAndHttpErrors: issues,
      },
      null,
      2,
    ) + '\n',
  );
} catch (e) {
  console.error(e);
  console.error(await state().catch(() => null));
  await screenshot('failure').catch(() => {});
  process.exitCode = 1;
} finally {
  await browser.close();
}
