'use strict';

const crypto = require('node:crypto');
const { getPlan, calculateInvoice } = require('./billing');

const DEMO_API_KEY = 'mk_live_demo_7f3a9c2e51b84d06a1f0';

function hashKey(plainKey) {
  return crypto.createHash('sha256').update(String(plainKey)).digest('hex');
}

function dayKey(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

function makeKeyRecord({ id, tenantId, name, plainKey, createdAt, lastUsedAt = null, status = 'active' }) {
  return {
    id,
    tenantId,
    name,
    prefix: plainKey.slice(0, 14),
    keyHash: hashKey(plainKey),
    createdAt,
    lastUsedAt,
    status,
    totalCalls: 0,
  };
}

function publicKey(record) {
  return {
    id: record.id,
    name: record.name,
    maskedKey: `${record.prefix}••••••••••••`,
    status: record.status,
    createdAt: record.createdAt,
    lastUsedAt: record.lastUsedAt,
    totalCalls: record.totalCalls,
  };
}

function createStore() {
  const tenant = {
    id: 'ten_finlytics',
    company: 'Finlytics',
    plan: 'growth',
    billingEmail: 'billing@finlytics.example',
  };

  const keys = [
    makeKeyRecord({
      id: 'key_prod',
      tenantId: tenant.id,
      name: 'Production',
      plainKey: DEMO_API_KEY,
      createdAt: '2026-11-18T09:30:00.000Z',
      lastUsedAt: new Date().toISOString(),
    }),
    makeKeyRecord({
      id: 'key_staging',
      tenantId: tenant.id,
      name: 'Staging',
      plainKey: 'mk_test_staging_91bd04aa72c84e10',
      createdAt: '2026-11-20T11:15:00.000Z',
      lastUsedAt: '2026-12-08T16:42:00.000Z',
    }),
    makeKeyRecord({
      id: 'key_old',
      tenantId: tenant.id,
      name: 'Old mobile app',
      plainKey: 'mk_live_oldapp_44aa19f0c2d74b31',
      createdAt: '2026-10-02T08:00:00.000Z',
      status: 'revoked',
    }),
  ];
  keys[0].totalCalls = 61_240;
  keys[1].totalCalls = 7_180;

  // Daily aggregates keep the demo light; production would append one
  // immutable usage event per request and roll it up asynchronously.
  const seed = [3120, 3480, 3910, 3640, 4210, 4980, 4620, 5350, 5120, 5740, 5480, 6030, 5910, 5830];
  const dailyUsage = new Map();
  seed.forEach((units, index) => {
    const date = new Date();
    date.setUTCDate(date.getUTCDate() - (seed.length - 1 - index));
    dailyUsage.set(dayKey(date), units);
  });

  const recentEvents = [];
  const rateWindows = new Map();

  function usedUnits() {
    return [...dailyUsage.values()].reduce((sum, units) => sum + units, 0);
  }

  function recordUsage(keyRecord, units = 1, endpoint = '/v1/echo') {
    const today = dayKey();
    dailyUsage.set(today, (dailyUsage.get(today) || 0) + units);
    keyRecord.totalCalls += units;
    keyRecord.lastUsedAt = new Date().toISOString();
    recentEvents.unshift({
      id: `evt_${crypto.randomUUID().slice(0, 8)}`,
      keyName: keyRecord.name,
      endpoint,
      units,
      at: new Date().toISOString(),
    });
    recentEvents.splice(12);
  }

  function checkRateLimit(keyRecord) {
    const limit = getPlan(tenant.plan).rateLimitPerMinute;
    const now = Date.now();
    const windowStart = now - 60_000;
    const hits = (rateWindows.get(keyRecord.id) || []).filter((at) => at > windowStart);
    if (hits.length >= limit) {
      rateWindows.set(keyRecord.id, hits);
      return { allowed: false, limit, remaining: 0 };
    }
    hits.push(now);
    rateWindows.set(keyRecord.id, hits);
    return { allowed: true, limit, remaining: limit - hits.length };
  }

  return {
    tenant,
    keys,
    recentEvents,
    usedUnits,
    recordUsage,
    checkRateLimit,

    listKeys() {
      return keys.map(publicKey);
    },

    createKey(name) {
      const plainKey = `mk_live_${crypto.randomBytes(18).toString('hex')}`;
      const record = makeKeyRecord({
        id: `key_${crypto.randomUUID().slice(0, 8)}`,
        tenantId: tenant.id,
        name: String(name || 'Untitled key').slice(0, 60),
        plainKey,
        createdAt: new Date().toISOString(),
      });
      keys.unshift(record);
      // The plain key is returned exactly once. Only its SHA-256 hash is kept.
      return { ...publicKey(record), plainKey };
    },

    revokeKey(id) {
      const record = keys.find((key) => key.id === id);
      if (!record) return null;
      record.status = 'revoked';
      return publicKey(record);
    },

    authenticate(plainKey) {
      if (!plainKey) return null;
      const incoming = Buffer.from(hashKey(plainKey));
      return keys.find((key) => {
        const stored = Buffer.from(key.keyHash);
        return key.status === 'active'
          && stored.length === incoming.length
          && crypto.timingSafeEqual(stored, incoming);
      }) || null;
    },

    usageSeries(days = 14) {
      return [...dailyUsage.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .slice(-days)
        .map(([date, units]) => ({ date, units }));
    },

    dashboard() {
      const invoice = calculateInvoice(tenant.plan, usedUnits());
      return {
        tenant,
        plan: getPlan(tenant.plan),
        invoice,
        activeKeys: keys.filter((key) => key.status === 'active').length,
        usage: this.usageSeries(14),
        recentEvents,
      };
    },
  };
}

module.exports = { createStore, hashKey, DEMO_API_KEY };
