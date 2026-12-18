/**
 * Client for the AbedonFill Companion Host over Chrome Native Messaging.
 *
 * The Companion owns the local gateway lifecycle and its control token; the
 * extension only sends allowlisted commands and receives non-secret status
 * (plus the gateway's own pairing/message payloads). Nothing here persists
 * credentials: the native port lives in memory for the current page session.
 */

export const COMPANION_HOST_NAME = 'com.abedonfill.companion';

export interface CompanionGatewayStatus {
  state: 'stopped' | 'starting' | 'running' | 'crashed' | 'busy';
  running: boolean;
  lan: boolean;
  port: number | null;
  exitCode?: number;
}

export class CompanionError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'CompanionError';
    this.code = code;
  }
}

interface Pending {
  resolve: (value: any) => void;
  reject: (error: Error) => void;
  timer: number;
}

const REQUEST_TIMEOUT_MS = 20000;

export class CompanionClient {
  private port: chrome.runtime.Port;
  private nextId = 1;
  private pending = new Map<string, Pending>();
  private exitListeners = new Set<(code: number) => void>();
  private disconnectListeners = new Set<(error: CompanionError) => void>();
  private closed = false;

  private constructor(port: chrome.runtime.Port) {
    this.port = port;
    this.port.onMessage.addListener(this.handleMessage);
    this.port.onDisconnect.addListener(this.handleDisconnect);
  }

  /** Opens the native port and verifies the Companion answers. */
  static async connect(): Promise<CompanionClient> {
    const port = chrome.runtime.connectNative(COMPANION_HOST_NAME);
    const client = new CompanionClient(port);
    try {
      await client.ping();
    } catch (error) {
      client.disconnect();
      throw error;
    }
    return client;
  }

  private handleMessage = (message: any): void => {
    if (message && typeof message === 'object' && typeof message.id === 'string') {
      const pending = this.pending.get(message.id);
      if (pending) {
        this.pending.delete(message.id);
        clearTimeout(pending.timer);
        if (message.ok === false) {
          const code = String(message.error?.code || 'companion-error');
          pending.reject(new CompanionError(code, String(message.error?.message || 'Companion error')));
        } else {
          pending.resolve(message);
        }
        return;
      }
    }
    if (message?.event === 'gateway-exit') {
      const code = Number(message.code ?? -1);
      this.exitListeners.forEach((listener) => listener(code));
    }
  };

  private handleDisconnect = (): void => {
    const lastError = chrome.runtime.lastError;
    const raw = lastError?.message || 'The Companion connection closed';
    let code = 'disconnected';
    if (/not found|no such native application/i.test(raw)) code = 'companion-not-installed';
    else if (/forbidden|access.*denied/i.test(raw)) code = 'companion-forbidden';
    const error = new CompanionError(code, raw);
    this.closed = true;
    for (const pending of this.pending.values()) {
      clearTimeout(pending.timer);
      pending.reject(error);
    }
    this.pending.clear();
    this.disconnectListeners.forEach((listener) => listener(error));
  };

  private request<T = any>(type: string, payload: Record<string, unknown> = {}): Promise<T> {
    if (this.closed) {
      return Promise.reject(new CompanionError('disconnected', 'The Companion is not connected'));
    }
    const id = String(this.nextId++);
    return new Promise<T>((resolve, reject) => {
      const timer = window.setTimeout(() => {
        this.pending.delete(id);
        reject(new CompanionError('timeout', 'The Companion did not answer in time'));
      }, REQUEST_TIMEOUT_MS);
      this.pending.set(id, { resolve, reject, timer });
      try {
        this.port.postMessage({ id, type, ...payload });
      } catch {
        clearTimeout(timer);
        this.pending.delete(id);
        reject(new CompanionError('disconnected', 'The Companion is not connected'));
      }
    });
  }

  onGatewayExit(listener: (code: number) => void): () => void {
    this.exitListeners.add(listener);
    return () => this.exitListeners.delete(listener);
  }

  onDisconnect(listener: (error: CompanionError) => void): () => void {
    this.disconnectListeners.add(listener);
    return () => this.disconnectListeners.delete(listener);
  }

  async ping(): Promise<{ companionVersion: string; platform: string }> {
    const response = await this.request<{ companionVersion: string; platform: string }>('ping');
    return { companionVersion: String(response.companionVersion || ''), platform: String(response.platform || '') };
  }

  async status(): Promise<CompanionGatewayStatus> {
    const response = await this.request<{ gateway: CompanionGatewayStatus }>('status');
    return response.gateway;
  }

  async start(lan = false): Promise<CompanionGatewayStatus> {
    const response = await this.request<{ gateway: CompanionGatewayStatus }>('start', { lan });
    return response.gateway;
  }

  async stop(): Promise<CompanionGatewayStatus> {
    const response = await this.request<{ gateway: CompanionGatewayStatus }>('stop');
    return response.gateway;
  }

  private async gatewayRequest<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
    const response = await this.request<{ status: number; data: T }>('gateway', {
      request: { method, path, body },
    });
    return response.data;
  }

  getGatewayState(): Promise<any> {
    return this.gatewayRequest('GET', '/api/state');
  }

  startPairing(): Promise<{ ok: boolean; pairing: any }> {
    return this.gatewayRequest('POST', '/api/pairing/start');
  }

  sendSms(recipient: string, body: string): Promise<{ ok: boolean; job: any }> {
    return this.gatewayRequest('POST', '/api/sms/send', { recipient, body });
  }

  ackMessage(id: string): Promise<{ ok: boolean; removed: boolean }> {
    return this.gatewayRequest('POST', `/api/messages/${encodeURIComponent(id)}/ack`);
  }

  unpair(): Promise<{ ok: boolean }> {
    return this.gatewayRequest('POST', '/api/unpair');
  }

  disconnect(): void {
    if (this.closed) return;
    this.closed = true;
    try {
      this.port.disconnect();
    } catch {
      // Already disconnected.
    }
  }
}
