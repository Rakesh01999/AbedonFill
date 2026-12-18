/**
 * Typed client for the local AbedonFill SMS Gateway
 * (companion/sms-gateway). Extension pages talk to it over localhost/LAN;
 * every request carries the per-run control token.
 */

export const DEFAULT_GATEWAY_URL = 'http://127.0.0.1:8787';
export const GATEWAY_URL_STORAGE_KEY = 'smsGatewayUrl';
export const GATEWAY_TOKEN_SESSION_KEY = 'smsControlToken';

export interface ParsedSms {
  recognized: boolean;
  type: 'PIN_NOTIFICATION' | 'PAYMENT_CONFIRMATION' | 'BALANCE' | 'UNKNOWN' | string;
  pin: string | null;
  fee: string | null;
  applicantName: string | null;
  userId: string | null;
  password: string | null;
  orgCode: string | null;
  suggestedReply: string | null;
  simBalance: string | null;
}

export interface GatewayMessage {
  id: string;
  sender: string;
  body: string;
  parsed: ParsedSms;
  simulated: boolean;
  receivedAt: string;
}

export interface GatewayJobSummary {
  id: string;
  recipient: string;
  status: 'pending' | 'claimed' | 'sent' | 'failed' | string;
  createdAt: string;
  sentAt: string | null;
}

export interface PairedDevice {
  id: string;
  name: string;
  platform: string;
  pairedAt: string;
  lastSeen: number;
  online: boolean;
}

export interface PairingInfo {
  token: string;
  expiresAt: string;
  baseUrl: string;
  pairPayload: string;
  lanReachable: boolean;
  networkIps: Array<{ interface: string; address: string }>;
}

export interface GatewayState {
  ok: boolean;
  app: string;
  version: string;
  devMode: boolean;
  bindHost: string;
  port: number;
  baseUrl: string;
  allowedSenders: string[];
  devices: PairedDevice[];
  pairing: PairingInfo | null;
  messages: GatewayMessage[];
  jobs: GatewayJobSummary[];
}

export interface GatewayHealth {
  ok: boolean;
  app: string;
  version: string;
  devMode: boolean;
}

export class SmsGatewayError extends Error {
  readonly kind: 'network' | 'auth' | 'http';

  constructor(kind: 'network' | 'auth' | 'http', message: string) {
    super(message);
    this.name = 'SmsGatewayError';
    this.kind = kind;
  }
}

/** Normalizes and validates the user-entered gateway URL. */
export function normalizeGatewayUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) throw new Error('Enter the gateway URL');
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    throw new Error('The gateway URL is not valid');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('The gateway URL must use http:// or https://');
  }
  return `${url.protocol}//${url.host}`;
}

/** Origin pattern used for the optional host permission. */
export function gatewayOriginPattern(baseUrl: string): string {
  const url = new URL(baseUrl);
  return `${url.protocol}//${url.hostname}/*`;
}

/**
 * Requests host access to the gateway origin. Must run from a user gesture
 * (button click) so Chrome can show its permission prompt.
 */
export async function ensureGatewayPermission(baseUrl: string): Promise<void> {
  const origin = gatewayOriginPattern(baseUrl);
  if (await chrome.permissions.contains({ origins: [origin] })) return;
  const granted = await chrome.permissions.request({ origins: [origin] });
  if (!granted) {
    throw new Error('Permission to reach the local SMS gateway was denied.');
  }
}

export class SmsGatewayClient {
  readonly baseUrl: string;
  private readonly controlToken: string;

  constructor(baseUrl: string, controlToken: string) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
    this.controlToken = controlToken;
  }

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const url = `${this.baseUrl}${path}`;
    let response: Response;
    try {
      response = await fetch(url, {
        ...init,
        cache: 'no-store',
        headers: {
          'Content-Type': 'application/json',
          'X-Abedon-Control': this.controlToken,
          ...(init.headers || {}),
        },
      });
    } catch {
      throw new SmsGatewayError(
        'network',
        `Cannot reach the SMS gateway at ${this.baseUrl}. Make sure it is running (node companion/sms-gateway/server.mjs).`,
      );
    }
    const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    if (!response.ok) {
      const message = typeof data.error === 'string' ? data.error : `Gateway error (HTTP ${response.status})`;
      throw new SmsGatewayError(response.status === 401 ? 'auth' : 'http', message);
    }
    return data as T;
  }

  health(): Promise<GatewayHealth> {
    return fetch(`${this.baseUrl}/api/health`, { cache: 'no-store' }).then((r) => {
      if (!r.ok) throw new SmsGatewayError('http', `Gateway health check failed (HTTP ${r.status})`);
      return r.json() as Promise<GatewayHealth>;
    }).catch((e) => {
      if (e instanceof SmsGatewayError) throw e;
      throw new SmsGatewayError('network', `Cannot reach the SMS gateway at ${this.baseUrl}.`);
    });
  }

  getState(): Promise<GatewayState> {
    return this.request<GatewayState>('/api/state');
  }

  startPairing(): Promise<{ ok: boolean; pairing: PairingInfo | null }> {
    return this.request('/api/pairing/start', { method: 'POST' });
  }

  sendSms(recipient: string, body: string): Promise<{ ok: boolean; job: GatewayJobSummary }> {
    return this.request('/api/sms/send', {
      method: 'POST',
      body: JSON.stringify({ recipient, body }),
    });
  }

  ackMessage(id: string): Promise<{ ok: boolean; removed: boolean }> {
    return this.request(`/api/messages/${encodeURIComponent(id)}/ack`, { method: 'POST' });
  }

  unpair(): Promise<{ ok: boolean }> {
    return this.request('/api/unpair', { method: 'POST' });
  }

  simulateReply(input: {
    type: 'pin' | 'confirmation';
    pin?: string;
    userId?: string;
    password?: string;
    applicantName?: string;
    orgCode?: string;
  }): Promise<{ ok: boolean; message: GatewayMessage }> {
    return this.request('/api/dev/simulate-reply', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }
}
