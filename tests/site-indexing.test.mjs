import assert from 'node:assert/strict';
import test from 'node:test';
import { indexableOrigin } from '../lib/server/site-indexing.mjs';

const env = {
  NODE_ENV: 'production', MAHAVIRAA_PUBLIC_ORIGIN: 'https://exam.example.invalid', MAHAVIRAA_INDEX_PUBLIC_SITE: 'true',
};

test('indexing requires opt-in on the exact configured production hostname', () => {
  assert.equal(indexableOrigin(env, 'exam.example.invalid'), env.MAHAVIRAA_PUBLIC_ORIGIN);
  for (const host of [null, 'localhost:3000', 'preview.example.invalid', 'exam.example.invalid:444']) {
    assert.equal(indexableOrigin(env, host), null);
  }
  for (const patch of [{ NODE_ENV: 'development' }, { MAHAVIRAA_INDEX_PUBLIC_SITE: 'false' }, { MAHAVIRAA_INDEX_PUBLIC_SITE: undefined }]) {
    assert.equal(indexableOrigin({ ...env, ...patch }, 'exam.example.invalid'), null);
  }
});

test('canonical configuration accepts only an exact HTTPS hostname origin', () => {
  for (const origin of ['', 'http://exam.example.invalid', 'https://exam.example.invalid/',
    'https://exam.example.invalid/path', 'https://exam.example.invalid?query=1', 'https://exam.example.invalid:444',
    'https://admin@exam.example.invalid', 'https://localhost', 'https://127.0.0.1']) {
    assert.equal(indexableOrigin({ ...env, MAHAVIRAA_PUBLIC_ORIGIN: origin }, new URL(origin || 'https://localhost').host), null);
  }
});
