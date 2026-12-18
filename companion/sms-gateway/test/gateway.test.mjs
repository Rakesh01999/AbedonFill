import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, it } from 'node:test';
import { createGateway } from '../gateway.mjs';

const CONTROL = 'test-control-token';

/** @type {Array<{gateway: any, dir: string}>} */
const running = [];

async function startGateway(extra = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'abedonfill-gw-'));
  const gateway = createGateway({ dataDir: dir, controlToken: CONTROL, port: 0, ...extra });
  const { port } = await gateway.start(0);
  running.push({ gateway, dir });
  return { gateway, dir, base: `http://127.0.0.1:${port}` };
}

afterEach(async () => {
  while (running.length) {
    const { gateway, dir } = running.pop();
    await gateway.stop();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

const controlHeaders = { 'X-Abedon-Control': CONTROL, 'Content-Type': 'application/json' };

describe('SMS gateway security', () => {
  it('rejects cross-origin browser requests (no CORS wildcard)', async () => {
    const { base } = await startGateway();
    const res = await fetch(`${base}/api/health`, { headers: { Origin: 'https://evil.example' } });
    assert.equal(res.status, 403);
    const allowed = await fetch(`${base}/api/health`, { headers: { Origin: 'chrome-extension://abcdefghijklmnop' } });
    assert.equal(allowed.status, 200);
    assert.equal(allowed.headers.get('access-control-allow-origin'), 'chrome-extension://abcdefghijklmnop');
    assert.notEqual(allowed.headers.get('access-control-allow-origin'), '*');
  });

  it('requires the control token for sensitive endpoints', async () => {
    const { base } = await startGateway();
    assert.equal((await fetch(`${base}/api/state`)).status, 401);
    assert.equal((await fetch(`${base}/api/state`, { headers: { 'X-Abedon-Control': 'wrong' } })).status, 401);
    assert.equal((await fetch(`${base}/api/state`, { headers: controlHeaders })).status, 200);
  });

  it('pairs once with an expiring, cryptographically random token', async () => {
    let clock = Date.now();
    const { base, gateway } = await startGateway({ now: () => clock });

    const startRes = await fetch(`${base}/api/pairing/start`, { method: 'POST', headers: controlHeaders });
    const start = await startRes.json();
    assert.match(start.pairing.token, /^[A-Za-z0-9_-]{40,}$/);
    assert.match(start.pairing.pairPayload, /^abedonfill-sms:\/\/pair\?/);

    const wrong = await fetch(`${base}/api/pair`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pairingToken: 'not-the-token', deviceName: 'Test phone' }),
    });
    assert.equal(wrong.status, 403);

    const ok = await fetch(`${base}/api/pair`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pairingToken: start.pairing.token, deviceName: 'Test phone', platform: 'android' }),
    });
    assert.equal(ok.status, 200);
    const paired = await ok.json();
    assert.match(paired.deviceToken, /^[A-Za-z0-9_-]{40,}$/);
    assert.equal(gateway.getDevices().length, 1);

    // Single use: the same pairing token cannot pair a second device.
    const reuse = await fetch(`${base}/api/pair`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pairingToken: start.pairing.token, deviceName: 'Second phone' }),
    });
    assert.equal(reuse.status, 403);

    // Expiry: a fresh token stops working after the TTL.
    const second = await (await fetch(`${base}/api/pairing/start`, { method: 'POST', headers: controlHeaders })).json();
    clock += 6 * 60 * 1000;
    const expired = await fetch(`${base}/api/pair`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pairingToken: second.pairing.token, deviceName: 'Late phone' }),
    });
    assert.equal(expired.status, 403);
  });

  it('authenticates every device request and supports unpair', async () => {
    const { base } = await startGateway();
    const pairing = await (await fetch(`${base}/api/pairing/start`, { method: 'POST', headers: controlHeaders })).json();
    const paired = await (await fetch(`${base}/api/pair`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pairingToken: pairing.pairing.token, deviceName: 'Test phone' }),
    })).json();
    const deviceHeaders = { Authorization: `Bearer ${paired.deviceToken}`, 'Content-Type': 'application/json' };

    assert.equal((await fetch(`${base}/api/device/jobs`)).status, 401);
    assert.equal((await fetch(`${base}/api/device/jobs`, { headers: { Authorization: 'Bearer wrong' } })).status, 401);
    assert.equal((await fetch(`${base}/api/device/jobs`, { headers: deviceHeaders })).status, 200);

    const send = await fetch(`${base}/api/sms/send`, {
      method: 'POST',
      headers: controlHeaders,
      body: JSON.stringify({ recipient: '16222', body: 'BPSC YES 12345678' }),
    });
    assert.equal(send.status, 200);
    const jobs = await (await fetch(`${base}/api/device/jobs`, { headers: deviceHeaders })).json();
    assert.equal(jobs.jobs.length, 1);
    assert.equal(jobs.jobs[0].recipient, '16222');

    const report = await fetch(`${base}/api/device/report`, {
      method: 'POST',
      headers: deviceHeaders,
      body: JSON.stringify({ jobId: jobs.jobs[0].id, status: 'sent' }),
    });
    assert.equal(report.status, 200);

    assert.equal((await fetch(`${base}/api/unpair`, { method: 'POST', headers: controlHeaders })).status, 200);
    assert.equal((await fetch(`${base}/api/device/jobs`, { headers: deviceHeaders })).status, 401);
  });

  it('keeps SMS contents in memory only and never in the state file', async () => {
    const { base, dir } = await startGateway();
    const pairing = await (await fetch(`${base}/api/pairing/start`, { method: 'POST', headers: controlHeaders })).json();
    const paired = await (await fetch(`${base}/api/pair`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pairingToken: pairing.pairing.token, deviceName: 'Test phone' }),
    })).json();
    const deviceHeaders = { Authorization: `Bearer ${paired.deviceToken}`, 'Content-Type': 'application/json' };

    const body = 'Your PIN is 87654321. To pay fee type: BPSC YES 87654321';
    const incoming = await fetch(`${base}/api/device/incoming`, {
      method: 'POST',
      headers: deviceHeaders,
      body: JSON.stringify({ sender: '16222', body }),
    });
    assert.equal(incoming.status, 200);
    const parsed = (await incoming.json()).parsed;
    assert.equal(parsed.pin, '87654321');

    const state = await (await fetch(`${base}/api/state`, { headers: controlHeaders })).json();
    assert.equal(state.messages.length, 1);

    const persisted = fs.readFileSync(path.join(dir, 'devices.json'), 'utf8');
    assert.ok(!persisted.includes('87654321'));
    assert.ok(!persisted.includes('PIN'));
    assert.ok(!persisted.includes(body.slice(0, 20)));
    assert.ok(persisted.includes(paired.deviceToken) === false);
    assert.ok(persisted.includes(crypto.createHash('sha256').update(paired.deviceToken).digest('hex')));

    // Acknowledging removes the message from memory.
    await fetch(`${base}/api/messages/${state.messages[0].id}/ack`, { method: 'POST', headers: controlHeaders });
    const after = await (await fetch(`${base}/api/state`, { headers: controlHeaders })).json();
    assert.equal(after.messages.length, 0);
  });

  it('only accepts SMS from the configured sender list', async () => {
    const { base } = await startGateway();
    const pairing = await (await fetch(`${base}/api/pairing/start`, { method: 'POST', headers: controlHeaders })).json();
    const paired = await (await fetch(`${base}/api/pair`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pairingToken: pairing.pairing.token, deviceName: 'Test phone' }),
    })).json();
    const deviceHeaders = { Authorization: `Bearer ${paired.deviceToken}`, 'Content-Type': 'application/json' };
    const res = await fetch(`${base}/api/device/incoming`, {
      method: 'POST',
      headers: deviceHeaders,
      body: JSON.stringify({ sender: '999999', body: 'unrelated message' }),
    });
    assert.equal(res.status, 403);
  });

  it('exposes the reply simulator only in dev mode', async () => {
    const { base: prodBase } = await startGateway();
    const prod = await fetch(`${prodBase}/api/dev/simulate-reply`, {
      method: 'POST',
      headers: controlHeaders,
      body: JSON.stringify({ type: 'pin' }),
    });
    assert.equal(prod.status, 404);

    const { base } = await startGateway({ devMode: true });
    const res = await fetch(`${base}/api/dev/simulate-reply`, {
      method: 'POST',
      headers: controlHeaders,
      body: JSON.stringify({ type: 'pin', pin: '12345678' }),
    });
    assert.equal(res.status, 200);
    const payload = await res.json();
    assert.equal(payload.message.parsed.pin, '12345678');
    assert.equal(payload.message.simulated, true);

    // The simulator still requires the control token.
    const unauthorized = await fetch(`${base}/api/dev/simulate-reply`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'pin' }),
    });
    assert.equal(unauthorized.status, 401);
  });
});
