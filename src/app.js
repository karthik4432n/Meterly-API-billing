'use strict';

const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { PLANS, calculateInvoice } = require('./billing');
const { createStore } = require('./store');

const INDEX_HTML = path.join(__dirname, '..', 'public', 'index.html');

function sendJson(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body, null, 2));
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 100_000) reject(new Error('Request body too large'));
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function createApp(store = createStore()) {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const route = url.pathname;

    try {
      if (req.method === 'GET' && route === '/') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        return res.end(fs.readFileSync(INDEX_HTML));
      }

      if (req.method === 'GET' && route === '/health') {
        return sendJson(res, 200, { status: 'ok', service: 'meterly' });
      }

      if (req.method === 'GET' && route === '/api/dashboard') {
        return sendJson(res, 200, store.dashboard());
      }

      if (req.method === 'GET' && route === '/api/plans') {
        return sendJson(res, 200, { plans: Object.values(PLANS) });
      }

      if (req.method === 'GET' && route === '/api/keys') {
        return sendJson(res, 200, { keys: store.listKeys() });
      }

      if (req.method === 'POST' && route === '/api/keys') {
        const body = await readJson(req);
        const key = store.createKey(body.name);
        return sendJson(res, 201, {
          key,
          warning: 'Copy this key now. For security, Meterly stores only its hash and cannot show it again.',
        });
      }

      const revokeMatch = route.match(/^\/api\/keys\/([^/]+)$/);
      if (req.method === 'DELETE' && revokeMatch) {
        const key = store.revokeKey(decodeURIComponent(revokeMatch[1]));
        if (!key) return sendJson(res, 404, { error: 'API key not found' });
        return sendJson(res, 200, { key });
      }

      if (req.method === 'GET' && route === '/api/invoice') {
        return sendJson(res, 200, calculateInvoice(store.tenant.plan, store.usedUnits()));
      }

      // Demo helper used by the dashboard buttons. A real deployment would
      // only accept usage from authenticated gateway traffic (below).
      if (req.method === 'POST' && route === '/api/simulate') {
        const body = await readJson(req);
        const units = Math.min(10_000, Math.max(1, Math.floor(body.units) || 1));
        const productionKey = store.keys.find((key) => key.id === 'key_prod');
        store.recordUsage(productionKey, units, '/v1/echo (simulated)');
        return sendJson(res, 200, store.dashboard());
      }

      // The metered customer API. Every successful call is authenticated,
      // rate-limited and recorded as one billable unit.
      if (req.method === 'POST' && route === '/v1/echo') {
        const plainKey = req.headers['x-api-key']
          || String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
        const key = store.authenticate(plainKey);
        if (!key) {
          return sendJson(res, 401, { error: 'Invalid or revoked API key' });
        }

        const rate = store.checkRateLimit(key);
        res.setHeader('X-RateLimit-Limit', String(rate.limit));
        res.setHeader('X-RateLimit-Remaining', String(rate.remaining));
        if (!rate.allowed) {
          return sendJson(res, 429, { error: 'Rate limit exceeded. Try again in a minute.' });
        }

        const body = await readJson(req);
        store.recordUsage(key, 1, '/v1/echo');
        const invoice = calculateInvoice(store.tenant.plan, store.usedUnits());
        return sendJson(res, 200, {
          message: body.message || 'Hello from Meterly',
          billedUnits: 1,
          usedUnits: invoice.usedUnits,
          remainingIncludedUnits: invoice.remainingUnits,
          plan: invoice.planName,
        });
      }

      return sendJson(res, 404, { error: 'Route not found' });
    } catch (error) {
      return sendJson(res, 400, { error: error.message });
    }
  });
}

module.exports = { createApp };
