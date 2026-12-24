import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fetchProfile } from '../js/github.js';
import { mockFetch } from './fixtures.mjs';

function storage(t) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const data = new Map();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      get length() { return data.size; },
      key: (i) => [...data.keys()][i],
      getItem: (k) => data.get(k) ?? null,
      setItem: (k, value) => data.set(k, value),
      removeItem: (k) => data.delete(k),
    },
  });
  const original = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = original;
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else delete globalThis.localStorage;
  });
  return data;
}

test('partial results are returned immediately but retried on the next lookup', async (t) => {
  const data = storage(t);
  mockFetch();
  const healthy = globalThis.fetch;
  globalThis.fetch = (url) => url.includes('/repos?')
    ? Promise.resolve(new Response('{}', { status: 503 })) : healthy(url);
  const partial = await fetchProfile('demo-maintainer');
  assert.deepEqual(partial.partial, ['repos']);
  assert.equal(data.size, 0);
  const calls = mockFetch();
  const complete = await fetchProfile('demo-maintainer');
  assert.ok(complete.repos.length > 0);
  assert.ok(calls.length > 0);
  calls.length = 0;
  await fetchProfile('demo-maintainer');
  assert.equal(calls.length, 0);
});

test('a light refresh cannot replace a complete cached profile', async (t) => {
  storage(t);
  const calls = mockFetch();
  await fetchProfile('demo-maintainer');
  await fetchProfile('demo-maintainer', { useCache: false, light: true });
  calls.length = 0;
  assert.equal((await fetchProfile('demo-maintainer')).light, false);
  assert.equal(calls.length, 0);
});
