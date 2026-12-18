/**
 * AbedonFill SMS Gateway — a small local bridge between the Chrome extension
 * and the Android companion app.
 *
 * Security model (deliberately stronger than the reference gateway):
 *  - Binds to loopback by default; LAN access is an explicit `--lan` opt-in.
 *  - Two independent credentials:
 *      control token  (extension -> gateway; regenerated every start)
 *      device token   (phone -> gateway; issued once at pairing, stored hashed)
 *  - Pairing tokens are 256-bit, expire after 5 minutes and are single-use.
 *  - CORS is restricted to chrome-extension:// origins (no `*`).
 *  - SMS bodies, PINs and passwords are held in memory only, capped and
 *    auto-expired; only device token hashes are persisted.
 *  - Request bodies are size-limited and pairing attempts are rate-limited.
 */

import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { buildSimulatedReply, parseTeletalkSms } from './sms-parser.mjs';

export const GATEWAY_VERSION = '1.0.0';

const MAX_BODY_BYTES = 32 * 1024;
const PAIRING_TTL_MS = 5 * 60 * 1000;
const MESSAGE_TTL_MS = 15 * 60 * 1000;
const JOB_TTL_MS = 10 * 60 * 1000;
const MAX_MESSAGES = 50;
const MAX_JOBS = 25;
const ONLINE_MS = 60 * 1000;

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const sha256 = (value) => crypto.createHash('sha256').update(String(value)).digest('hex');
const randomToken = () => crypto.randomBytes(32).toString('base64url');

function safeEqual(a, b) {
  const left = Buffer.from(String(a ?? ''));
  const right = Buffer.from(String(b ?? ''));
  if (left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
}

function normalizeSender(sender) {
  return String(sender ?? '').replace(/[^\d+]/g, '');
}

function lanAddresses() {
  const out = [];
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name] || []) {
      if (iface.family === 'IPv4' && !iface.internal && !iface.address.startsWith('169.254')) {
        out.push({ interface: name, address: iface.address });
      }
    }
  }
  return out;
}

function validDevice(value) {
  return (
    value &&
    typeof value === 'object' &&
    typeof value.id === 'string' &&
    typeof value.tokenHash === 'string' &&
    /^[a-f0-9]{64}$/.test(value.tokenHash)
  );
}

/**
 * @param {{
 *   dataDir?: string,
 *   controlToken?: string,
 *   bindHost?: string,
 *   port?: number,
 *   devMode?: boolean,
 *   allowedSenders?: string[],
 *   now?: () => number,
 *   log?: (message: string, meta?: object) => void,
 *   publicHost?: string,
 * }} [options]
 */
export function createGateway(options = {}) {
  const dataDir = options.dataDir || path.join(os.homedir(), '.abedonfill-sms');
  const controlToken = options.controlToken || randomToken();
  const bindHost = options.bindHost || '127.0.0.1';
  const desiredPort = options.port ?? 8787;
  const devMode = options.devMode === true;
  const now = options.now || (() => Date.now());
  const log = options.log || (() => {});
  const publicHost = options.publicHost || null;
  const allowedSenders = (options.allowedSenders || ['16222']).map(normalizeSender).filter(Boolean);

  const devicesFile = path.join(dataDir, 'devices.json');
  let devices = [];
  try {
    const raw = JSON.parse(fs.readFileSync(devicesFile, 'utf8'));
    devices = Array.isArray(raw?.devices) ? raw.devices.filter(validDevice) : [];
  } catch {
    devices = [];
  }

  let pairing = null;
  let messages = [];
  let jobs = [];
  const rate = new Map();
  let server = null;
  let actualPort = desiredPort;

  function saveDevices() {
    fs.mkdirSync(dataDir, { recursive: true });
    const tmp = `${devicesFile}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify({ version: 1, devices }, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmp, devicesFile);
  }

  function allow(key, limit, windowMs) {
    const t = now();
    const entry = rate.get(key);
    if (!entry || entry.resetAt <= t) {
      rate.set(key, { count: 1, resetAt: t + windowMs });
      return true;
    }
    if (entry.count >= limit) return false;
    entry.count += 1;
    return true;
  }

  function prune() {
    const t = now();
    messages = messages.filter((m) => t - Date.parse(m.receivedAt) < MESSAGE_TTL_MS);
    // A claimed job is never re-delivered automatically (that could send a
    // duplicate, chargeable SMS); it simply expires if the phone never
    // reports back, and the user can queue the message again.
    jobs = jobs.filter((j) => t - Date.parse(j.createdAt) < JOB_TTL_MS);
    if (messages.length > MAX_MESSAGES) messages = messages.slice(0, MAX_MESSAGES);
    if (jobs.length > MAX_JOBS) jobs = jobs.slice(-MAX_JOBS);
  }

  function currentPairing() {
    if (pairing && pairing.expiresAt <= now()) pairing = null;
    return pairing;
  }

  function baseUrl() {
    const host =
      publicHost ||
      (bindHost === '127.0.0.1' || bindHost === 'localhost' || bindHost === '::1'
        ? '127.0.0.1'
        : lanAddresses()[0]?.address || '127.0.0.1');
    return `http://${host}:${actualPort}`;
  }

  function pairingInfo() {
    const current = currentPairing();
    if (!current) return null;
    const base = baseUrl();
    const payload = `abedonfill-sms://pair?url=${encodeURIComponent(base)}&token=${current.token}`;
    return {
      token: current.token,
      expiresAt: new Date(current.expiresAt).toISOString(),
      baseUrl: base,
      pairPayload: payload,
      lanReachable: bindHost !== '127.0.0.1' && bindHost !== 'localhost' && bindHost !== '::1',
      networkIps: lanAddresses(),
    };
  }

  function startPairing() {
    const token = randomToken();
    pairing = { token, createdAt: now(), expiresAt: now() + PAIRING_TTL_MS, used: false };
    return pairingInfo();
  }

  function devicePublic(device) {
    return {
      id: device.id,
      name: device.name,
      platform: device.platform,
      pairedAt: device.pairedAt,
      lastSeen: device.lastSeen || 0,
      online: now() - (device.lastSeen || 0) < ONLINE_MS,
    };
  }

  function senderAllowed(sender) {
    const normalized = normalizeSender(sender);
    if (!normalized) return false;
    return allowedSenders.some(
      (allowed) => normalized === allowed || normalized.endsWith(allowed) || allowed.endsWith(normalized),
    );
  }

  function addMessage({ sender, body, simulated = false }) {
    const parsed = parseTeletalkSms(body);
    const message = {
      id: crypto.randomUUID(),
      sender: normalizeSender(sender) || 'unknown',
      body: String(body).slice(0, 1000),
      parsed,
      simulated,
      receivedAt: new Date(now()).toISOString(),
    };
    messages.unshift(message);
    prune();
    return message;
  }

  function pendingJobs() {
    return jobs.filter((job) => job.status === 'pending');
  }

  function corsAllowed(req) {
    const origin = req.headers.origin;
    if (!origin) return null; // native app / curl: no browser origin
    if (origin.startsWith('chrome-extension://')) return origin;
    const host = req.headers.host;
    if (host && (origin === `http://${host}` || origin === `https://${host}`)) return origin;
    return false;
  }

  function send(res, status, payload) {
    const data = JSON.stringify(payload);
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
    });
    res.end(data);
  }

  async function readJson(req) {
    let size = 0;
    const chunks = [];
    for await (const chunk of req) {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) throw new HttpError(413, 'Request body is too large');
      chunks.push(chunk);
    }
    if (!chunks.length) return {};
    try {
      return JSON.parse(Buffer.concat(chunks).toString('utf8'));
    } catch {
      throw new HttpError(400, 'Invalid JSON body');
    }
  }

  function requireControl(req) {
    const provided = req.headers['x-abedon-control'];
    if (!provided || !safeEqual(provided, controlToken)) {
      throw new HttpError(401, 'Missing or invalid control token');
    }
  }

  function requireDevice(req) {
    const header = req.headers.authorization || '';
    const match = header.match(/^Bearer\s+(.+)$/);
    if (!match) throw new HttpError(401, 'Missing device token');
    const hash = sha256(match[1]);
    const device = devices.find((d) => safeEqual(d.tokenHash, hash));
    if (!device) throw new HttpError(401, 'Unknown or revoked device');
    device.lastSeen = now();
    return device;
  }

  async function handle(req, res) {
    const origin = corsAllowed(req);
    if (origin === false) {
      send(res, 403, { ok: false, error: 'Origin not allowed' });
      return;
    }
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Abedon-Control, Authorization');
      res.setHeader('Access-Control-Max-Age', '600');
    }
    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    const url = new URL(req.url || '/', 'http://localhost');
    const pathname = url.pathname;
    const method = req.method || 'GET';
    const ip = req.socket.remoteAddress || 'unknown';

    if (method === 'GET' && pathname === '/api/health') {
      send(res, 200, { ok: true, app: 'AbedonFill SMS Gateway', version: GATEWAY_VERSION, devMode });
      return;
    }

    /* ---------- extension (control) ---------- */
    if (pathname.startsWith('/api/') && !pathname.startsWith('/api/device/') && pathname !== '/api/pair') {
      requireControl(req);
    }

    if (method === 'POST' && pathname === '/api/pairing/start') {
      send(res, 200, { ok: true, pairing: startPairing() });
      return;
    }
    if (method === 'GET' && pathname === '/api/pairing') {
      send(res, 200, { ok: true, pairing: pairingInfo() });
      return;
    }
    if (method === 'GET' && pathname === '/api/state') {
      prune();
      send(res, 200, {
        ok: true,
        app: 'AbedonFill SMS Gateway',
        version: GATEWAY_VERSION,
        devMode,
        bindHost,
        port: actualPort,
        baseUrl: baseUrl(),
        allowedSenders,
        devices: devices.map(devicePublic),
        pairing: pairingInfo(),
        messages,
        jobs: jobs.map((job) => ({
          id: job.id,
          recipient: job.recipient,
          status: job.status,
          createdAt: job.createdAt,
          sentAt: job.sentAt || null,
        })),
      });
      return;
    }
    if (method === 'POST' && pathname === '/api/sms/send') {
      const body = await readJson(req);
      const recipient = String(body.recipient ?? '').trim();
      const text = String(body.body ?? '').trim();
      if (!/^\+?[0-9]{3,15}$/.test(recipient)) throw new HttpError(400, 'Recipient must be a phone number or short code');
      if (!text || text.length > 320) throw new HttpError(400, 'Message body must be 1-320 characters');
      const job = {
        id: crypto.randomUUID(),
        recipient,
        body: text,
        status: 'pending',
        createdAt: new Date(now()).toISOString(),
      };
      jobs.push(job);
      prune();
      send(res, 200, { ok: true, job: { id: job.id, recipient: job.recipient, status: job.status, createdAt: job.createdAt } });
      return;
    }
    const ackMatch = pathname.match(/^\/api\/messages\/([A-Za-z0-9-]+)\/ack$/);
    if (method === 'POST' && ackMatch) {
      const id = ackMatch[1];
      const before = messages.length;
      messages = messages.filter((m) => m.id !== id);
      send(res, 200, { ok: true, removed: messages.length !== before });
      return;
    }
    if (method === 'POST' && pathname === '/api/unpair') {
      devices = [];
      pairing = null;
      messages = [];
      jobs = [];
      saveDevices();
      send(res, 200, { ok: true });
      return;
    }
    if (method === 'POST' && pathname === '/api/dev/simulate-reply') {
      if (!devMode) throw new HttpError(404, 'Not found');
      const body = await readJson(req);
      const text = buildSimulatedReply(body);
      const message = addMessage({ sender: '16222', body: text, simulated: true });
      send(res, 200, { ok: true, message });
      return;
    }

    /* ---------- phone pairing ---------- */
    if (method === 'POST' && pathname === '/api/pair') {
      if (!allow(`pair:${ip}`, 5, 60 * 1000)) throw new HttpError(429, 'Too many pairing attempts. Wait a minute and try again.');
      const body = await readJson(req);
      const token = String(body.pairingToken ?? '');
      const current = currentPairing();
      if (!current || current.used || !safeEqual(token, current.token)) {
        log('Pairing attempt rejected');
        throw new HttpError(403, 'Pairing code is invalid or has expired');
      }
      current.used = true;
      pairing = null;
      const deviceToken = randomToken();
      const device = {
        id: crypto.randomUUID(),
        name: String(body.deviceName ?? 'Android phone').replace(/[<>]/g, '').slice(0, 60) || 'Android phone',
        platform: String(body.platform ?? 'android').slice(0, 20),
        tokenHash: sha256(deviceToken),
        pairedAt: new Date(now()).toISOString(),
        lastSeen: now(),
      };
      devices.push(device);
      saveDevices();
      log('Phone paired', { deviceId: device.id });
      send(res, 200, { ok: true, deviceToken, device: devicePublic(device) });
      return;
    }

    /* ---------- phone (device) ---------- */
    if (method === 'GET' && pathname === '/api/device/jobs') {
      requireDevice(req);
      const pending = pendingJobs();
      for (const job of pending) {
        job.status = 'claimed';
        job.claimedAt = now();
      }
      send(res, 200, {
        ok: true,
        jobs: pending.map((job) => ({ id: job.id, recipient: job.recipient, body: job.body })),
      });
      return;
    }
    if (method === 'POST' && pathname === '/api/device/report') {
      requireDevice(req);
      const body = await readJson(req);
      const job = jobs.find((j) => j.id === String(body.jobId ?? ''));
      if (!job) throw new HttpError(404, 'Unknown job');
      job.status = body.status === 'failed' ? 'failed' : 'sent';
      job.sentAt = new Date(now()).toISOString();
      job.body = null; // the outgoing message is not retained after sending
      send(res, 200, { ok: true });
      return;
    }
    if (method === 'POST' && pathname === '/api/device/incoming') {
      requireDevice(req);
      const body = await readJson(req);
      const sender = String(body.sender ?? '');
      const text = String(body.body ?? '');
      if (!text || text.length > 1000) throw new HttpError(400, 'SMS body is required (max 1000 chars)');
      if (!senderAllowed(sender)) throw new HttpError(403, 'Sender is not in the allowed list');
      const message = addMessage({ sender, body: text });
      send(res, 200, { ok: true, id: message.id, parsed: message.parsed });
      return;
    }
    if (method === 'POST' && pathname === '/api/device/heartbeat') {
      requireDevice(req);
      send(res, 200, { ok: true, pendingJobs: pendingJobs().length });
      return;
    }

    throw new HttpError(404, 'Not found');
  }

  const httpServer = http.createServer((req, res) => {
    handle(req, res).catch((err) => {
      const status = err instanceof HttpError ? err.status : 500;
      if (status === 500) log('Gateway request failed', { name: err?.name });
      if (!res.headersSent) send(res, status, { ok: false, error: err?.message || 'Gateway error' });
      else res.end();
    });
  });

  return {
    server: httpServer,
    controlToken,
    bindHost,
    devMode,
    start(port = desiredPort) {
      return new Promise((resolve, reject) => {
        httpServer.once('error', reject);
        httpServer.listen(port, bindHost, () => {
          httpServer.off('error', reject);
          actualPort = httpServer.address().port;
          resolve({ port: actualPort, baseUrl: baseUrl() });
        });
      });
    },
    stop() {
      return new Promise((resolve) => httpServer.close(() => resolve()));
    },
    startPairing,
    pairingInfo,
    getMessages: () => messages,
    getJobs: () => jobs,
    getDevices: () => devices,
    addMessage,
  };
}
