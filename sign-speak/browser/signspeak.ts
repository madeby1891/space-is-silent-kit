/**
 * Sign-Speak, both ways, through the teleprompter-iris worker (which holds
 * the key and caps the day's use; this page never sees it).
 *
 * - `signText`: English text → a video of Sign-Speak's avatar signing it.
 *   The worker starts a generation, we wait for it, and fetch the finished
 *   video through the worker (Sign-Speak's own link has no CORS headers, and
 *   the tracker has to read the pixels).
 * - `readSigning`: a camera stream → English, live. The worker mints a
 *   single-use secret; the video then goes from this page straight to
 *   Sign-Speak over WebRTC, and the words come back on a data channel.
 *
 * Browser only.
 */

import { logReading } from "./readingLog";

/** the height of the picture Sign-Speak is sent, in pixels */
const SEND_HEIGHT = 480;
// (a 16:9 camera is sent 640 × 360: a width that is not even, such as 853, was read as nothing in tests)
export const SIGN_SPEAK_WORKER = "https://your-worker.example";
/** how long `signText` waits for a video to be made, and how often it asks */
const GENERATE_MAX_MS = 90_000;
const GENERATE_POLL_MS = 1000;
/** how many of the conversation's latest turns the AI partner is given */
const REPLY_TURNS = 16;
/** the wait before asking once more for a session whose slot was still taken */
const SLOT_RETRY_MS = 1500;
/** the longest the call's offer waits for its network candidates */
const ICE_GATHER_MS = 3000;
/** a session's length when the worker does not say, in seconds */
const SESSION_DEFAULT_S = 120;
/** how long before a session runs out a new one is opened, in seconds: in turns, and reading continuously */
const RENEW_LEAD_TURNS_S = 16;
const RENEW_LEAD_S = 3;
/** in turns, how many seconds more a renewal waits for a message or the avatar to finish */
const RENEW_SLACK_S = 12;
/** how many frames from before a message's start Sign-Speak is asked to read */
const PREROLL_FRAMES = 8;
/** the longest text the avatar is asked to sign live, in characters */
const LIVE_TEXT_MAX = 2000;

export type Signed = { blob: Blob };

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** one event to Sign-Speak on a call's data channel, if the channel is open */
function sendEvent(dc: RTCDataChannel, ev: Record<string, unknown>): void {
  if (dc.readyState === "open") dc.send(JSON.stringify({ ...ev, event_id: crypto.randomUUID() }));
}

/** tell the worker a session is over, so its unused seconds and its slot are given back */
const freeSession = (sessionId: string): Promise<void> =>
  fetch(`${SIGN_SPEAK_WORKER}/realtime/end?session=${encodeURIComponent(sessionId)}`, { method: "POST", keepalive: true })
    .then(() => undefined)
    .catch(() => undefined);

/** Why a request to the worker was refused, in words for the page. */
function refusal(code: unknown): string {
  switch (code) {
    case "daily_limit":
    case "service_limit":
      return "Today's allowance for Sign-Speak is used up. Try again tomorrow.";
    case "out_of_quota":
      return "Sign-Speak's minutes for this game are used up, so it cannot read your signing. Type to the crew instead.";
    case "busy":
    case "already_live":
      return "Sign-Speak is busy. Try again in a moment.";
    case "bad_text":
      return "Type between 1 and 500 characters.";
    case "not_provisioned":
      return "Sign-Speak is not set up for this page.";
    case "origin_not_allowed":
      return "This page is not allowed to use Sign-Speak.";
    default:
      return "Sign-Speak could not be reached.";
  }
}

export async function signText(text: string, opts: { signal?: AbortSignal } = {}): Promise<Signed> {
  const base = SIGN_SPEAK_WORKER;
  const r = await fetch(`${base}/sign/generate?demo=1`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ text }),
    signal: opts.signal,
  });
  const started = (await r.json().catch(() => ({}))) as { id?: string; code?: string };
  if (!r.ok || !started.id) throw new Error(refusal(started.code));
  const until = Date.now() + GENERATE_MAX_MS;
  let done: { status?: string } = {};
  while (Date.now() < until) {
    await wait(GENERATE_POLL_MS);
    if (opts.signal?.aborted) throw new DOMException("aborted", "AbortError");
    const g = await fetch(`${base}/sign/generate/${encodeURIComponent(started.id)}`, { signal: opts.signal });
    done = (await g.json().catch(() => ({}))) as typeof done;
    if (done.status === "completed") break;
    if (done.status === "failed" || done.status === "canceled") throw new Error("Sign-Speak could not sign that.");
  }
  if (done.status !== "completed") throw new Error("Sign-Speak took too long.");
  const v = await fetch(`${base}/sign/generate/${encodeURIComponent(started.id)}/video`, { signal: opts.signal });
  if (!v.ok) throw new Error("The signing could not be fetched.");
  return { blob: await v.blob() };
}

/**
 * What the mission game read in the pilot's words, from the worker; see mission.ts.
 * `line`: the id of a line signed ahead of time that says what the answer says (missionLines BANK), or ""
 */
export type GameEvent = { steer: "none" | "problem"; answer: number; crew: string; line?: string };

/** The AI partner's next line, given the conversation so far (oldest first). */
export async function replyTo(
  turns: readonly { who: "you" | "them"; text: string }[],
  opts: { signal?: AbortSignal; note?: string } = {},
): Promise<{ text: string; event: GameEvent | null }> {
  let r: Response;
  try {
    r = await fetch(`${SIGN_SPEAK_WORKER}/talk/reply?demo=1`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ turns: turns.slice(-REPLY_TURNS), ...(opts.note ? { game: { note: opts.note } } : {}) }),
      signal: opts.signal,
    });
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") throw e;
    throw new Error("Mission Control could not be reached.");
  }
  const body = (await r.json().catch(() => ({}))) as { text?: string; code?: string; event?: GameEvent };
  if (r.ok && body.text) return { text: body.text, event: body.event ?? null };
  if (body.code === "daily_limit" || body.code === "service_limit" || body.code === "out_of_quota") throw new Error("Today's allowance for this demo is used up. Try again tomorrow.");
  throw new Error("Mission Control could not answer. Try again.");
}

// ---------------------------------------------------------------- live

export type Reading = {
  /** words still changing, shown pale */
  preview(text: string): void;
  /** a phrase Sign-Speak has settled on */
  final(text: string): void;
  state(s: "connecting" | "reading" | "stopped" | "error", detail?: string): void;
  /** in turns: the message that was ended has its final words (or had none) */
  settled?(): void;
  /** Sign-Speak's avatar, live: the picture to read the crew's signing from (null when the call ends) */
  avatar?(stream: MediaStream | null): void;
};

/** Sign-Speak's avatar signing a text live on the call: `done` resolves when its hands come down. */
export type LiveSigning = { done: Promise<void> };

export type ReadOptions = {
  /**
   * The page says where a message starts and ends (`begin`, `end`): it sees the
   * hands come up and the thumbs-up on this device. Sign-Speak then gives one
   * final text per message, from its fastest model, under a second after `end`.
   * Without it Sign-Speak reads continuously and locks phrases as it goes
   * (about 3 s a phrase).
   */
  turns?: boolean;
  /** also ask for Sign-Speak's avatar on the call, to sign the crew's unscripted lines live */
  avatar?: boolean;
};

export type Reader = {
  stop(): void;
  /** turns: the pilot's hands are up */
  begin(): void;
  /** turns: the message is over; its words arrive as `final`, then `settled` */
  end(): void;
  /** turns: a message was ended and its words have not arrived yet */
  awaiting(): boolean;
  /** Sign-Speak's avatar is on the call and free to sign now */
  canSign(): boolean;
  /**
   * Have Sign-Speak's avatar sign `text` now. Resolves when it starts (about
   * 1.5 s), or with null when the call cannot do it: then use `signText`.
   */
  sign(text: string): Promise<LiveSigning | null>;
};

/** how long `sign` waits for a call that is still being let in, and for the avatar to start */
const SIGN_ADMIT_MS = 7000;
const SIGN_START_MS = 6000;
/** after a sentence ends, how long until the next one must have started */
const SIGN_GAP_MS = 700;

/**
 * `proxied`: the worker opens the call itself and this page never holds a Sign-Speak
 * secret (it posts its offer to the worker). An older worker answers with `secret`.
 */
type Mint = { secret?: string; proxied?: boolean; call_url: string; ice_servers?: RTCIceServer[]; max_seconds?: number; session_id?: string };

/** Sign-Speak's call id: the last part of the call's Location URL */
function callId(url: string | null): string | undefined {
  if (!url) return undefined;
  try {
    return new URL(url).pathname.split("/").filter(Boolean).pop() || undefined;
  } catch {
    return undefined;
  }
}

/** the worker's settings for this game; `?preset=game-…` picks another of its named ones, for comparing them */
function presetName(): string {
  try {
    const p = new URLSearchParams(window.location.search).get("preset") ?? "";
    return /^game(-[a-z0-9]{1,12})?$/.test(p) ? p : "game";
  } catch {
    return "game";
  }
}

type Render = { start: (l: LiveSigning | null) => void; finish: () => void; started: boolean; gap: number; giveUp: number };
type Call = {
  pc: RTCPeerConnection;
  dc: RTCDataChannel;
  callUrl: string | null;
  requestId?: string;
  sessionId?: string;
  timer: number;
  admitted: boolean;
  hasAvatar: boolean;
  render: Render | null;
};

/**
 * Read signing from a camera until stopped. A session lasts up to the
 * worker's `max_seconds` (2 minutes on the demo allowance); a new one is
 * opened when it runs out, for as long as this is running.
 */
export function readSigning(stream: MediaStream, on: Reading, opts: ReadOptions = {}): Reader {
  let alive = true;
  let current: Call | null = null;
  /** turns: the pilot is signing a message; one was ended and its words are due */
  let signing = false;
  let awaiting = false;
  const admitWaiters = new Set<() => void>();

  function endRender(c: Call) {
    const r = c.render;
    if (!r) return;
    c.render = null;
    clearTimeout(r.gap);
    clearTimeout(r.giveUp);
    if (!r.started) r.start(null);
    r.finish();
  }

  /** Ends the current call; resolves once the worker has freed the slot. */
  function hangUp(): Promise<void> {
    const c = current;
    current = null;
    if (!c) return Promise.resolve();
    clearTimeout(c.timer);
    endRender(c);
    if (c.hasAvatar) on.avatar?.(null);
    if (awaiting) {
      // the words of a message that was ended will not come from this call
      awaiting = false;
      on.settled?.();
    }
    // (closing the connection ends the call; Sign-Speak refuses a DELETE with the spent secret)
    try {
      c.pc.close();
    } catch {
      /* closed */
    }
    // give back the unused seconds and the slot
    return c.sessionId ? freeSession(c.sessionId) : Promise.resolve();
  }

  async function open() {
    if (!alive) return;
    on.state("connecting");
    try {
      const mint = async () => {
        // (`preset=game`: this game's own settings on the worker, apart from the Teleprompter's)
        const q = `demo=1&proxy=1${opts.turns ? `&preset=${presetName()}` : ""}${opts.turns && opts.avatar ? "&avatar=ultrafast" : ""}`;
        const r = await fetch(`${SIGN_SPEAK_WORKER}/realtime/session?${q}`, { method: "POST" });
        return { r, a: (await r.json().catch(() => ({}))) as Partial<Mint> & { code?: string } };
      };
      let { r, a } = await mint();
      // the last session's slot can take a moment to free: one more try
      if (r.status === 429 && (a.code === "already_live" || a.code === "busy")) {
        await wait(SLOT_RETRY_MS);
        if (!alive) return;
        ({ r, a } = await mint());
      }
      const viaWorker = a.proxied === true && !!a.call_url?.startsWith(`${SIGN_SPEAK_WORKER}/realtime/call?`);
      if (!r.ok || !a.call_url || (!a.secret && !viaWorker)) throw new Error(refusal(a.code));
      if (!alive) {
        if (a.session_id) void freeSession(a.session_id);
        return;
      }
      const pc = new RTCPeerConnection({ iceServers: a.ice_servers ?? [] });
      const dc = pc.createDataChannel("sign-speak-events");
      const told = new Set<string>();
      const me: Call = { pc, dc, callUrl: null, requestId: undefined, sessionId: a.session_id, timer: 0, admitted: false, hasAvatar: false, render: null };
      current = me;
      if (opts.turns && opts.avatar) {
        pc.ontrack = (e) => {
          if (e.track.kind !== "video" || current !== me) return;
          me.hasAvatar = true;
          on.avatar?.(new MediaStream([e.track]));
        };
      }
      dc.onmessage = (e) => {
        let msg: { type?: string; item_id?: string; segments?: Array<{ id?: string; text?: string; status?: string }>; text?: string; error?: { code?: string; fatal?: boolean } };
        try {
          msg = JSON.parse(String(e.data));
        } catch {
          return;
        }
        if (current !== me) return;
        if (msg.type === "session.admitted") {
          me.admitted = true;
          on.state("reading");
          // (in turns a message that is already being signed starts here; otherwise `begin` starts it)
          if (!opts.turns || signing) sendEvent(dc, { type: "slr.start" });
          admitWaiters.forEach((w) => w());
          admitWaiters.clear();
        } else if (msg.type === "slg.render.started") {
          const r = me.render;
          if (!r) return;
          clearTimeout(r.gap);
          clearTimeout(r.giveUp);
          if (!r.started) {
            r.started = true;
            r.start({ done: new Promise<void>((res) => (r.finish = res)) });
          }
        } else if (msg.type === "slg.render.done") {
          const r = me.render;
          // (a long text is signed a sentence at a time: the next one starts as this one ends)
          if (r) r.gap = window.setTimeout(() => endRender(me), SIGN_GAP_MS);
        } else if (msg.type === "slr.transcript.delta" || msg.type === "slr.transcript.done") {
          // Each event carries the utterance's segments so far. A segment is
          // told once, the moment it is final (in continuous reading that is
          // mid-stream); the rest is shown as still changing.
          const done = msg.type === "slr.transcript.done";
          const item = msg.item_id ?? "item";
          const segs = msg.segments ?? [];
          const moving: string[] = [];
          segs.forEach((s, i) => {
            const key = `${item}|${s.id ?? i}`;
            const text = (s.text ?? "").trim();
            if (!text) return;
            logReading({ session: me.sessionId ?? "", call: callId(me.callUrl), request: me.requestId, item, seg: String(s.id ?? i), status: done ? "final" : (s.status ?? "partial"), text });
            if (done || s.status === "final") {
              if (!told.has(key)) {
                told.add(key);
                on.final(text);
              }
            } else moving.push(text);
          });
          if (done && !segs.length && msg.text?.trim()) logReading({ session: me.sessionId ?? "", call: callId(me.callUrl), request: me.requestId, item, seg: "text", status: "final", text: msg.text.trim() });
          if (done && !segs.length && msg.text?.trim() && !told.has(`${item}|text`)) {
            told.add(`${item}|text`);
            on.final(msg.text.trim());
          }
          on.preview(moving.join(" "));
          if (done && opts.turns) {
            awaiting = false;
            on.settled?.();
          } else if (done) sendEvent(dc, { type: "slr.start" }); // keep reading
        } else if (msg.type === "error") {
          // (in turns, a start or stop that came at the wrong moment is not the call failing)
          if (opts.turns && !msg.error?.fatal) return;
          on.state("error", msg.error?.code ?? "error");
        }
      };
      pc.addTransceiver("audio");
      const track = stream.getVideoTracks()[0];
      if (!track) throw new Error("No camera picture to read.");
      const sender = pc.addTrack(track, stream);
      await pc.setLocalDescription(await pc.createOffer());
      await new Promise<void>((res) => {
        if (pc.iceGatheringState === "complete") return res();
        const to = setTimeout(res, ICE_GATHER_MS);
        pc.addEventListener("icegatheringstatechange", () => {
          if (pc.iceGatheringState === "complete") {
            clearTimeout(to);
            res();
          }
        });
      });
      // (stopped while the network paths were gathered: stop() has given the session back, and nothing more is sent)
      if (!alive || current !== me) return;
      const c = await fetch(a.call_url, {
        method: "POST",
        headers: a.secret ? { Authorization: `Bearer ${a.secret}`, "Content-Type": "application/sdp" } : { "Content-Type": "application/sdp" },
        body: pc.localDescription!.sdp,
      });
      if (c.status !== 201) throw new Error("Sign-Speak could not be reached.");
      const loc = c.headers.get("Location");
      me.callUrl = loc && !viaWorker ? new URL(loc, "https://api.sign-speak.com").toString() : null;
      me.requestId = c.headers.get("request-id") ?? undefined;
      await pc.setRemoteDescription({ type: "answer", sdp: await c.text() });
      // Sign-Speak reads a small picture several times faster than a large one, as
      // accurately (its guide: about 640 × 480). The camera stays at full size for
      // this device's own reading; only what is sent is made smaller.
      try {
        const high = track.getSettings().height ?? 480;
        const params = sender.getParameters();
        if (high > SEND_HEIGHT && params.encodings?.[0]) {
          // (a whole-number step from the usual camera sizes: 1080 → 360, 720 → 360 high, 640 wide)
          params.encodings[0].scaleResolutionDownBy = Math.max(1, Math.floor(high / SEND_HEIGHT + 0.75));
          (params as RTCRtpSendParameters & { degradationPreference?: string }).degradationPreference = "maintain-framerate";
          await sender.setParameters(params);
        }
      } catch {
        // sent at full size
      }
      // a fresh session a little before this one runs out (in turns, between
      // messages: it waits up to 12 s more for a message or the avatar to finish)
      const renew = (slack: number) => {
        if (current !== me) return;
        if (slack > 0 && (signing || awaiting || me.render)) {
          me.timer = window.setTimeout(() => renew(slack - 1), 1000);
          return;
        }
        void hangUp().then(() => open());
      };
      me.timer = window.setTimeout(() => renew(opts.turns ? RENEW_SLACK_S : 0), Math.max(10, (a.max_seconds ?? SESSION_DEFAULT_S) - (opts.turns ? RENEW_LEAD_TURNS_S : RENEW_LEAD_S)) * 1000);
    } catch (e) {
      void hangUp();
      if (alive) on.state("error", e instanceof Error ? e.message : "Sign-Speak could not be reached.");
    }
  }

  const say = (ev: Record<string, unknown>) => {
    const c = current;
    if (c?.admitted) sendEvent(c.dc, ev);
  };

  void open();
  return {
    stop() {
      alive = false;
      signing = false;
      admitWaiters.forEach((w) => w());
      admitWaiters.clear();
      if (current) {
        try {
          sendEvent(current.dc, { type: "slr.stop" });
        } catch {
          /* closing */
        }
      }
      void hangUp();
      on.state("stopped");
    },
    begin() {
      if (!opts.turns || signing || !alive) return;
      signing = true;
      // (the frames from just before, so the first sign is whole)
      say({ type: "slr.start", preroll_frames: PREROLL_FRAMES });
    },
    end() {
      if (!opts.turns || !signing) return;
      signing = false;
      if (current?.admitted) {
        awaiting = true;
        say({ type: "slr.stop" });
      }
    },
    awaiting: () => awaiting,
    canSign: () => !!opts.turns && !!opts.avatar && alive && !!current?.admitted && current.hasAvatar && !current.render,
    async sign(text) {
      if (!opts.turns || !opts.avatar || !alive) return null;
      if (!current?.admitted) {
        await new Promise<void>((res) => {
          const w = () => {
            clearTimeout(to);
            res();
          };
          const to = window.setTimeout(() => {
            admitWaiters.delete(w);
            res();
          }, SIGN_ADMIT_MS);
          admitWaiters.add(w);
        });
      }
      const c = current;
      if (!alive || !c?.admitted || !c.hasAvatar || c.render || c.dc.readyState !== "open") return null;
      return new Promise<LiveSigning | null>((start) => {
        const r: Render = { start, finish: () => undefined, started: false, gap: 0, giveUp: 0 };
        r.giveUp = window.setTimeout(() => {
          if (c.render !== r) return;
          say({ type: "slg.cancel" });
          endRender(c);
        }, SIGN_START_MS);
        c.render = r;
        say({ type: "slg.render", text: text.slice(0, LIVE_TEXT_MAX) });
      });
    },
  };
}
