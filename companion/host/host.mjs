/**
 * AbedonFill Companion Host (Native Messaging)
 *
 * Runs as a Chrome native messaging host. Speaks the length-prefixed JSON
 * protocol on stdin/stdout, owns the local SMS gateway child process, and is
 * the only component that ever sees the gateway control token.
 *
 * The control token is generated with crypto.randomBytes, handed to the
 * gateway child over its stdin pipe (never argv/env), kept in this process's
 * memory, and dropped when the gateway stops. It is never sent to the
 * extension, written to disk, put in a URL, or logged.
 *
 * Commands accepted from the extension are a fixed allowlist. The host never
 * launches arbitrary programs and only proxies allowlisted gateway routes.
 */

import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const COMPANION_VERSION = '1.0.0';
const MAX_MESSAGE_BYTES = 1024 * 1024;
const GATEWAY_START_TIMEOUT_MS = 15000;
const GATEWAY_STOP_TIMEOUT_MS = 3000;

const isWindows = process.platform === 'win32';
const appRoot = isWindows
  ? path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'AbedonFill', 'Companion')
  : path.join(os.homedir(), '.abedonfill', 'companion');
// Shared with the manual gateway so previously paired phones keep working.
const dataDir = path.join(os.homedir(), '.abedonfill-sms');
const runtimeDir = path.join(appRoot, 'runtime');
const lockPath = path.join(runtimeDir, 'host.lock');
const runnerPath = path.join(__dirname, 'gateway-runner.mjs');

let gateway = null; // { child, token, port, lan, ready, stopping }
let lastExit = null; // { code, signal, at } for the "crashed" status
let busy = false;
let lockOwned = false;
let shuttingDown = false;
let queue = Promise.resolve();

/* ==========================================================================
 * Single-instance lock (pid file, no secrets)
 * ========================================================================== */

function processAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error?.code === 'EPERM';
  }
}

function acquireLock() {
  fs.mkdirSync(runtimeDir, { recursive: true });
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const fd = fs.openSync(lockPath, 'wx');
      fs.writeSync(fd, String(process.pid));
      fs.closeSync(fd);
      lockOwned = true;
      return true;
    } catch (error) {
      if (error?.code !== 'EEXIST') return false;
      let pid = 0;
      try {
        pid = Number(fs.readFileSync(lockPath, 'utf8'));
      } catch {
        pid = 0;
      }
      if (pid && processAlive(pid)) return false;
      try {
        fs.unlinkSync(lockPath);
      } catch {
        // Retry once; another process may have cleaned it up already.
      }
    }
  }
  return false;
}

function releaseLock() {
  if (!lockOwned) return;
  lockOwned = false;
  try {
    fs.unlinkSync(lockPath);
  } catch {
    // Already gone.
  }
}

/* ==========================================================================
 * Native messaging protocol
 * ========================================================================== */

let inputBuffer = Buffer.alloc(0);

function send(message) {
  try {
    const json = Buffer.from(JSON.stringify(message), 'utf8');
    const header = Buffer.alloc(4);
    header.writeUInt32LE(json.length, 0);
    process.stdout.write(Buffer.concat([header, json]));
  } catch {
    // The extension port is gone; shutdown continues from stdin end.
  }
}

function sendError(id, code, message) {
  send({ id, ok: false, error: { code, message } });
}

function handleChunk(chunk) {
  inputBuffer = Buffer.concat([inputBuffer, chunk]);
  while (inputBuffer.length >= 4) {
    const length = inputBuffer.readUInt32LE(0);
    if (length > MAX_MESSAGE_BYTES) {
      process.exitCode = 1;
      process.stdin.destroy();
      return;
    }
    if (inputBuffer.length < 4 + length) return;
    const payload = inputBuffer.subarray(4, 4 + length).toString('utf8');
    inputBuffer = inputBuffer.subarray(4 + length);
    let message;
    try {
      message = JSON.parse(payload);
    } catch {
      sendError(undefined, 'invalid-json', 'Message is not valid JSON');
      continue;
    }
    queue = queue.then(() => handleMessage(message)).catch((error) => {
      sendError(undefined, 'internal-error', error?.message || 'Companion error');
    });
  }
}

process.stdin.on('data', handleChunk);
process.stdin.on('end', () => void shutdown());
process.stdin.resume();

/* ==========================================================================
 * Gateway lifecycle
 * ========================================================================== */

function gatewayStatus() {
  if (busy) return { state: 'busy', running: false, lan: false, port: null };
  if (gateway?.ready) return { state: 'running', running: true, lan: gateway.lan, port: gateway.port };
  if (gateway) return { state: 'starting', running: false, lan: gateway.lan, port: null };
  if (lastExit) return { state: 'crashed', running: false, lan: false, port: null, exitCode: lastExit.code };
  return { state: 'stopped', running: false, lan: false, port: null };
}

function waitForReady(state, timeoutMs) {
  return new Promise((resolve, reject) => {
    let buffer = '';
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error('Gateway did not become ready in time'));
    }, timeoutMs);

    const onData = (chunk) => {
      buffer += chunk.toString('utf8');
      let index;
      while ((index = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, index).trim();
        buffer = buffer.slice(index + 1);
        if (!line) continue;
        try {
          const message = JSON.parse(line);
          if (message?.type === 'ready' && Number.isInteger(message.port) && message.port > 0) {
            cleanup();
            state.port = message.port;
            state.ready = true;
            resolve();
            return;
          }
        } catch {
          // Ignore non-protocol output; the gateway is not supposed to write any.
        }
      }
    };

    const onExit = (code) => {
      cleanup();
      reject(new Error(`Gateway exited before it was ready (${code})`));
    };

    function cleanup() {
      clearTimeout(timer);
      state.child.stdout.off('data', onData);
      state.child.off('exit', onExit);
      state.child.off('error', onExit);
    }

    state.child.stdout.on('data', onData);
    state.child.once('exit', onExit);
    state.child.once('error', onExit);
  });
}

async function startGateway(lan) {
  if (busy) {
    const error = new Error('Another AbedonFill window is already using the Companion');
    error.code = 'companion-busy';
    throw error;
  }
  if (gateway?.ready && gateway.lan === lan) return;
  if (gateway) await stopGateway();

  lastExit = null;
  const token = crypto.randomBytes(32).toString('base64url');
  const args = [runnerPath, '--data-dir', dataDir];
  if (lan) args.push('--lan');
  const child = spawn(process.execPath, args, {
    stdio: ['pipe', 'pipe', 'pipe'],
    windowsHide: true,
  });
  const state = { child, token, port: null, lan, ready: false, stopping: false, stderr: '' };
  gateway = state;

  child.stderr.on('data', (chunk) => {
    state.stderr = (state.stderr + chunk.toString('utf8')).slice(-4000);
  });
  child.on('error', (error) => {
    // Keep a permanent listener so a late spawn/pipe error never crashes the host.
    state.stderr = (state.stderr + String(error?.message || error)).slice(-4000);
  });
  child.on('exit', (code, signal) => {
    const intentional = state.stopping;
    if (gateway === state) gateway = null;
    state.token = null;
    state.ready = false;
    if (!intentional && !shuttingDown) {
      lastExit = { code: code ?? -1, signal: signal ?? null, at: Date.now() };
      send({ event: 'gateway-exit', code: code ?? -1 });
    }
  });

  // The token travels over the child's stdin pipe, never argv or the environment.
  try {
    child.stdin.write(`${token}\n`);
  } catch {
    await stopGateway();
    throw new Error('Gateway process could not be started');
  }
  try {
    await waitForReady(state, GATEWAY_START_TIMEOUT_MS);
  } catch (error) {
    await stopGateway();
    throw error;
  }
}

function waitForExit(child, timeoutMs) {
  return new Promise((resolve) => {
    if (child.exitCode !== null) return resolve(true);
    const timer = setTimeout(() => resolve(false), timeoutMs);
    child.once('exit', () => {
      clearTimeout(timer);
      resolve(true);
    });
  });
}

async function stopGateway() {
  const state = gateway;
  if (!state) return;
  state.stopping = true;
  gateway = null;
  try {
    state.child.stdin.write('shutdown\n');
  } catch {
    // The child may already be gone.
  }
  const exited = await waitForExit(state.child, GATEWAY_STOP_TIMEOUT_MS);
  if (!exited) {
    try {
      state.child.kill();
    } catch {
      // Already gone.
    }
    await waitForExit(state.child, 1000);
  }
  state.token = null;
  state.ready = false;
}

/* ==========================================================================
 * Extension command allowlist
 * ========================================================================== */

const GATEWAY_ROUTES = [
  { method: 'GET', matches: (p) => p === '/api/state', hasBody: false },
  { method: 'GET', matches: (p) => p === '/api/pairing', hasBody: false },
  { method: 'POST', matches: (p) => p === '/api/pairing/start', hasBody: false },
  { method: 'POST', matches: (p) => p === '/api/sms/send', hasBody: true },
  { method: 'POST', matches: (p) => /^\/api\/messages\/[A-Za-z0-9-]{1,64}\/ack$/.test(p), hasBody: false },
  { method: 'POST', matches: (p) => p === '/api/unpair', hasBody: false },
];

async function handleGatewayRequest(id, request) {
  if (!gateway?.ready) return sendError(id, 'gateway-unavailable', 'The local gateway is not running');
  if (!request || typeof request !== 'object' || Array.isArray(request)) {
    return sendError(id, 'invalid-request', 'Missing gateway request');
  }
  const method = request.method;
  const requestPath = request.path;
  if (typeof requestPath !== 'string' || requestPath.length > 200) {
    return sendError(id, 'invalid-request', 'Invalid gateway path');
  }
  const route = GATEWAY_ROUTES.find((candidate) => candidate.method === method && candidate.matches(requestPath));
  if (!route) return sendError(id, 'gateway-route-denied', 'This gateway route is not allowed');

  let body;
  if (route.hasBody) {
    if (!request.body || typeof request.body !== 'object') {
      return sendError(id, 'invalid-request', 'Missing request body');
    }
    body = JSON.stringify(request.body);
    if (body.length > 4096) return sendError(id, 'invalid-request', 'Request body is too large');
  }

  try {
    const response = await fetch(`http://127.0.0.1:${gateway.port}${requestPath}`, {
      method,
      headers: {
        'X-Abedon-Control': gateway.token,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body,
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
    });
    const data = await response.json().catch(() => ({}));
    send({ id, ok: true, type: 'gateway', status: response.status, data });
  } catch {
    sendError(id, 'gateway-unavailable', 'Could not reach the local gateway');
  }
}

async function handleMessage(message) {
  if (!message || typeof message !== 'object' || Array.isArray(message)) {
    return sendError(undefined, 'invalid-message', 'Message must be an object');
  }
  const id = typeof message.id === 'string' && message.id.length <= 64 ? message.id : undefined;
  switch (message.type) {
    case 'ping':
      return send({ id, ok: true, type: 'pong', companionVersion: COMPANION_VERSION, platform: process.platform });
    case 'status':
      return send({ id, ok: true, type: 'status', gateway: gatewayStatus() });
    case 'start': {
      const lan = message.lan === true;
      await startGateway(lan);
      return send({ id, ok: true, type: 'status', gateway: gatewayStatus() });
    }
    case 'stop':
      await stopGateway();
      return send({ id, ok: true, type: 'status', gateway: gatewayStatus() });
    case 'gateway':
      return handleGatewayRequest(id, message.request);
    default:
      return sendError(id, 'unknown-command', 'Unknown or disallowed command');
  }
}

/* ==========================================================================
 * Shutdown
 * ========================================================================== */

async function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  try {
    await stopGateway();
  } finally {
    releaseLock();
    process.exit(0);
  }
}

busy = !acquireLock();
