import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { deflateSync } from 'node:zlib';
import { readResultsArtwork, referenceArtworkHash, artworkMetadata } from '../lib/server/results-artwork.mjs';
import { resultArtwork } from '../lib/results/artwork.mjs';
import { resultFilename } from '../lib/results/png.mjs';
import { resultsPortalFixture, resultsScriptFixture, origin } from './fixtures/results.mjs';

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) { crc ^= byte; for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1)); }
  return (crc ^ 0xffffffff) >>> 0;
}
function pngChunk(type, bytes) {
  const content = Buffer.concat([Buffer.from(type), bytes]);
  const header = Buffer.alloc(4); header.writeUInt32BE(bytes.length);
  const checksum = Buffer.alloc(4); checksum.writeUInt32BE(crc32(content));
  return Buffer.concat([header, content, checksum]);
}
function fictionalTemplate(color = 255) {
  const header = Buffer.alloc(13); header.writeUInt32BE(1414); header.writeUInt32BE(2000, 4); header[8] = 8; header[9] = 2;
  const stride = 1414 * 3 + 1, pixels = Buffer.alloc(stride * 2000, color);
  for (let y = 0; y < 2000; y++) pixels[y * stride] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), pngChunk('IHDR', header),
    pngChunk('IDAT', deflateSync(pixels)), pngChunk('IEND', Buffer.alloc(0))]);
}
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

test('reference art dimensions and inset match the inspected white panel', async () => {
  const bytes = await readFile(new URL('../public/results/result.png', import.meta.url));
  assert.equal(bytes.readUInt32BE(16), 1414); assert.equal(bytes.readUInt32BE(20), 2000);
  const { panel } = resultArtwork;
  assert.ok(panel.x >= 54 && panel.x + panel.width <= 1348);
  assert.ok(panel.y >= 766 && panel.y + panel.height <= 1232);
});
test('Genius reference is allowed only for samples and stays blocked for official results', async () => {
  assert.deepEqual(await readResultsArtwork({ publication: 'provisional', sample: false }), { status: 'unapproved' });
  const sample = await readResultsArtwork({ publication: 'provisional', sample: true });
  assert.equal(sample.status, 'available'); assert.equal(sample.sample, true);
  assert.equal(artworkMetadata(sample).bytes, undefined);
  assert.deepEqual(await readResultsArtwork({ publication: 'off', sample: true }), { status: 'unavailable' });
});
test('shared artwork supports both stages without approval variables and hashes replacements internally', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'mahaviraa-artwork-'));
  try {
    const directory = path.join(root, 'public', 'results'); await mkdir(directory, { recursive: true });
    assert.deepEqual(await readResultsArtwork({ publication: 'provisional', sample: true, root }), { status: 'unavailable' });
    assert.deepEqual(await readResultsArtwork({ publication: 'final', sample: true, root }), { status: 'unavailable' });
    await writeFile(path.join(directory, 'result.png'), fictionalTemplate());
    const provisional = await readResultsArtwork({ publication: 'provisional', sample: true, root });
    assert.equal(provisional.status, 'available');
    assert.equal((await readResultsArtwork({ publication: 'provisional', sample: false, root })).status, 'available');
    assert.equal((await readResultsArtwork({ publication: 'final', sample: false, root })).status, 'available');
    const final = await readResultsArtwork({ publication: 'final', sample: true, root });
    assert.equal(final.revision, provisional.revision);
    assert.ok(final.bytes.equals(provisional.bytes));
    assert.equal(final.publication, 'final');
    assert.equal((await readResultsArtwork({ publication: 'final', sample: false, root })).status, 'available');
    await writeFile(path.join(directory, 'result.png'), fictionalTemplate(253));
    const replacedProvisional = await readResultsArtwork({ publication: 'provisional', sample: false, root });
    const replacedFinal = await readResultsArtwork({ publication: 'final', sample: false, root });
    assert.equal(replacedProvisional.status, 'available'); assert.equal(replacedFinal.status, 'available');
    assert.notEqual(replacedProvisional.revision, provisional.revision);
    assert.equal(replacedFinal.revision, replacedProvisional.revision);
    assert.notEqual((await readResultsArtwork({ publication: 'provisional', sample: true, root })).revision, provisional.revision);
  } finally {
    assert.ok(path.resolve(root).startsWith(path.join(path.resolve(tmpdir()), 'mahaviraa-artwork-')));
    await rm(root, { recursive: true, force: true });
  }
});
test('authorized artwork needs the selected grant and matching revision; responses are never cached', async () => {
  const fixture = resultsPortalFixture();
  const found = await fixture.search({ seat: '000101' });
  const selected = await fixture.call({ operation: 'result', ref: found.data.matches[0].ref }, { cookie: found.cookie });
  const body = { operation: 'artwork', ref: found.data.matches[0].ref, revision: selected.data.artwork.revision };
  const fetchArtwork = cookie => fixture.portal.handle(new Request(origin + '/api/results', { method: 'POST',
    headers: { origin, 'content-type': 'application/json', ...(cookie && { cookie }) }, body: JSON.stringify(body) }));
  assert.equal((await fetchArtwork()).status, 403);
  assert.equal((await fetchArtwork(found.cookie)).status, 403);
  const response = await fetchArtwork(selected.cookie);
  assert.equal(response.status, 200); assert.equal(response.headers.get('content-type'), 'image/png');
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  assert.equal(digest(Buffer.from(await response.arrayBuffer())), body.revision);
  body.revision = 'a'.repeat(64); assert.equal((await fetchArtwork(selected.cookie)).status, 404);
  fixture.env.MAHAVIRAA_RESULTS_PUBLICATION = 'off';
  assert.equal((await fetchArtwork(selected.cookie)).status, 403);
});
test('neutral PNG filenames preserve leading zeros and explicitly identify samples', () => {
  assert.equal(resultFilename({ seat: '000101', publication: 'provisional' }, true), 'Mahaviraa-Result-000101-SAMPLE.png');
  assert.equal(resultFilename({ seat: '000101', publication: 'final' }, false), 'Mahaviraa-Result-000101.png');
});

test('permanent final contract rereads independent sheet fields and replaced artwork with unchanged release settings', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'mahaviraa-artwork-'));
  try {
    const directory = path.join(root, 'public', 'results');
    await mkdir(directory, { recursive: true });
    await writeFile(path.join(directory, 'result.png'), fictionalTemplate());
    const upstream = resultsScriptFixture({ properties: { MAHAVIRAA_RESULTS_PUBLICATION: 'final' } });
    const fixture = resultsPortalFixture({
      upstream, env: { MAHAVIRAA_RESULTS_PUBLICATION: 'final' },
      artworkReader: options => readResultsArtwork({ ...options, root }),
    });
    const initialEnv = { ...fixture.env };
    const initialProperties = { ...upstream.store };
    const found = await fixture.search({ seat: '000101' });
    assert.equal(found.response.status, 200);
    const ref = found.data.matches[0].ref;
    let selectedCookie;
    let previousRevision;
    const cases = [
      ['80', '', '', 'declared', null, null],
      ['80', '25', '', 'declared', '25%', null],
      ['80', '', '7', 'declared', null, 7],
      ['91.5', '25.5%', '2', 'declared', '25.5%', 2],
      ['0', '0', '1', 'declared', '0%', 1],
      ['100', '', '', 'declared', null, null],
      ['100', '101', '-1', 'declared', null, null],
      ['AB', '25', '2', 'absent'],
      ['', '25', '2', 'pending'],
      ['101', '25', '2', 'office-review'],
    ];
    for (const [index, [marks, scholarship, rank, status, expectedScholarship, expectedRank]] of cases.entries()) {
      // Only fictional cells and the deployed-template fixture change.
      upstream.rows[1][19] = marks;
      upstream.rows[1][21] = scholarship;
      upstream.rows[1][23] = rank;
      if (index === 3) await writeFile(path.join(directory, 'result.png'), fictionalTemplate(253));
      const selected = await fixture.call({ operation: 'result', ref }, { cookie: found.cookie });
      assert.equal(selected.response.status, 200);
      const { result, artwork } = selected.data;
      assert.equal(result.publication, 'final');
      assert.equal(result.status, status);
      if (status === 'declared') {
        assert.equal(result.marks, Number(marks));
        assert.equal(result.scholarship, expectedScholarship);
        assert.equal(result.rank, expectedRank);
        if (index === 0) previousRevision = artwork.revision;
        if (index === 3) {
          assert.notEqual(artwork.revision, previousRevision);
          const stale = await fixture.call({ operation: 'artwork', ref, revision: previousRevision }, { cookie: selected.cookie });
          assert.equal(stale.response.status, 404);
          previousRevision = artwork.revision;
        }
        selectedCookie = selected.cookie;
      } else {
        for (const field of ['marks', 'scholarship', 'rank']) assert.equal(field in result, false);
        assert.equal(artwork.status, 'unavailable');
      }
    }
    const image = await fixture.portal.handle(new Request(origin + '/api/results', { method: 'POST',
      headers: { origin, 'content-type': 'application/json', cookie: selectedCookie },
      body: JSON.stringify({ operation: 'artwork', ref, revision: previousRevision }) }));
    assert.equal(image.status, 200);
    assert.equal(digest(Buffer.from(await image.arrayBuffer())), previousRevision);
    assert.equal(image.headers.get('cache-control'), 'private, no-store');
    assert.deepEqual(fixture.env, initialEnv);
    const { MAHAVIRAA_RESULTS_REQUEST_NONCES: _ledger, ...properties } = upstream.store;
    assert.deepEqual(properties, initialProperties);
    assert.ok(upstream.calls.every(call => JSON.parse(JSON.parse(call.init.body).payload).input.publication === 'final'));
  } finally {
    assert.ok(path.resolve(root).startsWith(path.join(path.resolve(tmpdir()), 'mahaviraa-artwork-')));
    await rm(root, { recursive: true, force: true });
  }
});
