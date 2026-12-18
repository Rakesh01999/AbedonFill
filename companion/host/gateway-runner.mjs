/**
 * Gateway process launched by the Companion Host.
 *
 * The control token arrives on stdin (first line), never on the command line
 * or in the environment. The host keeps the write end of that pipe open for
 * the process lifetime, so if the host dies the gateway sees EOF and shuts
 * down too. A "shutdown" line asks for a graceful stop.
 */

import { createGateway } from '../sms-gateway/gateway.mjs';

const args = process.argv.slice(2);
const hasFlag = (name) => args.includes(name);
const valueOf = (name, fallback) => {
  const index = args.indexOf(name);
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
};

const lan = hasFlag('--lan');
const dataDir = valueOf('--data-dir', undefined);

let token = '';
let started = false;
let shuttingDown = false;
let gateway = null;
let buffer = '';

process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => {
  buffer += chunk;
  let index;
  while ((index = buffer.indexOf('\n')) >= 0) {
    const line = buffer.slice(0, index).trim();
    buffer = buffer.slice(index + 1);
    if (!started) {
      if (!line) continue;
      token = line;
      started = true;
      void start();
    } else if (line === 'shutdown') {
      void shutdown();
    }
  }
});
process.stdin.on('end', () => void shutdown());
process.stdin.resume();

const startupTimer = setTimeout(() => {
  if (!started) void shutdown();
}, 30000);

async function start() {
  clearTimeout(startupTimer);
  if (token.length < 32) {
    process.stderr.write('Gateway: missing control token\n');
    await shutdown();
    return;
  }
  gateway = createGateway({
    dataDir,
    bindHost: lan ? '0.0.0.0' : '127.0.0.1',
    port: 0,
    controlToken: token,
    allowedSenders: ['16222'],
    log: (message, meta) => {
      // Diagnostics only; never SMS contents or credentials.
      process.stderr.write(`[gateway] ${message}${meta ? ` ${JSON.stringify(meta)}` : ''}\n`);
    },
  });
  const { port } = await gateway.start(0);
  // The token is no longer needed in this scope; keep it only inside the
  // gateway instance's in-memory configuration.
  token = '';
  process.stdout.write(`${JSON.stringify({ type: 'ready', port, lan })}\n`);
}

async function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  clearTimeout(startupTimer);
  try {
    if (gateway) await gateway.stop();
  } finally {
    process.exit(0);
  }
}
