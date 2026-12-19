/**
 * A log of everything Sign-Speak reads from the camera, kept in this browser
 * only (Anthony, 2026-12-16).
 *
 * The words shown while you sign are Sign-Speak's guesses, and they change as
 * it reads. Some guesses have held names and organizations nobody signed, so
 * every change is kept here, partial guesses included, to document and report
 * them. The readings go straight from the browser to Sign-Speak, so this is
 * the only place they can be kept; nothing here is sent anywhere. Download it
 * from the page, or read `window.__talk.readingLog()`.
 */

export type ReadingEntry = {
  /** when it arrived, ISO time */
  at: string;
  /** our own session id (the worker's budget slot) */
  session: string;
  /** Sign-Speak's call id, from the Location header when the call opened, so a report can name the call */
  call?: string;
  /** Sign-Speak's request id for the call (the request-id header when the call opened) */
  request?: string;
  /** the utterance and the segment within it */
  item: string;
  seg: string;
  /** "final" once Sign-Speak settled on it; anything else is a guess still changing */
  status: string;
  text: string;
};

const KEY = "a2a-reading-log";
/** about a day of steady signing; the oldest go first */
const MAX = 4000;

let cache: ReadingEntry[] | null = null;
/** the last text kept for each segment, so only changes are kept */
const lastText = new Map<string, string>();

function load(): ReadingEntry[] {
  if (cache) return cache;
  try {
    const raw = window.localStorage.getItem(KEY);
    cache = raw ? (JSON.parse(raw) as ReadingEntry[]) : [];
  } catch {
    cache = [];
  }
  return cache;
}

let saveTimer = 0;
function save() {
  if (saveTimer) return;
  saveTimer = window.setTimeout(() => {
    saveTimer = 0;
    try {
      window.localStorage.setItem(KEY, JSON.stringify(load()));
    } catch {
      // full: keep the newer half
      cache = load().slice(-Math.floor(MAX / 2));
      try {
        window.localStorage.setItem(KEY, JSON.stringify(cache));
      } catch {
        /* private mode */
      }
    }
  }, 400);
}

/** keep one segment's text, if it changed since it was last kept */
export function logReading(e: Omit<ReadingEntry, "at">): void {
  if (typeof window === "undefined") return;
  const k = `${e.session}|${e.item}|${e.seg}`;
  const was = lastText.get(k);
  if (was === `${e.status}|${e.text}`) return;
  lastText.set(k, `${e.status}|${e.text}`);
  const all = load();
  all.push({ at: new Date().toISOString(), ...e });
  if (all.length > MAX) all.splice(0, all.length - MAX);
  save();
}

export const readingLog = (): ReadingEntry[] => [...load()];

export function clearReadingLog(): void {
  cache = [];
  lastText.clear();
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    /* private mode */
  }
}

/** the log as a file to download */
export function readingLogFile(): Blob {
  const entries = load();
  const doc = {
    about:
      "Everything Sign-Speak's live reading returned on this browser in A2A Chat, partial guesses included. status 'final' is what Sign-Speak settled on; any other status is a guess still changing.",
    page: typeof window !== "undefined" ? window.location.origin + window.location.pathname : "",
    exported: new Date().toISOString(),
    count: entries.length,
    entries,
  };
  return new Blob([JSON.stringify(doc, null, 2)], { type: "application/json" });
}
