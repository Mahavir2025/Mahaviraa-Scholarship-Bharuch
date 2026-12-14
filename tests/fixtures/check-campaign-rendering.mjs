import assert from 'node:assert/strict';

const approvedKit = 'https://drive.google.com/drive/folders/1arLiW1lOlkOO6r-VTudRQ97xh9ktB_3d';
const origin = new URL(process.argv[2] || 'http://127.0.0.1:3000');
const state = process.argv[3] || 'pre';
assert.ok(['127.0.0.1', 'localhost'].includes(origin.hostname), 'Use a loopback fixture server');
assert.ok(['pre', 'released', 'published', 'withdrawn'].includes(state));

const response = await fetch(origin);
assert.equal(response.status, 200);
const html = (await response.text()).replace(/<!--[\s\S]*?-->/g, '');
const header = html.match(/<header\b[^>]*>[\s\S]*?<\/header>/)?.[0];
const hero = html.match(/<section\b[^>]*aria-labelledby="hero-title"[^>]*>[\s\S]*?(?=<section\b[^>]*aria-labelledby="services-title")/)?.[0];
const hallTicket = html.match(/<section\b[^>]*id="hall-ticket"[^>]*>[\s\S]*?<\/section>/)?.[0];
const footer = html.match(/<footer\b[^>]*>[\s\S]*?<\/footer>/)?.[0];
assert.ok(header && hero && hallTicket && footer);
assert.ok(!hallTicket.includes(approvedKit));

for (const region of [header, hero, footer]) {
  const kitLinks = (region.match(/<a\b[^>]*>/g) ?? []).filter(tag => tag.includes(`href="${approvedKit}"`));
  assert.equal(kitLinks.length, state === 'withdrawn' ? 0 : 1);
  for (const link of kitLinks) {
    assert.match(link, /target="_blank"/);
    assert.match(link, /rel="noopener noreferrer"/);
  }
}

if (state === 'pre') {
  assert.match(hero, /Prepare with confidence/);
  assert.match(footer, /Ready for your next chapter\?/);
  assert.match(header, /Hall Ticket\s*<small>Coming Soon<\/small>/);
  assert.ok(header.indexOf(approvedKit) < header.indexOf('href="#hall-ticket"'));
}
if (state === 'released') {
  assert.match(hero, /Download Hall Ticket/);
  assert.ok(hero.indexOf('href="#hall-ticket"') < hero.indexOf(approvedKit));
  assert.match(hallTicket, /id="hall-student-name"/);
} else {
  assert.match(hallTicket, /Hall Tickets Coming Soon/);
  assert.doesNotMatch(hallTicket, /id="hall-student-name"/);
}
if (state === 'published') assert.ok(hero.indexOf('href="#answer-keys"') < hero.indexOf(approvedKit));
if (state === 'withdrawn') assert.doesNotMatch(footer, /Ready for your next chapter\?/);

console.log(`Campaign SSR checks passed for ${state}.`);
