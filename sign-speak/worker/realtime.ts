// Real-time session minting — pure logic, no Workers APIs.
//
// Live recognition runs over WebRTC straight from the prompter (web page or
// iPhone app) to the recognition service. This Worker never sees the video:
// it holds the secret key, checks the daily budget, and mints a short-lived,
// single-use client secret for ONE call. The client then posts its SDP offer
// to `call_url` with that secret.
//
// Budget: the service bills recognized input seconds, which this Worker can't
// see any more. So a mint reserves the whole session allowance up front
// (`max_seconds`), and the client hangs up when that runs out. Fail closed:
// a refused or failed reservation means no secret.
//
// Kept import-free so `node --test` can load it with type stripping.

export const API_BASE = 'https://api.sign-speak.com/v1';
export const MINT_URL = `${API_BASE}/realtime/client_secrets`;
export const CALL_URL = `${API_BASE}/realtime/calls`;
export const API_ORIGIN = 'https://api.sign-speak.com';

/** The path of one call on the service, as its Location header gives it: nothing else is ever fetched. */
export function isCallPath(path: unknown): path is string {
  return typeof path === 'string' && /^\/v1\/realtime\/calls\/[A-Za-z0-9_-]{4,120}$/.test(path);
}

/** The call's path out of a Location header (absolute or relative), or null. */
export function callPathOf(location: string | null): string | null {
  if (!location) return null;
  try {
    const u = new URL(location, API_ORIGIN);
    return u.origin === API_ORIGIN && isCallPath(u.pathname) ? u.pathname : null;
  } catch {
    return null;
  }
}

/** An SDP offer worth passing on: text of a sane size that looks like one. */
export const MAX_SDP_BYTES = 24 * 1024;
export function isOffer(sdp: string): boolean {
  return sdp.length > 40 && sdp.length <= MAX_SDP_BYTES && sdp.startsWith('v=0') && /\nm=(video|application) /.test(sdp);
}

export interface RealtimeVars {
  SLR_MODEL?: string;          // final model, default iris.5.glance
  SLR_INTERIM_MODEL?: string;  // optional lighter Iris model for interim words
  SLR_CONTINUOUS?: string;     // "1" = lock phrases while signing (preview)
  SLR_EAGERNESS?: string;      // eager | balanced | patient
  SLR_FPS?: string;            // 15 | 30
  SECRET_TTL_SECONDS?: string; // 10..600, default 60
}

export interface MintRequest {
  body: Record<string, unknown>;
  beta: string | null; // Sign-Speak-Beta header value, or null
}

function str(v: unknown): string {
  return typeof v === 'string' ? v.trim() : '';
}

/**
 * Named session settings for callers that are not the Teleprompter. The
 * Teleprompter's own settings are the SLR_* vars in wrangler.toml and are
 * what a request without `preset` gets; nothing here reads them, so the two
 * can be tuned apart.
 *
 * Space Is Silent (the game) reads in TURNS: the page itself sees the hands
 * come up and the thumbs-up that ends a message, so it sends slr.start and
 * slr.stop and takes one final text per message. That needs no continuous
 * mode (median 3.3 s to lock a word) and may use the fastest model.
 */
export interface Preset {
  model: string;
  fps: 15 | 30;
  interim?: { model: string; rate_hz: number };
  continuous?: 'eager' | 'balanced' | 'patient';
}
export const PRESETS: Record<string, Preset> = {
  'game': { model: 'iris.5.glimpse', fps: 15, interim: { model: 'iris.5.glimpse', rate_hz: 10 } },
  'game-30': { model: 'iris.5.glimpse', fps: 30, interim: { model: 'iris.5.glimpse', rate_hz: 10 } },
  'game-glance': { model: 'iris.5.glance', fps: 15, interim: { model: 'iris.5.glimpse', rate_hz: 10 } },
  'game-flow': { model: 'iris.5.glance', fps: 15, interim: { model: 'iris.5.glimpse', rate_hz: 10 }, continuous: 'eager' },
};

/** The avatar stream for a preset session: Sign-Speak's avatar signs text sent on the call, live. */
export const SLG_QUALITIES = ['standard', 'fast', 'veryfast', 'superfast', 'ultrafast'] as const;
export interface LiveAvatar { quality: string; avatar?: string }

export function buildMintRequest(vars: RealtimeVars, kind: string, preset?: string | null, live?: LiveAvatar | null): MintRequest {
  const p = preset && Object.prototype.hasOwnProperty.call(PRESETS, preset) ? PRESETS[preset]! : null;
  const model = p ? p.model : str(vars.SLR_MODEL) || 'iris.5.glance';
  const interim = p ? '' : str(vars.SLR_INTERIM_MODEL);
  const continuous = p
    ? !!p.continuous
    : str(vars.SLR_CONTINUOUS) === '1' && model.startsWith('iris.') && model !== 'iris.5.glimpse';
  const eagerness = p?.continuous
    ? p.continuous
    : ['eager', 'balanced', 'patient'].includes(str(vars.SLR_EAGERNESS))
      ? str(vars.SLR_EAGERNESS)
      : 'eager';
  const fps = p ? p.fps : str(vars.SLR_FPS) === '30' ? 30 : 15;
  const ttlRaw = Number(str(vars.SECRET_TTL_SECONDS) || '60');
  const ttl = Number.isFinite(ttlRaw) ? Math.min(600, Math.max(10, Math.round(ttlRaw))) : 60;

  const slr: Record<string, unknown> = { model, fps };
  if (p?.interim) slr.interim = { ...p.interim };
  else if (interim && (!continuous || interim.startsWith('iris.'))) slr.interim = { model: interim, rate_hz: 2 };
  if (continuous) {
    slr.continuous = true;
    slr.eagerness = eagerness;
  }
  const session: Record<string, unknown> = { modalities: ['slr'], slr, metadata: p ? { kind, preset } : { kind } };
  if (p && live && (SLG_QUALITIES as readonly string[]).includes(live.quality)) {
    session.modalities = ['slr', 'slg'];
    session.slg = {
      avatar: live.avatar && /^[a-z0-9-]{1,40}$/.test(live.avatar) ? live.avatar : 'v2-subject-1',
      quality: live.quality,
      // plain backdrop, the avatar's own 512-pixel height: easy to track, nothing upscaled
      background: 'solid',
      background_color: '#2A2A30',
      fps: 29,
      discourse_management: false,
    };
  }
  return {
    body: { expires_after_seconds: ttl, session },
    beta: continuous ? 'slr-continuous' : null,
  };
}

export interface MintAnswer {
  secret: string;
  expires_at: number | null;
  ice_servers: unknown[];
}

// Pull only what the client needs out of the service's answer. Anything
// unexpected → null (the caller answers 502; raw upstream text is never
// forwarded).
export function readMintAnswer(json: unknown): MintAnswer | null {
  if (!json || typeof json !== 'object') return null;
  const o = json as Record<string, unknown>;
  const cs = o.client_secret as Record<string, unknown> | undefined;
  const value = cs && typeof cs.value === 'string' ? cs.value : '';
  if (!value.startsWith('s8k_cs_')) return null;
  const exp = cs && typeof cs.expires_at === 'number' ? cs.expires_at : null;
  const ice = Array.isArray(o.ice_servers) ? o.ice_servers : [];
  return { secret: value, expires_at: exp, ice_servers: ice };
}

// Map the service's HTTP error on mint to a client-visible code. The body is
// never forwarded.
export function mintErrorCode(status: number): { status: number; code: string } {
  if (status === 401 || status === 403) return { status: 503, code: 'not_provisioned' };
  if (status === 402) return { status: 429, code: 'out_of_quota' };
  if (status === 429) return { status: 429, code: 'busy' };
  return { status: 502, code: 'unavailable' };
}

// ---- Text → signing avatar video (sign generation) -----------------------

export const GENERATE_URL = `${API_BASE}/sign/generations`;
export const MAX_GENERATE_CHARS = 500;

export interface GenerateVars {
  SLG_MODEL?: string;   // default slg.3.md
  SLG_AVATAR?: string;  // default v2-subject-1
}

// The body for POST /sign/generations, or null when the text is unusable.
// A plain solid backdrop keeps the signer easy to track.
export function buildGenerateRequest(vars: GenerateVars, text: unknown, avatar: unknown, model?: unknown): Record<string, unknown> | null {
  const t = typeof text === 'string' ? text.trim().replace(/\s+/g, ' ') : '';
  if (!t || t.length > MAX_GENERATE_CHARS) return null;
  const a = typeof avatar === 'string' && /^[a-z0-9-]{1,40}$/.test(avatar) ? avatar : (str(vars.SLG_AVATAR) || 'v2-subject-1');
  const m = typeof model === 'string' && /^slg\.[0-9]\.(xs|sm|md|lg)$/.test(model) ? model : (str(vars.SLG_MODEL) || 'slg.3.md');
  return {
    model: m,
    input: { text: t },
    avatar: a,
    size: '720p',
    background: 'solid',
    background_color: '#2A2A30',
  };
}

export interface GenerationView {
  id: string;
  status: string;
  video_url: string | null;
  video_expires_at: number | null;
  duration_sec: number | null;
  segments: { start: number; end: number; text: string }[];
}

// Only what a client needs from a generation resource.
export function readGeneration(json: unknown): GenerationView | null {
  if (!json || typeof json !== 'object') return null;
  const o = json as Record<string, unknown>;
  if (typeof o.id !== 'string' || typeof o.status !== 'string') return null;
  const out = (o.output ?? null) as Record<string, unknown> | null;
  const url = out && typeof out.url === 'string' && out.url.startsWith('https://') ? out.url : null;
  const segs = Array.isArray(o.segments) ? o.segments : [];
  return {
    id: o.id,
    status: o.status,
    video_url: url,
    video_expires_at: out && typeof out.expires_at === 'number' ? out.expires_at : null,
    duration_sec: out && typeof out.duration_sec === 'number' ? out.duration_sec : null,
    segments: segs
      .filter((g): g is Record<string, unknown> => !!g && typeof g === 'object')
      .map((g) => ({ start: Number(g.start) || 0, end: Number(g.end) || 0, text: String(g.text ?? '') })),
  };
}
