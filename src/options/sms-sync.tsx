/**
 * Options → SMS Sync.
 *
 * Connects to the local SMS gateway (companion/sms-gateway), shows the
 * pairing QR code for the Android companion, queues application SMS for the
 * phone's SIM, and lets the user review the parsed replies before deciding
 * what to keep.
 *
 * Nothing here talks to a cloud service. The control token lives only in
 * chrome.storage.session (cleared when the browser closes), and SMS replies
 * are deleted from the gateway as soon as the user discards or saves them.
 */

import React from 'react';
import { translate, translatef } from '@/localization/i18n';
import type { ProfileSummary } from '@/shared/autofill-client';
import {
  DEFAULT_GATEWAY_URL,
  GATEWAY_TOKEN_SESSION_KEY,
  GATEWAY_URL_STORAGE_KEY,
  SmsGatewayClient,
  SmsGatewayError,
  ensureGatewayPermission,
  normalizeGatewayUrl,
  type GatewayMessage,
  type GatewayState,
} from '@/shared/sms-gateway-client';

declare global {
  interface Window {
    QRCodeLib?: {
      toCanvas(
        canvas: HTMLCanvasElement,
        text: string,
        options?: Record<string, unknown>,
        callback?: (error: Error | null) => void,
      ): void;
    };
  }
}

/* ---------- local icon set (same visual language as the Options page) ---------- */
const Icon = ({ path, className = 'icon' }: { path: React.ReactNode; className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{path}</svg>
);
const I = {
  phone: (<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.12.9.33 1.78.62 2.63a2 2 0 0 1-.45 2.11L8 9.73a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.85.29 1.73.5 2.63.62A2 2 0 0 1 22 16.92z" />),
  shield: (<><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1 1 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" /><path d="m9 12 2 2 4-4" /></>),
  link: (<><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" /><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" /></>),
  check: (<><circle cx="12" cy="12" r="10" /><path d="m8.5 12.5 2.5 2.5 4.5-5" /></>),
  alert: (<><circle cx="12" cy="12" r="10" /><path d="M12 8v4" /><path d="M12 16h.01" /></>),
  x: (<><path d="M18 6 6 18" /><path d="m6 6 12 12" /></>),
  copy: (<><rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></>),
  send: (<><path d="M14.5 9.5 21 3" /><path d="M21 3 14 21l-3.5-7.5L3 10z" /></>),
  refresh: (<><path d="M21 12a9 9 0 1 1-2.64-6.36" /><path d="M21 3v6h-6" /></>),
  trash: (<><path d="M3 6h18" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" /><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /></>),
  qr: (<><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><path d="M14 14h3v3h-3z" /><path d="M21 14v3" /><path d="M14 21h3" /><path d="M21 21h.01" /></>),
  plug: (<><path d="M12 22v-5" /><path d="M9 8V2" /><path d="M15 8V2" /><path d="M18 8v5a6 6 0 0 1-12 0V8z" /></>),
  flask: (<><path d="M9 3h6" /><path d="M10 3v6L4.5 18.5A2.5 2.5 0 0 0 6.8 22h10.4a2.5 2.5 0 0 0 2.3-3.5L14 9V3" /><path d="M7 15h10" /></>),
  chevron: (<path d="m6 9 6 6 6-6" />),
};

interface SmsSyncPageProps {
  profiles: ProfileSummary[];
  /** Merges the given fields into the profile's encrypted customFields. */
  onSaveToProfile: (profileId: string, fields: Record<string, string>) => Promise<void>;
}

const errorText = (e: unknown): string => {
  if (e instanceof SmsGatewayError) {
    if (e.kind === 'network') return translate('sms.errNetwork');
    if (e.kind === 'auth') return translate('sms.errAuth');
  }
  return e instanceof Error ? e.message : String(e);
};

export const SmsSyncPage: React.FC<SmsSyncPageProps> = ({ profiles, onSaveToProfile }) => {
  const [baseUrl, setBaseUrl] = React.useState(DEFAULT_GATEWAY_URL);
  const [token, setToken] = React.useState('');
  const [showToken, setShowToken] = React.useState(false);
  const [client, setClient] = React.useState<SmsGatewayClient | null>(null);
  const [state, setState] = React.useState<GatewayState | null>(null);
  const [connectionLost, setConnectionLost] = React.useState(false);
  const [busy, setBusy] = React.useState('');
  const [error, setError] = React.useState('');
  const [status, setStatus] = React.useState('');
  const [clock, setClock] = React.useState(() => Date.now());

  const [recipient, setRecipient] = React.useState('16222');
  const [smsBody, setSmsBody] = React.useState('');
  const [sendConfirm, setSendConfirm] = React.useState(false);
  const [confirmUnpair, setConfirmUnpair] = React.useState(false);
  const [saveTarget, setSaveTarget] = React.useState('');

  const [devType, setDevType] = React.useState<'pin' | 'confirmation'>('pin');
  const [devPin, setDevPin] = React.useState('12345678');
  const [devUserId, setDevUserId] = React.useState('SAMPLE01');
  const [devPassword, setDevPassword] = React.useState('Sample#123');

  const qrRef = React.useRef<HTMLCanvasElement>(null);

  // Restore the gateway URL (non-secret) and, if this browser session still
  // has it, the control token (session storage only).
  React.useEffect(() => {
    Promise.all([
      chrome.storage.local.get([GATEWAY_URL_STORAGE_KEY]),
      chrome.storage.session.get([GATEWAY_TOKEN_SESSION_KEY]),
    ])
      .then(([local, session]) => {
        if (typeof local[GATEWAY_URL_STORAGE_KEY] === 'string') setBaseUrl(local[GATEWAY_URL_STORAGE_KEY]);
        if (typeof session[GATEWAY_TOKEN_SESSION_KEY] === 'string') setToken(session[GATEWAY_TOKEN_SESSION_KEY]);
      })
      .catch(() => undefined);
  }, []);

  const refresh = React.useCallback(async (target = client) => {
    if (!target) return;
    try {
      const next = await target.getState();
      setState(next);
      setConnectionLost(false);
    } catch {
      setConnectionLost(true);
    }
  }, [client]);

  // Poll while connected so phone-side activity appears promptly.
  React.useEffect(() => {
    if (!client) return;
    let alive = true;
    const tick = async () => {
      if (!alive) return;
      await refresh(client);
    };
    void tick();
    const interval = window.setInterval(() => { void tick(); }, 5000);
    return () => {
      alive = false;
      window.clearInterval(interval);
    };
  }, [client, refresh]);

  // One-second clock for the pairing-code countdown.
  React.useEffect(() => {
    if (!state?.pairing) return;
    setClock(Date.now());
    const interval = window.setInterval(() => setClock(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [state?.pairing]);

  // Render the pairing payload as a QR code with the vendored local library.
  React.useEffect(() => {
    const canvas = qrRef.current;
    const pairing = state?.pairing;
    const qr = window.QRCodeLib;
    if (!canvas || !pairing || !qr) return;
    qr.toCanvas(canvas, pairing.pairPayload, {
      width: 224,
      margin: 1,
      color: { dark: '#166534', light: '#ffffff' },
    }, () => undefined);
  }, [state?.pairing]);

  const clearFeedback = () => {
    setError('');
    setStatus('');
  };

  const connect = async () => {
    clearFeedback();
    setBusy('connect');
    try {
      const url = normalizeGatewayUrl(baseUrl);
      if (!token.trim()) throw new Error(translate('sms.errTokenRequired'));
      await ensureGatewayPermission(url);
      const next = new SmsGatewayClient(url, token.trim());
      await next.health();
      const snapshot = await next.getState();
      setClient(next);
      setState(snapshot);
      setConnectionLost(false);
      setBaseUrl(url);
      await chrome.storage.local.set({ [GATEWAY_URL_STORAGE_KEY]: url });
      await chrome.storage.session.set({ [GATEWAY_TOKEN_SESSION_KEY]: token.trim() });
      setStatus(translate('sms.connectedStatus'));
    } catch (e) {
      setClient(null);
      setState(null);
      setError(errorText(e));
    } finally {
      setBusy('');
    }
  };

  const disconnect = async () => {
    setClient(null);
    setState(null);
    setConnectionLost(false);
    setToken('');
    clearFeedback();
    await chrome.storage.session.remove(GATEWAY_TOKEN_SESSION_KEY).catch(() => undefined);
  };

  const startPairing = async () => {
    if (!client) return;
    clearFeedback();
    setBusy('pairing');
    try {
      await client.startPairing();
      await refresh();
      setStatus(translate('sms.pairingReady'));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy('');
    }
  };

  const unpair = async () => {
    if (!client) return;
    setBusy('unpair');
    clearFeedback();
    try {
      await client.unpair();
      setConfirmUnpair(false);
      await refresh();
      setStatus(translate('sms.unpaired'));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy('');
    }
  };

  const sendSms = async () => {
    if (!client) return;
    clearFeedback();
    if (!/^\+?[0-9]{3,15}$/.test(recipient.trim())) {
      setError(translate('sms.errRecipient'));
      return;
    }
    if (!smsBody.trim()) {
      setError(translate('sms.errBody'));
      return;
    }
    setBusy('send');
    try {
      await client.sendSms(recipient.trim(), smsBody.trim());
      setSmsBody('');
      setSendConfirm(false);
      setStatus(translate('sms.queued'));
      await refresh();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy('');
    }
  };

  const discardMessage = async (message: GatewayMessage) => {
    if (!client) return;
    setBusy(`discard:${message.id}`);
    clearFeedback();
    try {
      await client.ackMessage(message.id);
      await refresh();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy('');
    }
  };

  const saveMessageToProfile = async (message: GatewayMessage) => {
    if (!client) return;
    if (!saveTarget) {
      setError(translate('sms.errChooseProfile'));
      return;
    }
    const fields: Record<string, string> = {};
    if (message.parsed.userId) fields.teletalkUserId = message.parsed.userId;
    if (message.parsed.password) fields.teletalkPassword = message.parsed.password;
    if (!Object.keys(fields).length) return;
    setBusy(`save:${message.id}`);
    clearFeedback();
    try {
      await onSaveToProfile(saveTarget, fields);
      await client.ackMessage(message.id);
      await refresh();
      setStatus(translate('sms.savedToProfile'));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy('');
    }
  };

  const simulate = async () => {
    if (!client) return;
    setBusy('simulate');
    clearFeedback();
    try {
      await client.simulateReply({
        type: devType,
        pin: devPin,
        userId: devUserId,
        password: devPassword,
      });
      await refresh();
      setStatus(translate('sms.simulated'));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy('');
    }
  };

  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setStatus(translate('sms.copied'));
    } catch {
      setError(translate('sms.copyFailed'));
    }
  };

  const pairing = state?.pairing ?? null;
  const pairingRemaining = pairing ? Math.max(0, Math.round((Date.parse(pairing.expiresAt) - clock) / 1000)) : 0;
  const pendingJobs = state?.jobs.filter((j) => j.status === 'pending' || j.status === 'claimed').length ?? 0;

  const parsedRows = (message: GatewayMessage): Array<[string, string]> => {
    const rows: Array<[string, string]> = [];
    const p = message.parsed;
    if (p.type && p.type !== 'UNKNOWN') rows.push([translate('sms.parsedType'), p.type]);
    if (p.pin) rows.push([translate('sms.parsedPin'), p.pin]);
    if (p.fee) rows.push([translate('sms.parsedFee'), p.fee]);
    if (p.applicantName) rows.push([translate('sms.parsedApplicant'), p.applicantName]);
    if (p.userId) rows.push([translate('sms.parsedUserId'), p.userId]);
    if (p.password) rows.push([translate('sms.parsedPassword'), p.password]);
    if (p.simBalance) rows.push([translate('sms.parsedBalance'), p.simBalance]);
    if (p.suggestedReply) rows.push([translate('sms.parsedSuggestedReply'), p.suggestedReply]);
    return rows;
  };

  return (
    <div className="main-inner">
      <header className="page-head">
        <h1>{translate('sms.title')}</h1>
        <p>{translate('sms.sub')}</p>
      </header>

      <div className="notice notice--security" role="note">
        <span className="notice__icon" aria-hidden="true"><Icon path={I.shield} /></span>
        <div className="notice__body">
          <p className="notice__title">{translate('sms.privacyTitle')}</p>
          <p className="notice__text">{translate('sms.privacyText')}</p>
        </div>
      </div>

      {error && <p className="banner banner--error" role="alert"><Icon path={I.alert} className="icon--sm" /><span>{error}</span></p>}
      {status && <p className="banner banner--success" role="status" aria-live="polite"><Icon path={I.check} className="icon--sm" /><span>{status}</span></p>}

      {/* ---------- gateway connection ---------- */}
      <div className="card">
        <div className="import-panel__head">
          <div>
            <h2 className="card-title" style={{ margin: 0 }}>{translate('sms.gatewayTitle')}</h2>
            <p className="card-sub" style={{ margin: '3px 0 0' }}>{translate('sms.gatewaySub')}</p>
          </div>
          <span className={`tag ${client && state && !connectionLost ? 'tag--ok' : client ? 'tag--warn' : 'tag--muted'}`}>
            {connectionLost ? translate('sms.statusOffline') : state ? translate('sms.statusConnected') : translate('sms.statusDisconnected')}
          </span>
        </div>

        <div className="form-grid" style={{ marginTop: 12 }}>
          <div className="field field--full">
            <label>
              <span className="field__label-text">{translate('sms.urlLabel')}</span>
              <input className="input" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} placeholder={DEFAULT_GATEWAY_URL} spellCheck={false} />
            </label>
            <span className="field-hint">{translate('sms.urlHint')}</span>
          </div>
          <div className="field field--full">
            <label>
              <span className="field__label-text">{translate('sms.tokenLabel')}</span>
              <div style={{ position: 'relative' }}>
                <input
                  className="input"
                  type={showToken ? 'text' : 'password'}
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  placeholder={translate('sms.tokenPlaceholder')}
                  autoComplete="off"
                  spellCheck={false}
                  style={{ paddingRight: 64 }}
                />
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={() => setShowToken((v) => !v)}
                  style={{ position: 'absolute', right: 5, top: '50%', transform: 'translateY(-50%)' }}
                >
                  {showToken ? translate('sms.hide') : translate('sms.show')}
                </button>
              </div>
            </label>
            <span className="field-hint">{translate('sms.tokenHint')}</span>
          </div>
        </div>

        <div className="btn-row" style={{ marginTop: 12 }}>
          {!client ? (
            <button type="button" className="btn btn--primary" onClick={() => void connect()} disabled={busy === 'connect'}>
              {busy === 'connect' ? <span className="spinner" aria-hidden="true" /> : <Icon path={I.plug} className="icon--sm" />}
              {translate('sms.connectBtn')}
            </button>
          ) : (
            <>
              <button type="button" className="btn btn--secondary" onClick={() => void refresh()} disabled={!!busy}>
                <Icon path={I.refresh} className="icon--sm" />{translate('sms.refreshBtn')}
              </button>
              <button type="button" className="btn btn--danger" onClick={() => void disconnect()}>
                <Icon path={I.x} className="icon--sm" />{translate('sms.disconnectBtn')}
              </button>
            </>
          )}
        </div>

        {!client && <p className="hint" style={{ margin: '8px 0 0' }}>{translate('sms.hostPermissionHint')}</p>}

        <details className="acc" style={{ marginTop: 12 }}>
          <summary>{translate('sms.setupTitle')}<span className="chev"><Icon path={I.chevron} className="icon--sm" /></span></summary>
          <div className="acc-body">
            <p className="hint" style={{ margin: 0, whiteSpace: 'pre-line' }}>{translate('sms.setupText')}</p>
            <div className="doc-row" style={{ marginTop: 8 }}>
              <code>cd companion/sms-gateway && node server.mjs --lan</code>
              <button type="button" className="btn btn--secondary btn--sm" onClick={() => void copyText('cd companion/sms-gateway && node server.mjs --lan')}>
                <Icon path={I.copy} className="icon--sm" />{translate('sms.copy')}
              </button>
            </div>
            <p className="hint" style={{ margin: '8px 0 0' }}>{translate('sms.setupNote')}</p>
          </div>
        </details>
      </div>

      {/* ---------- pairing ---------- */}
      <div className="card">
        <h2 className="card-title">{translate('sms.pairTitle')}</h2>
        <p className="card-sub">{translate('sms.pairSub')}</p>

        {client && state && (
          <>
            {state.devices.length > 0 ? (
              <div className="stack">
                {state.devices.map((device) => (
                  <div className="doc-row" key={device.id}>
                    <span>
                      <strong>{device.name}</strong>
                      <span className="muted"> · {device.platform}</span>
                      {device.online
                        ? <span className="tag tag--ok" style={{ marginLeft: 8 }}>{translate('sms.deviceOnline')}</span>
                        : <span className="tag tag--muted" style={{ marginLeft: 8 }}>{translate('sms.deviceOffline')}</span>}
                      <div className="muted" style={{ fontSize: 12 }}>
                        {translatef('sms.deviceLastSeen', device.lastSeen ? new Date(device.lastSeen).toLocaleString() : translate('sms.deviceNever'))}
                      </div>
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="hint">{translate('sms.noDevice')}</p>
            )}

            <div className="btn-row" style={{ marginTop: 10 }}>
              <button type="button" className="btn btn--primary" onClick={() => void startPairing()} disabled={!!busy}>
                {busy === 'pairing' ? <span className="spinner" aria-hidden="true" /> : <Icon path={I.qr} className="icon--sm" />}
                {translate('sms.generatePairing')}
              </button>
              {state.devices.length > 0 && !confirmUnpair && (
                <button type="button" className="btn btn--danger" onClick={() => setConfirmUnpair(true)} disabled={!!busy}>
                  <Icon path={I.trash} className="icon--sm" />{translate('sms.unpairBtn')}
                </button>
              )}
            </div>

            {confirmUnpair && (
              <div className="notice" role="alert" style={{ marginTop: 10 }}>
                <span className="notice__icon" aria-hidden="true"><Icon path={I.alert} /></span>
                <div className="notice__body">
                  <p className="notice__title">{translate('sms.unpairConfirmTitle')}</p>
                  <p className="notice__text">{translate('sms.unpairConfirmText')}</p>
                  <div className="btn-row" style={{ marginTop: 8 }}>
                    <button type="button" className="btn btn--danger btn--sm" onClick={() => void unpair()} disabled={busy === 'unpair'}>
                      {busy === 'unpair' ? <span className="spinner" aria-hidden="true" /> : <Icon path={I.trash} className="icon--sm" />}
                      {translate('sms.unpairConfirmBtn')}
                    </button>
                    <button type="button" className="btn btn--secondary btn--sm" onClick={() => setConfirmUnpair(false)} disabled={busy === 'unpair'}>
                      {translate('common.cancel')}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {pairing && (
              <div className="pairing-box">
                <div className="pairing-box__qr">
                  <canvas ref={qrRef} width={224} height={224} aria-label={translate('sms.qrAria')} />
                </div>
                <div className="pairing-box__info">
                  <p className="card-sub" style={{ marginTop: 0 }}>{translate('sms.scanHint')}</p>
                  {pairingRemaining > 0 ? (
                    <p className="hint" style={{ margin: 0 }}>
                      <Icon path={I.alert} className="icon--sm" /> {translatef('sms.pairExpires', String(pairingRemaining))}
                    </p>
                  ) : (
                    <p className="banner banner--error" style={{ margin: 0 }} role="status">
                      <Icon path={I.alert} className="icon--sm" /><span>{translate('sms.pairExpired')}</span>
                    </p>
                  )}
                  {!pairing.lanReachable && (
                    <p className="banner banner--error" style={{ margin: 0 }} role="alert">
                      <Icon path={I.alert} className="icon--sm" /><span>{translate('sms.loopbackWarning')}</span>
                    </p>
                  )}
                  <div className="field">
                    <label>
                      <span className="field__label-text">{translate('sms.pairingLinkLabel')}</span>
                      <input className="input" readOnly value={pairing.pairPayload} onFocus={(e) => e.currentTarget.select()} style={{ fontSize: 11.5 }} />
                    </label>
                  </div>
                  <div className="btn-row">
                    <button type="button" className="btn btn--secondary btn--sm" onClick={() => void copyText(pairing.pairPayload)}>
                      <Icon path={I.copy} className="icon--sm" />{translate('sms.copyPairingLink')}
                    </button>
                    <button type="button" className="btn btn--secondary btn--sm" onClick={() => void startPairing()} disabled={!!busy}>
                      <Icon path={I.refresh} className="icon--sm" />{translate('sms.newPairingCode')}
                    </button>
                  </div>
                  <p className="hint" style={{ margin: 0 }}>{translate('sms.pairSecurityHint')}</p>
                </div>
              </div>
            )}
          </>
        )}
        {!client && <p className="hint" style={{ margin: 0 }}>{translate('sms.connectFirst')}</p>}
      </div>

      {/* ---------- send ---------- */}
      <div className="card">
        <h2 className="card-title">{translate('sms.sendTitle')}</h2>
        <p className="card-sub">{translate('sms.sendSub')}</p>
        <div className="form-grid">
          <div className="field">
            <label>
              <span className="field__label-text">{translate('sms.recipientLabel')}</span>
              <input className="input" value={recipient} onChange={(e) => setRecipient(e.target.value)} inputMode="tel" placeholder="16222" />
            </label>
          </div>
          <div className="field field--full">
            <label>
              <span className="field__label-text">{translate('sms.bodyLabel')}</span>
              <textarea className="textarea" rows={3} value={smsBody} onChange={(e) => { setSmsBody(e.target.value); setSendConfirm(false); }} placeholder={translate('sms.bodyPlaceholder')} maxLength={320} />
            </label>
            <span className="field-hint">{translatef('sms.bodyCount', String(smsBody.length))}</span>
          </div>
        </div>
        {sendConfirm ? (
          <div className="notice" role="alert" style={{ marginTop: 10 }}>
            <span className="notice__icon" aria-hidden="true"><Icon path={I.alert} /></span>
            <div className="notice__body">
              <p className="notice__title">{translate('sms.sendConfirmTitle')}</p>
              <p className="notice__text">{translatef('sms.sendConfirmText', recipient, smsBody.slice(0, 60) + (smsBody.length > 60 ? '…' : ''))}</p>
              <div className="btn-row" style={{ marginTop: 8 }}>
                <button type="button" className="btn btn--primary btn--sm" onClick={() => void sendSms()} disabled={busy === 'send'}>
                  {busy === 'send' ? <span className="spinner" aria-hidden="true" /> : <Icon path={I.send} className="icon--sm" />}
                  {translate('sms.sendConfirmBtn')}
                </button>
                <button type="button" className="btn btn--secondary btn--sm" onClick={() => setSendConfirm(false)} disabled={busy === 'send'}>
                  {translate('common.cancel')}
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="btn-row" style={{ marginTop: 12 }}>
            <button type="button" className="btn btn--primary" onClick={() => setSendConfirm(true)} disabled={!client || !smsBody.trim()}>
              <Icon path={I.send} className="icon--sm" />{translate('sms.sendBtn')}
            </button>
            <span className="tag tag--muted">{translatef('sms.pendingJobs', String(pendingJobs))}</span>
          </div>
        )}
        <p className="hint" style={{ margin: '10px 0 0' }}>{translate('sms.costHint')}</p>
      </div>

      {/* ---------- replies ---------- */}
      <div className="card">
        <div className="import-panel__head">
          <div>
            <h2 className="card-title" style={{ margin: 0 }}>{translate('sms.repliesTitle')}</h2>
            <p className="card-sub" style={{ margin: '3px 0 0' }}>{translate('sms.repliesSub')}</p>
          </div>
          <span className="tag tag--muted">{translatef('sms.messageCount', String(state?.messages.length ?? 0))}</span>
        </div>

        {(!state || state.messages.length === 0) && <p className="hint">{translate('sms.noReplies')}</p>}

        <div className="stack" style={{ marginTop: 10 }}>
          {(state?.messages ?? []).map((message) => {
            const rows = parsedRows(message);
            const canSave = !!(message.parsed.userId || message.parsed.password);
            return (
              <div className="sms-message" key={message.id}>
                <div className="sms-message__head">
                  <span>
                    <strong>{message.sender}</strong>
                    <span className="muted"> · {new Date(message.receivedAt).toLocaleString()}</span>
                  </span>
                  <span style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap' }}>
                    {message.simulated && <span className="tag tag--warn">{translate('sms.simulatedTag')}</span>}
                    <span className={`tag ${message.parsed.recognized ? 'tag--ok' : 'tag--muted'}`}>
                      {message.parsed.recognized ? message.parsed.type : translate('sms.unrecognized')}
                    </span>
                  </span>
                </div>

                {rows.length > 0 ? (
                  <dl className="detail-grid" style={{ marginTop: 8 }}>
                    {rows.map(([label, value]) => (
                      <div key={label}>
                        <dt>{label}</dt>
                        <dd><code>{value}</code></dd>
                      </div>
                    ))}
                  </dl>
                ) : (
                  <p className="hint" style={{ marginTop: 8 }}>{translate('sms.noParsedFields')}</p>
                )}

                <details className="sms-message__raw">
                  <summary>{translate('sms.showRaw')}</summary>
                  <p className="sms-message__body">{message.body}</p>
                </details>

                <div className="btn-row" style={{ marginTop: 8 }}>
                  <button type="button" className="btn btn--secondary btn--sm" onClick={() => void copyText(message.body)}>
                    <Icon path={I.copy} className="icon--sm" />{translate('sms.copyMessage')}
                  </button>
                  <button type="button" className="btn btn--secondary btn--sm" onClick={() => void discardMessage(message)} disabled={busy === `discard:${message.id}`}>
                    <Icon path={I.trash} className="icon--sm" />{translate('sms.discardMessage')}
                  </button>
                </div>

                {canSave && (
                  <div className="sms-message__save">
                    <div className="field" style={{ flex: '1 1 220px' }}>
                      <label>
                        <span className="field__label-text">{translate('sms.saveToProfileLabel')}</span>
                        <select className="select" value={saveTarget} onChange={(e) => setSaveTarget(e.target.value)}>
                          <option value="">{translate('sms.chooseProfile')}</option>
                          {profiles.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
                        </select>
                      </label>
                    </div>
                    <button type="button" className="btn btn--primary btn--sm" onClick={() => void saveMessageToProfile(message)} disabled={busy === `save:${message.id}`}>
                      {busy === `save:${message.id}` ? <span className="spinner" aria-hidden="true" /> : <Icon path={I.check} className="icon--sm" />}
                      {translate('sms.saveToProfileBtn')}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <p className="hint" style={{ margin: '10px 0 0' }}>{translate('sms.retentionHint')}</p>
      </div>

      {/* ---------- developer simulator ---------- */}
      {client && state?.devMode && (
        <details className="acc">
          <summary>
            <Icon path={I.flask} className="icon" /> {translate('sms.devTitle')}
            <span className="chev"><Icon path={I.chevron} className="icon--sm" /></span>
          </summary>
          <div className="acc-body">
            <p className="hint">{translate('sms.devText')}</p>
            <div className="form-grid">
              <div className="field">
                <label>
                  <span className="field__label-text">{translate('sms.devType')}</span>
                  <select className="select" value={devType} onChange={(e) => setDevType(e.target.value as 'pin' | 'confirmation')}>
                    <option value="pin">{translate('sms.devTypePin')}</option>
                    <option value="confirmation">{translate('sms.devTypeConfirmation')}</option>
                  </select>
                </label>
              </div>
              {devType === 'pin' ? (
                <div className="field">
                  <label>
                    <span className="field__label-text">{translate('sms.parsedPin')}</span>
                    <input className="input" value={devPin} onChange={(e) => setDevPin(e.target.value)} inputMode="numeric" />
                  </label>
                </div>
              ) : (
                <>
                  <div className="field">
                    <label>
                      <span className="field__label-text">{translate('sms.parsedUserId')}</span>
                      <input className="input" value={devUserId} onChange={(e) => setDevUserId(e.target.value)} />
                    </label>
                  </div>
                  <div className="field">
                    <label>
                      <span className="field__label-text">{translate('sms.parsedPassword')}</span>
                      <input className="input" value={devPassword} onChange={(e) => setDevPassword(e.target.value)} />
                    </label>
                  </div>
                </>
              )}
            </div>
            <div className="btn-row" style={{ marginTop: 10 }}>
              <button type="button" className="btn btn--secondary" onClick={() => void simulate()} disabled={busy === 'simulate'}>
                {busy === 'simulate' ? <span className="spinner" aria-hidden="true" /> : <Icon path={I.flask} className="icon--sm" />}
                {translate('sms.devInject')}
              </button>
            </div>
          </div>
        </details>
      )}
    </div>
  );
};
