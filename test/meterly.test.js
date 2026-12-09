'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { calculateInvoice } = require('../src/billing');
const { createStore, DEMO_API_KEY } = require('../src/store');
const { createApp } = require('../src/app');

test('invoice stays at plan price inside included quota', () => {
  const invoice = calculateInvoice('growth', 68_420);
  assert.equal(invoice.overageUnits, 0);
  assert.equal(invoice.subtotalInr, 1_999);
  assert.equal(invoice.totalInr, 1_999 + Math.round(1_999 * 0.18));
});

test('overage is charged per started block of 1,000 calls', () => {
  const invoice = calculateInvoice('growth', 100_001);
  assert.equal(invoice.overageUnits, 1);
  assert.equal(invoice.overageBlocks, 1);
  assert.equal(invoice.overageInr, 40);
});

test('new keys authenticate once created and stop working after revoke', () => {
  const store = createStore();
  const created = store.createKey('Mobile app');
  assert.ok(created.plainKey.startsWith('mk_live_'));
  assert.equal(store.authenticate(created.plainKey).name, 'Mobile app');
  // Only the hash is retained on the stored record.
  assert.equal(store.keys[0].plainKey, undefined);
  store.revokeKey(created.id);
  assert.equal(store.authenticate(created.plainKey), null);
});

test('metered endpoint bills one unit and rejects bad keys', async (t) => {
  const store = createStore();
  const server = createApp(store);
  await new Promise((resolve) => server.listen(0, resolve));
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`;
  const before = store.usedUnits();

  const bad = await fetch(`${base}/v1/echo`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-api-key': 'mk_live_wrong' },
    body: '{}',
  });
  assert.equal(bad.status, 401);
  assert.equal(store.usedUnits(), before);

  const good = await fetch(`${base}/v1/echo`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-api-key': DEMO_API_KEY },
    body: JSON.stringify({ message: 'hello' }),
  });
  assert.equal(good.status, 200);
  const body = await good.json();
  assert.equal(body.billedUnits, 1);
  assert.equal(store.usedUnits(), before + 1);
});
