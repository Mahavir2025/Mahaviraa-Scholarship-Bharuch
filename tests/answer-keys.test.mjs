import assert from 'node:assert/strict';
import test from 'node:test';
import { clarificationDestination, resourceDestination } from '../lib/server/answer-key-destinations.mjs';
import { resolveAnswerKeys } from '../lib/server/answer-keys.mjs';
import { examples, folderUrl, pdfUrl, downloadUrl, formUrl, invalidUrl, withheldUrl } from './fixtures/answer-keys.mjs';

const resolve = input => resolveAnswerKeys(JSON.stringify(input));

test('default state has provisional categories and no public destinations', () => {
  const result = resolveAnswerKeys();
  assert.equal(result.status, 'unreleased');
  assert.equal(result.clarification.status, 'unreleased');
  assert.deepEqual(result.rows.map(row => row.title), ['Standard 9', 'Standard 10', 'Standard 11']);
  assert.ok(result.rows.every(row => row.status === 'unreleased' && !Object.hasOwn(row, 'href')));
  assert.deepEqual(resolveAnswerKeys(''), result);
});

test('an explicit site switch and an explicit item switch are both required', () => {
  const stored = examples.unreleased;
  for (const enabled of [undefined, false, 'true', 1, null]) {
    const result = resolve({ ...stored, catalogue: { ...stored.catalogue, enabled } });
    assert.doesNotMatch(JSON.stringify(result), /SYNTHETIC_PHASE04A|PRIVATE_PHASE04A/);
  }
  for (const published of [undefined, false, 'true', 1, null]) {
    const [resource] = examples.folder.catalogue.resources;
    const result = resolve({ catalogue: { enabled: true, resources: [{ ...resource, published }] } });
    assert.equal(result.status, 'unreleased');
    assert.equal(result.rows[0].status, 'unreleased');
    assert.doesNotMatch(JSON.stringify(result), /SYNTHETIC_PHASE04A/);
  }
});

test('an approved folder is presented as a single link', () => {
  const result = resolve(examples.folder);
  assert.equal(result.status, 'released');
  assert.equal(result.rows.length, 1);
  assert.equal(result.rows[0].href, folderUrl);
  assert.equal(result.rows[0].action, 'Open Official Answer Keys');
});

test('PDF viewer and actual download URL get distinct actions', () => {
  const result = resolve(examples.multiple);
  assert.equal(result.status, 'released');
  assert.deepEqual(result.rows.map(({ href, action }) => [href, action]), [
    [pdfUrl, 'View Answer Key'], [downloadUrl, 'Download PDF'],
  ]);
  assert.deepEqual(result.rows[0].metadata, ['Standard 8 to 9', 'English', 'CBSE', 'Set A']);
});

test('partial publication never serializes withheld URLs, times or private fields', () => {
  const resources = examples.partial.catalogue.resources.map(row => ({ ...row, internal: withheldUrl }));
  const result = resolve({ catalogue: { enabled: true, resources } });
  assert.equal(result.status, 'partial');
  assert.deepEqual(result.rows.map(row => row.status), ['released', 'unreleased', 'unreleased']);
  assert.doesNotMatch(JSON.stringify(result), /PRIVATE_PHASE04A|2026-12-21|internal/);
});

test('invalid and missing resources remain unavailable while approved peers stay visible', () => {
  for (const fixture of [examples.invalid, examples.missing]) {
    const result = resolve(fixture);
    assert.equal(result.status, 'unavailable');
    assert.deepEqual(result.rows, [{ title: 'Standard 9 answer key', status: 'unavailable' }]);
    assert.doesNotMatch(JSON.stringify(result), /PRIVATE_PHASE04A|https:/);
    const mixed = resolve({ catalogue: { enabled: true, resources: [
      ...examples.folder.catalogue.resources, ...fixture.catalogue.resources,
    ] } });
    assert.equal(mixed.status, 'partial');
    assert.equal(mixed.rows[0].href, folderUrl);
    assert.equal(mixed.rows[1].status, 'unavailable');
  }
});

test('malformed catalogues fail closed without blocking independent clarification', () => {
  assert.equal(resolveAnswerKeys('{bad').status, 'unavailable');
  for (const catalogue of [null, [], 'bad', { enabled: true }, { enabled: true, resources: [] }]) {
    const result = resolve({ catalogue, clarification: examples.clarification.clarification });
    assert.equal(result.status, 'unavailable');
    assert.equal(result.clarification.href, formUrl);
    assert.deepEqual(result.rows, []);
  }
});

test('clarification may be open independently and withheld addresses remain private', () => {
  const formOnly = resolve(examples.clarification);
  assert.equal(formOnly.status, 'unreleased');
  assert.deepEqual(formOnly.clarification, { status: 'released', href: formUrl });
  for (const enabled of [undefined, false, 'true', null]) {
    const result = resolve({ ...examples.folder, clarification: { enabled, url: formUrl } });
    assert.equal(result.status, 'released');
    assert.doesNotMatch(JSON.stringify(result), /SYNTHETIC_PHASE04A_FORM/);
  }
  for (const fixture of [examples.invalid, examples.missing]) {
    assert.deepEqual(resolve(fixture).clarification, { status: 'unavailable' });
  }
});

test('publication timestamp is optional metadata and never implies approval', () => {
  const [entry] = examples.folder.catalogue.resources;
  const config = patch => ({ catalogue: { enabled: true, resources: [{ ...entry, ...patch }] } });
  for (const publishedAt of [undefined, 'unconfirmed', '2026-12-21T15:00', '2026-02-30T15:00:00Z']) {
    const result = resolve(config({ publishedAt }));
    assert.equal(result.status, 'released');
    assert.equal(result.rows[0].publishedAt, undefined);
  }
  const publishedAt = '2026-12-21T15:00:00+05:30';
  assert.equal(resolve(config({ publishedAt })).rows[0].publishedAt, publishedAt);
  assert.equal(resolve(config({ publishedAt, published: false })).rows[0].publishedAt, undefined);
});

test('an accidentally pasted destination is not emitted as row metadata or title', () => {
  const [resource] = examples.folder.catalogue.resources;
  const resources = [{ ...resource, title: withheldUrl }, { ...resource, paper: withheldUrl }];
  const result = resolve({ catalogue: { enabled: true, resources } });
  assert.equal(result.rows[0].status, 'unavailable');
  assert.deepEqual(result.rows[1].metadata, []);
  assert.doesNotMatch(JSON.stringify(result), /PRIVATE_PHASE04A/);
});

test('only matching HTTPS Drive resource formats and safe share parameters are accepted', () => {
  assert.ok(resourceDestination('drive-folder', `${folderUrl}?usp=sharing&resourcekey=0-example`));
  assert.ok(resourceDestination('pdf', `${pdfUrl}?usp=drive_link`));
  assert.ok(resourceDestination('pdf', `${downloadUrl}&resourcekey=0-example`));
  for (const value of [invalidUrl, pdfUrl, folderUrl.replace('https:', 'http:'), folderUrl.replace('drive.google.com', 'drive.google.com.example.invalid'),
    folderUrl.replace('drive.google.com', 'example@drive.google.com'), folderUrl.replace('drive.google.com', 'drive.google.com:444'),
    `${folderUrl}?redirect=https://example.invalid`, `${folderUrl}?usp=sharing&usp=sharing`, `${folderUrl}#details`,
    'https://drive.google.com/open?id=SYNTHETIC_PHASE04A_FOLDER', 'javascript:alert(1)']) {
    assert.equal(resourceDestination('drive-folder', value), null, value);
  }
  assert.equal(resourceDestination('pdf', folderUrl), null);
  assert.equal(resourceDestination('pdf', downloadUrl.replace('download', 'view')), null);
  assert.equal(resourceDestination('pdf', `${downloadUrl}&id=SECOND_ID`), null);
  assert.equal(resourceDestination('unknown', pdfUrl), null);
});

test('only official Google Forms reader and short-link formats are accepted', () => {
  assert.equal(clarificationDestination(formUrl + '?usp=sf_link'), formUrl + '?usp=sf_link');
  const short = 'https://forms.gle/SYNTHETIC_FORM_LINK';
  assert.equal(clarificationDestination(short), short);
  for (const value of [invalidUrl, pdfUrl, formUrl.replace('viewform', 'edit'), formUrl.replace('https:', 'http:'),
    formUrl.replace('docs.google.com', 'docs.google.com.example.invalid'), short + '/redirect', short + '?ref=test',
    formUrl + '?entry.1=private-data', formUrl + '#fragment']) {
    assert.equal(clarificationDestination(value), null, value);
  }
});
