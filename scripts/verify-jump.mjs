// Chrome sends all gameplay input. A read-only probe records the player and the rendered avatar each frame.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const [url = 'http://127.0.0.1:4173/', profile = 'desktop', output = '/tmp/sansa-jump'] = process.argv.slice(2);
const viewports = {
  desktop: { width: 1440, height: 900 },
  portrait: { width: 390, height: 844 },
  landscape: { width: 844, height: 390 },
};
assert.ok(Object.hasOwn(viewports, profile), 'Choose desktop, portrait or landscape');
const viewport = viewports[profile], mobile = profile !== 'desktop';
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' });
const context = await browser.newContext({ viewport, deviceScaleFactor: 1, hasTouch: mobile, isMobile: mobile, locale: 'ko-KR' });
const page = await context.newPage(), cdp = await context.newCDPSession(page);
const issues = [], checks = [];
page.on('pageerror', e => issues.push(e.message));
page.on('response', res => { if (res.status() >= 400) issues.push(res.status() + ' ' + res.url()); });
const wait = (fn, timeout = 6000) => page.waitForFunction(fn, null, { timeout });
const tap = selector => mobile ? page.locator(selector).tap() : page.locator(selector).click();
const record = (name, facts = {}) => { checks.push({ name, ...facts }); console.log(name, facts); };
const begin = () => page.evaluate(() => { window.jumpFrames = [window.jumpRead()]; });
const samples = () => page.evaluate(() => window.jumpFrames);
const read = () => page.evaluate(() => window.jumpRead());
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const round = value => Math.round(value * 1000) / 1000;

async function observe() {
  let scriptId;
  cdp.on('Debugger.scriptParsed', info => { if (new URL(info.url, url).pathname.endsWith('/world.mjs')) scriptId = info.scriptId; });
  await cdp.send('Debugger.enable');
  const { scriptSource } = await cdp.send('Debugger.getScriptSource', { scriptId });
  const lineNumber = scriptSource.split('\n').findIndex(line => line.includes('stepAvatar(local, player, dt, time, true)')) + 1;
  assert.ok(lineNumber > 0);
  const pending = new Promise(resolve => cdp.once('Debugger.paused', resolve));
  const { breakpointId } = await cdp.send('Debugger.setBreakpoint', { location: { scriptId, lineNumber } });
  const { callFrames } = await pending;
  const bound = await cdp.send('Debugger.evaluateOnCallFrame', {
    callFrameId: callFrames[0].callFrameId,
    expression: `window.jumpRead = () => ({
      t:performance.now(), h:player.jumpHeight, x:player.x, z:player.z,
      body:local.body.position.y, root:local.root.position.y, floor:floorHeight(player.x,player.z),
      camera:camera.position.y, action:player.action, seat:player.seat
    })`,
  });
  await cdp.send('Debugger.removeBreakpoint', { breakpointId });
  await cdp.send('Debugger.resume');
  await cdp.send('Debugger.disable');
  assert.ok(!bound.exceptionDetails);
  assert.equal((await read()).h, 0, 'Starts on the ground');
  await page.evaluate(() => {
    window.jumpFrames = [];
    const tick = () => {
      if (window.jumpFrames.length < 500) window.jumpFrames.push(window.jumpRead());
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}
async function flight(label, moving, changesFloor = false) {
  await wait(() => window.jumpFrames.some(frame => frame.h > 0.35) && window.jumpRead().h === 0);
  const frames = await samples(), air = frames.filter(f => f.h > 0);
  const first = frames[0], last = frames.at(-1), peak = air.reduce((a, b) => b.h > a.h ? b : a);
  const elevation = air.map(frame => frame.floor + frame.h);
  const peaks = elevation.filter((y, i) => i >= 2 && y > elevation[i - 1] + .018 && elevation[i - 1] + .018 < elevation[i - 2]);
  assert.equal(peaks.length, 0, 'No second upward impulse while airborne');
  assert.ok(peak.h < 1.16, 'Airborne re-press did not add another impulse');
  const ascended = air.some(frame => frame.t < peak.t && frame.h < peak.h * .8);
  const descended = air.some(frame => frame.t > peak.t && frame.h < peak.h * .8);
  assert.ok(ascended && descended, 'Observed ascent and descent');
  assert.ok(peak.body > 0.45 && Math.abs(peak.root - peak.floor) < 0.04, 'Avatar visibly lifts above a grounded root');
  assert.ok(Math.abs(last.body) < .09 && Math.abs(last.root - last.floor) < .04 && last.h === 0, 'Lands on the current rendered floor');
  assert.ok(moving ? distance(first, last) > 0.6 : distance(first, last) < .04, 'Horizontal travel matches held input');
  if (changesFloor) assert.ok(last.floor - first.floor > .1, 'Landed on a higher hall step');
  record(label, {
    peakHeight: round(peak.h),
    renderedBodyAtPeak: round(peak.body),
    groundAtTakeoff: round(first.floor),
    groundAtLanding: round(last.floor),
    distance: round(distance(first, last)),
  });
}
async function keyboard() {
  await page.locator('#world').focus();
  await begin();
  await page.keyboard.down('Space');
  await wait(() => window.jumpRead().h > .22);
  await page.keyboard.up('Space');
  await page.keyboard.down('Space');
  await wait(() => window.jumpRead().h > .68);
  await page.screenshot({ path: join(output, profile + '-jump.jpg'), type:'jpeg', quality:85 });
  await flight('Standing Space jump and airborne re-press', false);
  await page.keyboard.down('Space');
  await page.waitForTimeout(220);
  await page.keyboard.up('Space');
  assert.equal((await samples()).filter((f,i,a) => i && f.h > 0 && a[i-1].h === 0).length, 1, 'Held key repeat did not start a new jump');
  assert.equal(await page.locator('#bow').getAttribute('aria-pressed'), 'false');
  await page.keyboard.down('w');
  await wait(() => window.jumpRead().action === 'walk');
  await begin();
  await page.keyboard.press('Space');
  await wait(() => window.jumpRead().h > .22);
  await page.keyboard.up('w');
  const released = await read();
  await flight('Forward key and a fresh jump after landing', true);
  const landed = await read();
  assert.ok(distance(released, landed) > .4, 'Forward momentum remains after releasing W in flight');
  await page.waitForTimeout(180);
  assert.ok(distance(landed, await read()) < .03, 'Released movement stops on landing');
  record('Airborne momentum after W release', {coastingDistance:round(distance(released,landed))});
  await tap('#places');
  await page.locator('[data-place="hall"]').focus();
  await begin();
  await page.keyboard.press('Space');
  await wait(() => !document.querySelector('#panel').open && window.jumpRead().action === 'walk');
  assert.ok((await samples()).every(f => f.h === 0), 'Focused map button accepts Space without jumping');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'world');
  await wait(() => window.jumpRead().z < 5.75 && window.jumpRead().z > 5.2, 20000);
  await begin();
  await page.keyboard.press('Space');
  await flight('Map walking continues over raised hall steps', true, true);
  await wait(() => document.querySelector('#stop-travel').hidden && window.jumpRead().z < 3.2);
  await tap('#interact');
  await wait(() => Number.isInteger(window.jumpRead().seat));
  await page.locator('#world').focus();
  await begin();
  await page.keyboard.press('Space');
  await page.waitForTimeout(220);
  assert.ok((await samples()).every(f => f.h === 0 && Number.isInteger(f.seat)), 'Seated Space stays on cushion');
  await page.keyboard.press('e');
  await wait(() => window.jumpRead().action === 'bow');
  await page.keyboard.press('Escape');
  await tap('#bow');
  await wait(() => window.jumpRead().action === 'bow');
  await page.keyboard.press('Escape');
  record('Cushion and both existing bow controls');
  await tap('#beads');
  await page.locator('#practice-object').focus();
  const count = Number(await page.locator('#count').textContent());
  await begin();
  await page.keyboard.press('Space');
  assert.equal(Number(await page.locator('#count').textContent()), count + 1);
  await page.waitForTimeout(100);
  assert.ok((await samples()).every(f => f.h === 0));
  await tap('#practice-close');
  await tap('#places');
  await tap('[data-place="cafe"]');
  await wait(() => document.querySelector('#stop-travel').hidden, 65000);
  await tap('#interact');
  await tap('#coffee-invite, #solo-invite');
  const field = page.locator('#invite-note');
  await field.fill('산사');
  await begin();
  await field.press('End');
  await field.press('Space');
  assert.equal(await field.inputValue(), '산사 ');
  assert.ok((await samples()).every(f => f.h === 0));
  record('Map button, prayer-bead Space and invitation textarea Space');
}
async function touch() {
  const button = page.locator('#jump');
  await button.waitFor();
  const b = await button.boundingBox();
  assert.ok(b.width >= 42 && b.height >= 42, 'Touch jump button has a thumb-sized target');
  assert.ok(b.x >= 0 && b.x + b.width <= viewport.width && b.y + b.height <= viewport.height, 'Touch target fits viewport');
  const left = {id:1, x:viewport.width*.24, y:viewport.height*.57};
  const walking = {...left, y:left.y-54};
  const right = {id:2, x:b.x+b.width/2, y:b.y+b.height/2};
  const send = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', {type, touchPoints});
  await send('touchStart', left);
  await send('touchMove', walking);
  await wait(() => window.jumpRead().action === 'walk');
  await begin();
  await send('touchStart', walking, right);
  await wait(() => window.jumpRead().h > .68);
  assert.ok(await page.locator('#walk-stick').isVisible(), 'Left stick remains active while pressing jump');
  await page.screenshot({path:join(output, profile + '-jump.jpg'), type:'jpeg', quality:85});
  await flight('Right-thumb jump while holding the left stick', true);
  await send('touchEnd');
  await wait(() => window.jumpRead().action === 'idle');
  await begin();
  await tap('#jump');
  await flight('Touch jump after landing and releasing both thumbs', false);
}
try {
  await mkdir(output, {recursive:true});
  await page.goto(url, {waitUntil:'domcontentloaded'});
  await page.waitForSelector('#entry', {state:'hidden', timeout:45000});
  await observe();
  if (mobile) await touch(); else await keyboard();
  assert.deepEqual(issues, []);
  const report = { url, profile, viewport, browser: browser.version(), checks, pageAndHttpErrors: issues };
  await writeFile(join(output, profile + '.json'), JSON.stringify(report, null, 2) + '\n');
} catch (error) {
  console.error(error, issues, await read().catch(() => null));
  process.exitCode = 1;
} finally { await browser.close(); }
