#!/usr/bin/env node
/**
 * AbedonFill SMS Gateway CLI.
 *
 * Usage:
 *   node server.mjs [--port 8787] [--lan] [--dev] [--allow-sender 16222]
 *                   [--data-dir <path>] [--public-host 192.168.1.10]
 *
 * The control token printed at startup is required by the extension UI.
 * It is regenerated on every start and never written to disk.
 */

import os from 'node:os';
import path from 'node:path';
import { createGateway } from './gateway.mjs';

const args = process.argv.slice(2);
const hasFlag = (name) => args.includes(name);
const valueOf = (name, fallback) => {
  const index = args.indexOf(name);
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
};
const allowedSenders = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--allow-sender' && args[i + 1]) allowedSenders.push(args[++i]);
}

const port = Number(valueOf('--port', '8787')) || 8787;
const bindHost = hasFlag('--lan') ? '0.0.0.0' : '127.0.0.1';

const gateway = createGateway({
  dataDir: valueOf('--data-dir', path.join(os.homedir(), '.abedonfill-sms')),
  bindHost,
  port,
  devMode: hasFlag('--dev'),
  allowedSenders: allowedSenders.length ? allowedSenders : ['16222'],
  publicHost: valueOf('--public-host', null),
  log: (message, meta) => console.log(`[gateway] ${message}${meta ? ` ${JSON.stringify(meta)}` : ''}`),
});

const { port: actualPort, baseUrl } = await gateway.start(port);

console.log('');
console.log('AbedonFill SMS Gateway is running');
console.log('---------------------------------');
console.log(`URL:           ${baseUrl}`);
console.log(`Bind:          ${bindHost}:${actualPort}`);
console.log(`Dev simulator: ${gateway.devMode ? 'enabled' : 'disabled (--dev to enable)'}`);
console.log('');
console.log('Control token (paste into AbedonFill -> SMS Sync):');
console.log(`  ${gateway.controlToken}`);
console.log('');
console.log('This token is new on every start and is never stored on disk.');
if (bindHost === '127.0.0.1') {
  console.log('Phone pairing needs LAN access: restart with --lan and use the computer\'s Wi-Fi IP.');
}
console.log('Press Ctrl+C to stop.');
console.log('');

const shutdown = async () => {
  await gateway.stop();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
