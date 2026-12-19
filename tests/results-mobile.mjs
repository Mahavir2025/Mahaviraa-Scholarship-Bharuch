// Explicit browser check, separate from the unit test glob. Uses installed Chrome and CDP; no dependencies.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, writeFile, mkdtemp, readFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { runHomepageChecks } from './fixtures/results-homepage-browser.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const homepageChecks = process.argv[2] === 'homepage';
const previewPublication = process.argv[2] === 'final' ? 'final' : 'provisional';
const resultWidths = [320, 360, 390, 430, 768, 1440];
const browser = process.env.RESULTS_TEST_CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
assert.ok(existsSync(browser), 'Set RESULTS_TEST_CHROME to an installed Chrome/Chromium executable');
async function freePort() {
  const server = createServer(); await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port; await new Promise(resolve => server.close(resolve)); return port;
}
const port = await freePort(), debugPort = await freePort();
const origin = `http://127.0.0.1:${port}`;
const artifacts = path.join(root, 'artifacts', homepageChecks ? 'results-homepage' : previewPublication === 'final' ? 'results-mobile-final' : 'results-mobile');
await mkdir(artifacts, { recursive: true });
const fixtureFile = path.join(artifacts, 'fixture-state.json');
if (homepageChecks) await writeFile(fixtureFile, JSON.stringify({ state: 'pre' }));
const profile = await mkdtemp(path.join(artifacts, 'chrome-profile-'));
const preload = new URL('./fixtures/results-browser-captcha.mjs', import.meta.url).href;
const dataModule = source => 'data:text/javascript;base64,' + Buffer.from(source).toString('base64');
const artworkModule = dataModule(await readFile(new URL('../lib/results/artwork.mjs', import.meta.url), 'utf8'));
const contractsModule = dataModule(await readFile(new URL('../lib/results/contracts.mjs', import.meta.url), 'utf8'));
const rendererModule = dataModule((await readFile(new URL('../lib/results/png.mjs', import.meta.url), 'utf8'))
  .replace("'./artwork.mjs'", JSON.stringify(artworkModule)).replace("'./contracts.mjs'", JSON.stringify(contractsModule)));
let serverLog = '', chromeLog = '';
const server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'dev', '--hostname', '127.0.0.1', '--port', String(port)], {
  cwd: root, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, NODE_ENV: 'development',
    NODE_OPTIONS: `--import=${preload}${homepageChecks ? ` --import=${new URL('./fixtures/results-homepage-clock.mjs', import.meta.url).href}` : ''}`, MAHAVIRAA_RESULTS_DEMO: 'true', MAHAVIRAA_RESULTS_PUBLICATION: 'off',
    ...(homepageChecks && { MAHAVIRAA_RESULTS_HOMEPAGE_FIXTURE: fixtureFile }),
    MAHAVIRAA_RESULTS_DEMO_PUBLICATION: previewPublication,
    MAHAVIRAA_RESULTS_DEMO_SESSION_SECRET: randomBytes(32).toString('hex'), MAHAVIRAA_RESULTS_DEMO_SIGNING_SECRET: randomBytes(32).toString('hex'),
    MAHAVIRAA_RESULTS_BROWSER_CHECKS: '1', MAHAVIRAA_HALL_TICKET_MODE: 'off', MAHAVIRAA_HALL_TICKET_PUBLICATION: 'off',
    MAHAVIRAA_DEMO: 'false', NEXT_TELEMETRY_DISABLED: '1' },
});
server.stdout.on('data', data => { serverLog += data; }); server.stderr.on('data', data => { serverLog += data; });
let chrome, socket;
const pending = new Map(); let sequence = 0;
const failures = [];
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(check, description, timeout = 45000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) { if (await check()) return; await sleep(100); }
  throw new Error(`Timed out: ${description}`);
}
function cdp(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++sequence;
    const timer = setTimeout(() => { pending.delete(id); reject(new Error(`CDP timeout: ${method}`)); }, 15000);
    pending.set(id, { resolve, reject, timer }); socket.send(JSON.stringify({ id, method, params }));
  });
}
async function evaluate(expression) {
  const result = await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text + ': ' + result.exceptionDetails.exception?.description);
  return result.result.value;
}
async function waitFor(expression, description) { await until(() => evaluate(expression), description); }
async function clickText(text, selector = 'button') {
  assert.ok(await evaluate(`(() => { const target = [...document.querySelectorAll(${JSON.stringify(selector)})].find(el => el.getClientRects().length && el.textContent.trim() === ${JSON.stringify(text)}); if (!target || target.disabled) return false; target.click(); return true; })()`), `Clickable ${text}`);
}
async function clickControl(selector) {
  const point = await evaluate(`(() => {
    const target = document.querySelector(${JSON.stringify(selector)});
    if (!target) return null;
    const rect = target.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  })()`);
  assert.ok(point, `Clickable ${selector}`);
  await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', ...point });
  await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', ...point, button: 'left', clickCount: 1 });
  await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', ...point, button: 'left', clickCount: 1 });
}
async function closeResult() {
  assert.ok(await evaluate(`(() => { const close = document.querySelector('dialog button[aria-label="Close result and return to search"]'); if (!close) return false; close.click(); return true; })()`));
  await waitFor(`!document.querySelector('dialog[open]')`, 'result dialog closed');
}
async function type(selector, value) {
  await waitFor(`!!document.querySelector(${JSON.stringify(selector)}) && !document.querySelector(${JSON.stringify(selector)}).disabled`, selector);
  await evaluate(`(() => { const input = document.querySelector(${JSON.stringify(selector)}); input.focus(); input.select(); })()`);
  await cdp('Input.insertText', { text: value });
}
async function search(mode, query, code = 'AAAAAA') {
  if (await evaluate(`!![...document.querySelectorAll('button')].find(el => el.getClientRects().length && el.textContent.trim() === 'Refine search')`)) await clickText('Refine search');
  const label = mode === 'name' ? 'Search by Name' : 'Search by Seat Number';
  const active = await evaluate(`document.querySelector('[role=tab][aria-selected=true]')?.textContent.trim()`);
  if (active !== label) await clickText(label);
  await type('[role=tabpanel]:not([hidden]) input', query);
  await type('input[autocomplete=off][maxlength="6"]', code);
  await clickText('Find Student');
  await waitFor(`!!document.querySelector('[role=region][aria-label="Matching students"]') || !!document.querySelector('[role=alert]')`, 'search response');
}
async function layout(width, name) {
  const measurements = await evaluate(`(() => {
    const visible = [...document.querySelectorAll('main button, main input, main a')].filter(el => el.getClientRects().length);
    return { viewport: innerWidth, width: document.documentElement.scrollWidth, controls: visible.map(el => ({ text: el.textContent.trim(), rect: el.getBoundingClientRect().toJSON() })), tabs: document.querySelectorAll('[role=tab]').length, filters: document.querySelectorAll('select').length };
  })()`);
  assert.equal(measurements.viewport, width); assert.ok(measurements.width <= width, `${name}: no horizontal overflow`);
  assert.equal(measurements.filters, 0);
  for (const control of measurements.controls) {
    assert.ok(control.rect.left >= 0 && control.rect.right <= width + 1, `${name}: control fits ${control.text}`);
    assert.ok(control.rect.height >= 44, `${name}: minimum touch height ${control.text}`);
  }
  const modal = await evaluate(`!!document.querySelector('dialog[open]')`);
  const screenshot = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: !modal });
  await writeFile(path.join(artifacts, `${width}-${name}.png`), Buffer.from(screenshot.data, 'base64'));
}

async function verifyResultLayout(width) {
  const report = await evaluate(`(() => {
    const dialog = document.querySelector('dialog'), footer = dialog.querySelector('footer');
    const preview = dialog.querySelector('figure img'), summary = dialog.querySelector('[aria-label="Result summary"]');
    const image = preview.getBoundingClientRect(), body = preview.closest('section').getBoundingClientRect();
    const buttons = [...footer.querySelectorAll('a,button')].map(el => el.getBoundingClientRect().toJSON());
    const cards = [...summary.children].map(el => el.getBoundingClientRect().toJSON());
    return { dialog: dialog.getBoundingClientRect().toJSON(), footer: footer.getBoundingClientRect().toJSON(),
      buttons, cards, image: image.toJSON(), body: body.toJSON(), aspect: preview.naturalWidth / preview.naturalHeight,
      header: getComputedStyle(dialog.querySelector('header')).backgroundColor, height: innerHeight,
      summary: summary.textContent, name: dialog.querySelector('h3').getBoundingClientRect().toJSON() };
  })()`);
  assert.equal(report.header, 'rgb(255, 255, 255)');
  assert.ok(report.footer.bottom <= report.height + 1 && report.footer.top >= 0, 'Sticky actions fit within the viewport');
  assert.ok(Math.abs(report.image.width / report.image.height - report.aspect) < .005, 'Preview aspect ratio is preserved');
  assert.ok(report.image.left >= report.dialog.left && report.image.right <= report.dialog.right, 'Preview fits dialog');
  for (const [index, first] of report.buttons.entries()) {
    assert.ok(first.height >= 44 && first.left >= 0 && first.right <= width + 1, 'Accessible footer controls');
    for (const second of report.buttons.slice(index + 1)) {
      assert.ok(first.right <= second.left + 1 || second.right <= first.left + 1 ||
        first.bottom <= second.top + 1 || second.bottom <= first.top + 1, 'Footer actions do not overlap');
    }
  }
  assert.ok(report.summary.includes('Scholarship Percentage'));
  if (width >= 375) {
    assert.ok(report.cards.every(card => Math.abs(card.width - report.cards[0].width) < 1 && Math.abs(card.height - report.cards[0].height) < 1), 'Equal metric card sizes');
  }
  if (width >= 768) assert.ok(report.name.right < report.body.left, 'Desktop details and artwork are side by side');
  else assert.ok(report.name.bottom < report.body.top, 'Mobile details appear above the artwork');
}

async function verifyImageActions() {
  const downloadDir = await mkdtemp(path.join(artifacts, 'download-check-'));
  await cdp('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: downloadDir });
  const expected = await evaluate(`(async () => {
    const link = document.querySelector('dialog a[download]');
    const blob = await (await fetch(link.href)).blob();
    const bytes = await blob.arrayBuffer();
    const sha256 = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(x => x.toString(16).padStart(2, '0')).join('');
    return { url: link.href, filename: link.download, sha256, size: bytes.byteLength };
  })()`);
  await clickControl('dialog a[download]');
  const file = path.join(downloadDir, expected.filename);
  await until(() => existsSync(file), 'PNG downloaded');
  const { createHash } = await import('node:crypto');
  const downloaded = await readFile(file);
  assert.equal(downloaded.length, expected.size);
  assert.equal(createHash('sha256').update(downloaded).digest('hex'), expected.sha256);
  await clickControl('dialog a[target="_blank"]');
  let fullSize;
  await until(async () => {
    const targets = await cdp('Target.getTargets');
    fullSize = targets.targetInfos.find(target => target.type === 'page' && target.url === expected.url);
    return !!fullSize;
  }, 'Full-size PNG opened in a separate tab');
  await cdp('Target.closeTarget', { targetId: fullSize.targetId });
  console.log('PNG actions: downloaded bytes match the preview and full-size tab opens the same image.');
}

async function renderingChecks() {
  const report = await evaluate(`(async () => {
    const { createResultPng, paintResult } = await import(${JSON.stringify(rendererModule)});
    const { resultArtwork: geometry } = await import(${JSON.stringify(artworkModule)});
    const template = await (await fetch('/results/result.png', { cache: 'no-store' })).blob();
    const revision = [...new Uint8Array(await crypto.subtle.digest('SHA-256', await template.arrayBuffer()))].map(x => x.toString(16).padStart(2, '0')).join('');
    async function image(blob) { const url = URL.createObjectURL(blob), img = new Image(); img.src = url; await img.decode(); URL.revokeObjectURL(url); return img; }
    function canvas(img) { const value = document.createElement('canvas'); value.width = 1414; value.height = 2000; const context = value.getContext('2d'); if (img) context.drawImage(img, 0, 0); return { value, context }; }
    const original = canvas(await image(template)).context.getImageData(0, 0, 1414, 2000).data;
    const cases = [
      { name: 'Mira Chandrakantbhai Venkataraman Krishnamurthy Patel', seat: '000301', admissionStandard: '11', marks: 100, scholarship: '100%', rank: 1, publication: 'provisional' },
      { name: 'હર્ષિદ રાજેન્દ્રકુમાર કૃષ્ણમૂર્તિ વેંકટરમણ દેસાઈ', seat: '000106', admissionStandard: '11', marks: 91, scholarship: '25.5%', rank: 7, publication: 'provisional' },
      { name: 'Fictional '.repeat(16).trim(), seat: '0000000000000105', admissionStandard: '9', marks: 0, scholarship: null, rank: null, publication: 'final' },
      { name: 'Fictional Final Student', seat: '000109', admissionStandard: '10', marks: 88, scholarship: '25.5%', rank: 7, publication: 'final' },
    ];
    const reports = [];
    for (const entry of cases) {
      const result = { ...entry, status: 'declared', maximum: 100 };
      const artwork = { status: 'available', sample: true, publication: result.publication, revision, width: 1414, height: 2000 };
      const png = await createResultPng(result, artwork, template);
      const buffer = await png.arrayBuffer(), view = new DataView(buffer);
      const rendered = canvas(await image(png)).context.getImageData(0, 0, 1414, 2000).data;
      let changedOutside = 0, changedInside = 0;
      for (let y = 0; y < 2000; y++) for (let x = 0; x < 1414; x++) {
        const offset = (y * 1414 + x) * 4;
        if ([0,1,2,3].some(c => original[offset + c] !== rendered[offset + c])) {
          const { x: left, y: top, width, height } = geometry.panel;
          if (x < left || x >= left + width || y < top || y >= top + height) changedOutside++; else changedInside++;
        }
      }
      const recording = canvas(); const calls = [], nativeText = recording.context.fillText.bind(recording.context);
      recording.context.fillText = (text, ...args) => { calls.push(text); nativeText(text, ...args); };
      paintResult(recording.context, result, artwork);
      const nameStart = calls.indexOf('Student Name') + 1, nameEnd = calls.indexOf('Seat Number');
      const cardWidth = (geometry.cards.width - geometry.cards.gap * 2) / 3;
      const colors = [0, 1, 2].map(index => {
        const x = Math.floor(geometry.cards.x + index * (cardWidth + geometry.cards.gap) + 30);
        const y = geometry.cards.y + geometry.cards.height - 20;
        return Array.from(rendered.slice((y * 1414 + x) * 4, (y * 1414 + x) * 4 + 3));
      });
      reports.push({ name: entry.name, renderedName: calls.slice(nameStart, nameEnd).join(' '), seat: calls.includes(entry.seat), standard: calls.includes('Standard'), label: nameStart > 0,
        scholarship: calls.includes('Scholarship Percentage'), percent: calls.includes('25.5%'), pending: calls.filter(text => text === 'To Be Declared').length,
        colors, rank: calls.includes(String(entry.rank)), gujaratiFont: [...document.fonts].some(font => font.family.includes('Mahaviraa Gujarati') && font.status === 'loaded'),
        sample: calls.includes('SAMPLE') && calls.includes('SAMPLE · FICTIONAL RESULT'), marks: calls.includes(String(entry.marks)),
        maximum: calls.includes('out of 100'), width: view.getUint32(16), height: view.getUint32(20), changedOutside, changedInside });
      if (entry.publication === 'final' && entry.rank === 7) {
        globalThis.__resultsFinalPng = await new Promise(resolve => { const reader = new FileReader(); reader.onload = () => resolve(reader.result.split(',')[1]); reader.readAsDataURL(png); });
      }
    }
    let wrongRevision = false;
    try { await createResultPng({ ...cases[0], status: 'declared', maximum: 100 }, { status: 'available', sample: true, publication: 'provisional', revision: 'a'.repeat(64), width: 1414, height: 2000 }, template); }
    catch { wrongRevision = true; }
    return { reports, wrongRevision };
  })()`);
  for (const [index, item] of report.reports.entries()) {
    assert.equal(item.width, 1414); assert.equal(item.height, 2000);
    assert.equal(item.changedOutside, 0, 'All fixed marketing pixels unchanged');
    assert.ok(item.changedInside > 1000);
    assert.equal(item.renderedName, item.name, 'Every name grapheme retained');
    assert.ok(item.sample && item.seat && item.standard && item.label && item.scholarship && item.marks && item.maximum);
    assert.deepEqual(item.colors, [[15, 47, 99], [253, 240, 228], [225, 245, 235]]);
    if (index === 1) assert.ok(item.gujaratiFont, 'Bundled Gujarati font is loaded');
    if (index < 2) { assert.equal(item.pending, 2); assert.equal(item.percent, false); }
    if (index === 3) assert.ok(item.percent && item.rank);
  }
  assert.ok(report.wrongRevision);
  const finalPng = await evaluate('globalThis.__resultsFinalPng');
  await writeFile(path.join(artifacts, 'fictional-final-render-SAMPLE.png'), Buffer.from(finalPng, 'base64'));
  await writeFile(path.join(artifacts, 'rendering-checks.json'), JSON.stringify(report, null, 2));
  console.log('Rendering: 1414×2000 PNGs, complete long/Gujarati names, leading zeros, stage withholding, SAMPLE and unchanged marketing pixels passed.');
}

try {
  await until(async () => { try { return (await fetch(origin + '/api/results/status')).ok; } catch { return false; } }, 'development server');
  assert.deepEqual(await (await fetch(origin + '/api/results/status')).json(), homepageChecks ? { open: false, publication: 'off' } : { open: true, publication: previewPublication });
  chrome = spawn(browser, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--disable-background-networking', '--disable-component-update', '--remote-debugging-address=127.0.0.1',
    `--remote-debugging-port=${debugPort}`, `--user-data-dir=${profile}`, 'about:blank'],
  { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
  chrome.stderr.on('data', data => { chromeLog += data; });
  let tabs;
  await until(async () => { try { tabs = await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json(); return tabs.some(tab => tab.type === 'page'); } catch { return false; } }, 'Chrome debugger');
  socket = new WebSocket(tabs.find(tab => tab.type === 'page').webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.addEventListener('open', resolve); socket.addEventListener('error', reject); });
  socket.addEventListener('message', event => {
    const message = JSON.parse(event.data);
    if (message.id) {
      const handler = pending.get(message.id); if (!handler) return;
      clearTimeout(handler.timer); pending.delete(message.id);
      if (message.error) handler.reject(new Error(message.error.message)); else handler.resolve(message.result);
    } else if (message.method === 'Runtime.exceptionThrown') failures.push(message.params.exceptionDetails.text);
  });
  await cdp('Page.enable'); await cdp('Runtime.enable');
  await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `addEventListener('DOMContentLoaded', () => { const style = document.createElement('style'); style.textContent = 'nextjs-portal { display: none !important; }'; document.head.appendChild(style); });` });
  await cdp('Network.enable');
  await cdp('Network.setBlockedURLs', { urls: ['*://script.google.com/*', '*://script.googleusercontent.com/*'] });
  if (homepageChecks) await runHomepageChecks({ cdp, evaluate, waitFor, origin, artifacts, fixtureFile, search });
  for (const width of homepageChecks ? [] : [1440, 320, 390]) {
    await cdp('Network.clearBrowserCookies');
    await cdp('Emulation.setDeviceMetricsOverride', { width, height: width === 1440 ? 900 : 844, deviceScaleFactor: 1, mobile: width < 768 });
    await cdp('Page.navigate', { url: origin + '/results' });
    await waitFor(`!!document.querySelector('[role=tab]') && !!document.querySelector('input[maxlength="6"]:not(:disabled)')`, 'hydrated search');
    assert.equal(await evaluate(`document.querySelector('#results-title').textContent`), 'Result');
    await layout(width, 'search');
    await search('name', 'Raj Pat');
    await waitFor(`document.querySelectorAll('[aria-label="Matching students"] li').length === 10`, 'ten ranked matches');
    assert.match(await evaluate(`document.querySelector('[aria-label="Matching students"]').textContent`), /10 closest/);
    const color = await evaluate(`getComputedStyle(document.querySelector('[aria-label="Matching students"] button')).backgroundColor`);
    assert.equal(color, 'rgb(178, 30, 45)');
    await layout(width, 'matches');
    const countBefore = await evaluate(`document.querySelectorAll('[aria-label="Matching students"] li').length`);
    await evaluate(`document.querySelector('[aria-label="Matching students"] button').click()`);
    await waitFor(`!!document.querySelector('[data-result-status="declared"]')`, 'declared details');
    await waitFor(`!!document.querySelector('a[download]') && !!document.querySelector('figure img')`, 'native PNG preview and download');
    assert.ok(await evaluate(`document.querySelector('a[download]').href === document.querySelector('figure img').src`));
    assert.ok(await evaluate(`document.querySelector('dialog').open && document.querySelector('dialog a[target="_blank"]').href === document.querySelector('a[download]').href`));
    assert.match(await evaluate(`document.querySelector('a[download]').download`), /SAMPLE\.png$/);
    assert.equal(await evaluate(`document.activeElement.id`), 'selected-result-title');
    assert.equal(await evaluate(`document.querySelector('#selected-result-title').textContent`), 'Result');
    await verifyResultLayout(width);
    await layout(width, 'details');
    if (width === 390) {
      // Resize the existing authorized dialog to cover the other viewport sizes without
      // needlessly exhausting the real Results request limit with repeated selections.
      for (const responsiveWidth of [360, 430, 768]) {
        await cdp('Emulation.setDeviceMetricsOverride', { width: responsiveWidth, height: 844, deviceScaleFactor: 1, mobile: responsiveWidth < 768 });
        await verifyResultLayout(responsiveWidth);
        await layout(responsiveWidth, 'details');
        console.log(`${responsiveWidth}px: responsive result dialog layout passed.`);
      }
      await cdp('Emulation.setDeviceMetricsOverride', { width, height: 844, deviceScaleFactor: 1, mobile: true });
    }
    if (width === 320) await renderingChecks();
    if (width === 1440) await verifyImageActions();
    await closeResult();
    assert.equal(await evaluate(`document.querySelector('[role=tabpanel]:not([hidden]) input').value`), 'Raj Pat');
    assert.equal(await evaluate(`document.querySelectorAll('[aria-label="Matching students"] li').length`), countBefore);
    assert.ok(await evaluate(`document.activeElement.getAttribute('aria-label')?.startsWith('View result for')`));
    if (width === 320) {
      console.log('320px: search, ranked results, modal layout and focus restoration passed.');
      continue;
    }
    await search('seat', '000101');
    await waitFor(`document.querySelectorAll('[aria-label="Matching students"] li').length === 1`, 'exact seat');
    assert.match(await evaluate(`document.querySelector('[aria-label="Matching students"]').textContent`), /000101/);
    await evaluate(`document.querySelector('[aria-label="Matching students"] button').click()`);
    await waitFor(`!!document.querySelector('[data-result-status="declared"]')`, 'exact seat result');
    assert.match(await evaluate(`document.querySelector('[data-result-status]').textContent`), /000101/);
    await waitFor(`!!document.querySelector('dialog a[download]')`, 'exact seat result PNG');
    const values = await evaluate(`[...document.querySelectorAll('[aria-label="Result summary"] dd')].map(value => value.textContent)`);
    assert.deepEqual(values.slice(1), previewPublication === 'final' ? ['30%', '3'] : ['To Be Declared', 'To Be Declared']);
    await layout(width, 'exact-seat-result');
    console.log(`${width}px: search, 10 ranked matches, red actions, exact seat, retained state and details passed.`);
    if (width === 390) {
      for (const [seat, status] of [['000102', 'absent'], ['000103', 'pending'], ['000104', 'office-review'], ['000105', 'declared']]) {
        await closeResult(); await search('seat', seat);
        await waitFor(`document.querySelectorAll('[aria-label="Matching students"] li').length === 1`, seat);
        await evaluate(`document.querySelector('[aria-label="Matching students"] button').click()`);
        await waitFor(`!!document.querySelector('[data-result-status=${JSON.stringify(status)}]')`, status);
        if (status !== 'declared') assert.equal(await evaluate(`!!document.querySelector('[aria-label="Result summary"]')`), false);
        await layout(width, status);
      }
      await closeResult(); await search('seat', '101');
      assert.match(await evaluate(`document.querySelector('[aria-label="Matching students"]').textContent`), /No matching student/);
      await search('name', 'Mira', 'ZZZZZZ');
      assert.match(await evaluate(`document.querySelector('[role=alert]').textContent`), /incorrect/);
      await layout(width, 'captcha-error');
      await search('name', 'Mira Chandrakantbhai');
      await waitFor(`document.querySelectorAll('[aria-label="Matching students"] li').length === 1`, 'long name');
      await layout(width, 'long-name');
      await evaluate(`document.querySelector('[aria-label="Matching students"] button').click()`);
      await waitFor(`!!document.querySelector('dialog a[download]')`, 'long-name result PNG');
      await layout(width, 'long-name-result');
      await clickText('Find Another Student');
      await waitFor(`!document.querySelector('dialog[open]') && !document.querySelector('[aria-label="Matching students"]') && !!document.querySelector('input[maxlength="6"]:not(:disabled)')`, 'find another student resets search');
      await search('seat', '000106');
      await waitFor(`document.querySelectorAll('[aria-label="Matching students"] li').length === 1`, 'Gujarati student');
      await evaluate(`document.querySelector('[aria-label="Matching students"] button').click()`);
      await waitFor(`!!document.querySelector('dialog a[download]')`, 'Gujarati result PNG');
      await layout(width, 'gujarati-result');
      await evaluate(`document.querySelector('dialog figure').scrollIntoView({ block: 'center' })`);
      await layout(width, 'gujarati-artwork');
    }
  }
  assert.deepEqual(failures, [], 'No browser runtime exceptions');
  await writeFile(path.join(artifacts, 'checks.json'), JSON.stringify({ widths: homepageChecks ? [320, 390, 430, 1024, 1440] : resultWidths, passed: true, runtimeErrors: failures }, null, 2));
  console.log(`All browser checks passed; screenshots saved in ${artifacts}.`);
} catch (error) {
  if (socket?.readyState === WebSocket.OPEN) {
    try { const shot = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
      await writeFile(path.join(artifacts, 'failure.png'), Buffer.from(shot.data, 'base64')); } catch {}
  }
  await writeFile(path.join(artifacts, 'server.log'), serverLog);
  await writeFile(path.join(artifacts, 'chrome.log'), chromeLog);
  throw error;
} finally {
  socket?.close(); chrome?.kill();
  // Next dev launches a child process. Terminate only this test server's process tree on Windows.
  if (process.platform === 'win32' && server.pid) {
    const stop = spawn('taskkill', ['/pid', String(server.pid), '/t', '/f'], { windowsHide: true, stdio: 'ignore' });
    await new Promise(resolve => stop.once('exit', resolve));
  } else server.kill('SIGTERM');
}
