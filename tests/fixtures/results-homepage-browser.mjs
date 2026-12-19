import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';

export async function runHomepageChecks({ cdp, evaluate, waitFor, origin, artifacts, fixtureFile, search }) {
  async function state(name) {
    await writeFile(fixtureFile, JSON.stringify({ state: name }));
    await new Promise(resolve => setTimeout(resolve, 350));
  }
  const modes = ['pre', 'day', 'date-passed', 'completed', 'provisional', 'final', 'unavailable', 'withdrawn', 'results-only', 'pre-provisional'];
  const published = name => ['provisional', 'final', 'results-only', 'pre-provisional'].includes(name);
  for (const width of [320, 390, 430, 1024, 1440]) {
    await cdp('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: width < 500 });
    for (const mode of modes) {
      await state(mode); await cdp('Page.navigate', { url: origin + '/' });
      await waitFor(`!!document.querySelector('header details') && !!document.querySelector('#hero-title')`, 'homepage');
      // This measurement is written by the hydrated SiteHeader ResizeObserver.
      await waitFor(`!!document.documentElement.style.getPropertyValue('--landing-header-measured')`, 'hydrated navigation');
      const report = await evaluate(`(() => {
        const hero = document.querySelector('section[aria-labelledby="hero-title"]'), header = document.querySelector('header'), footer = [...document.querySelectorAll('footer')].at(-1);
        return { width: document.documentElement.scrollWidth, title: document.querySelector('#hero-title').textContent,
          note: document.querySelector('#result-title')?.textContent ?? null,
          resultLinks: [...document.querySelectorAll('a')].filter(el => /Check (Final )?Result/.test(el.textContent)).map(el => ({ href: el.getAttribute('href'), label: el.textContent.trim(), color: getComputedStyle(el).backgroundColor })),
          links: [header, hero, footer].map(region => [...region.querySelectorAll('a[href="/results"]')].length),
          hall: document.querySelector('#hall-ticket').textContent,
          keys: document.querySelector('#answer-keys').textContent,
          controls: [...document.querySelectorAll('header a, header summary, section[aria-labelledby="hero-title"] a, footer a')].filter(el => el.getClientRects().length && !el.closest('details:not([open]) nav') && getComputedStyle(el).visibility !== 'hidden').map(el => ({ text: el.textContent.trim(), rect: el.getBoundingClientRect().toJSON() })),
          firstHeroHref: hero.querySelector('a')?.getAttribute('href'),
          embeddedResults: !!document.querySelector('#results [role=tablist]'),
          footerHeading: footer.querySelector('#footer-preparation-title')?.textContent,
          times: [...hero.querySelectorAll('time')].map(el => el.getAttribute('datetime')),
        };
      })()`);
      assert.ok(report.width <= width, `${mode} ${width}: no horizontal overflow`);
      for (const control of report.controls) {
        assert.ok(control.rect.left >= -1 && control.rect.right <= width + 1, `${mode} ${width}: control fits ${control.text} ${JSON.stringify(control.rect)}`);
        assert.ok(control.rect.height >= 44, `${mode} ${width}: accessible touch target ${control.text}`);
      }
      assert.ok(report.links[0] > 0 && report.links[2] > 0, 'Navbar/footer link to portal');
      assert.deepEqual(report.times, ['2026-12-20'], 'No declaration date or invented exam end time');
      if (published(mode)) {
        const label = 'Check Result';
        assert.equal(report.resultLinks.length, 3);
        assert.ok(report.resultLinks.every(link => link.href === '/results' && link.label === label && link.color === 'rgb(199, 25, 38)'));
        assert.equal(report.firstHeroHref, '/results');
        assert.equal(report.embeddedResults, true);
        assert.equal(report.note, 'Result published');
        assert.equal(report.footerHeading, 'Your Result is ready');
      } else assert.equal(report.resultLinks.length, 0);
      if (['pre', 'pre-provisional'].includes(mode)) assert.match(report.title, /Your ambition\.Your opportunity\./);
      if (['pre', 'day', 'date-passed'].includes(mode)) assert.equal(report.note, null);
      if (['completed', 'withdrawn'].includes(mode)) assert.equal(report.note, 'Results Coming Soon');
      if (mode === 'unavailable') assert.equal(report.note, 'Results temporarily unavailable');
      if (['provisional', 'final', 'unavailable', 'withdrawn'].includes(mode)) {
        assert.match(report.hall, /Download Your Hall Ticket/);
        assert.match(report.keys, /Standard 9 answer key/);
      }
      if (mode === 'results-only') {
        assert.match(report.hall, /Hall Tickets Coming Soon/);
        assert.doesNotMatch(report.keys, /Standard 9 answer key/);
      }
      if (width < 500) {
        await evaluate(`document.querySelector('header summary').click()`);
        assert.ok(await evaluate(`document.querySelector('header details').open`));
        const menu = await evaluate(`(() => { const panel = document.querySelector('header details nav'); return { width: panel.scrollWidth, rect: panel.getBoundingClientRect().toJSON(), links: [...panel.querySelectorAll('a')].map(el => ({ rect: el.getBoundingClientRect().toJSON(), described: el.getAttribute('aria-describedby') })) }; })()`);
        assert.ok(menu.rect.left >= 0 && menu.rect.right <= width);
        assert.ok(menu.width <= menu.rect.width + 1);
        assert.ok(menu.links.every(link => link.rect.height >= 44));
        await evaluate(`document.querySelector('header summary').focus()`);
        await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
        await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
        assert.ok(await evaluate(`!document.querySelector('header details').open && document.activeElement === document.querySelector('header summary')`));
      }
      if ([320, 390, 1440].includes(width) && ['pre', 'completed', 'provisional', 'final', 'unavailable', 'withdrawn'].includes(mode)) {
        const shot = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
        await writeFile(path.join(artifacts, `${width}-${mode}.png`), Buffer.from(shot.data, 'base64'));
      }
    }
    console.log(`${width}px: all 10 homepage/publication states, independent services, local CTAs and accessible navigation passed.`);
  }

  await state('final'); await cdp('Page.navigate', { url: origin + '/' });
  await waitFor(`!!document.querySelector('header a[href="/results"]')`, 'final result CTA');
  const before = await (await fetch(origin + '/api/exam-state')).json();
  await state('withdrawn');
  const after = await (await fetch(origin + '/api/exam-state')).json();
  assert.notEqual(before.revision, after.revision);
  await evaluate(`document.dispatchEvent(new Event('visibilitychange'))`);
  await waitFor(`document.querySelector('#result-title')?.textContent === 'Results Coming Soon' && ![...document.querySelectorAll('a')].some(el => /Check (Final )?Result/.test(el.textContent))`, 'open homepage withdraws published CTA');

  await state('provisional'); await cdp('Page.navigate', { url: origin + '/' });
  await waitFor(`!!document.querySelector('header a[href="/results"]')`, 'provisional CTA');
  await evaluate(`document.querySelector('header a[href="/results"]').click()`);
  await waitFor(`location.pathname === '/results' && !!document.querySelector('[role=tab]') && !!document.querySelector('input[maxlength="6"]:not(:disabled)')`, 'CTA opens hydrated Results portal');
  await search('seat', '000101');
  await waitFor(`document.querySelectorAll('[aria-label="Matching students"] li').length === 1`, 'fictional registration');
  await evaluate(`document.querySelector('[aria-label="Matching students"] button').click()`);
  await waitFor(`!!document.querySelector('[data-result-status="declared"]')`, 'authorized result');
  await state('withdrawn'); await evaluate(`document.dispatchEvent(new Event('visibilitychange'))`);
  await waitFor(`!document.querySelector('[role=tab]') && !document.querySelector('[data-result-status]') && document.body.textContent.includes('Results are not available yet')`, 'open Results portal closes on withdrawal');
  const denied = await fetch(origin + '/api/results', { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify({ operation: 'result', ref: 'a'.repeat(32) }) });
  assert.equal(denied.status, 403);
  console.log('Live withdrawal: homepage CTA removed, open result/PNG unmounted, API access closed.');
}
