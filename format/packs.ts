/**
 * Signing packs: who signs for Mission Control.
 *
 * Every line the crew signs is kept as motion, one file a line. A pack is one
 * complete set of those files from one signing system: Sign-Speak's is built
 * in (./lines), and any other system that can sign English text into a video
 * of a signer can supply its own (./packs/<id>/, built by scripts/a2a-pack.ts).
 * The game plays a pack on the pilot's device; it never calls the system that
 * made it.
 */

/** the version of the pack layout this game reads */
export const PACK_FORMAT = 1;
export const BUILT_IN = "sign-speak";

export type PackManifest = {
  format: number;
  /** lower-case letters, digits and hyphens; the folder's name */
  id: string;
  /** shown to the pilot */
  name: string;
  /** who made the signing, and under what terms */
  credit: string;
  /** a page about the signing system */
  url?: string;
  /** the language signed; the built-in script is written for ASL */
  language: string;
  /** which release of this pack; the catalog keeps one file a version */
  version?: number;
};

export const SIGN_SPEAK: PackManifest = {
  format: PACK_FORMAT,
  id: BUILT_IN,
  name: "Sign-Speak",
  credit: "Signed by Sign-Speak's generation API",
  url: "https://sign-speak.com",
  language: "ASL",
};

/** a pack's id: also its folder's name and, in the catalog, the start of its file's name */
export const PACK_ID = /^[a-z0-9][a-z0-9-]{1,31}$/;
const ID = PACK_ID;

// Packs now come from other companies, through the catalog, so everything a
// pack says is bounded. The limits are generous for honest packs: the longest
// built-in line is under 9 seconds and 260 frames.
/** frames in one line: 3 minutes at 30 a second */
export const MAX_FRAMES = 5400;
/** and its length in milliseconds */
export const MAX_SPAN_MS = 180_000;
/** joint angles in a hand; must equal N_ANGLES in handModel.ts (packs.test.ts checks). Written out here because this file ships alone in the kit. */
export const HAND_ANGLES = 21;
/** face scores: ARKit has 52; room for a model with a few more */
const MAX_FACE = 64;
/** numbers in one frame, all told; a built-in frame has under 200 */
const MAX_FRAME_NUMBERS = 512;
/** how many problems are reported; past a few, the pack is plainly not ready */
const MAX_PROBLEMS = 5;

const TEXT_LIMITS: Record<string, number> = { name: 60, credit: 140, language: 40, url: 200 };
// control characters could hide text; angle brackets have no place in a name and only invite markup
// eslint-disable-next-line no-control-regex
const BAD_TEXT = /[\u0000-\u001f\u007f<>]/;

/** what is wrong with a manifest; empty when it can be installed */
export function manifestProblems(m: unknown): string[] {
  const out: string[] = [];
  if (!m || typeof m !== "object" || Array.isArray(m)) return ["pack.json is not an object"];
  const p = m as Record<string, unknown>;
  if (p.format !== PACK_FORMAT) out.push(`format must be ${PACK_FORMAT}`);
  if (typeof p.id !== "string" || !ID.test(p.id)) out.push("id must be 2 to 32 lower-case letters, digits or hyphens");
  if (p.id === BUILT_IN) out.push(`id "${BUILT_IN}" is the built-in pack`);
  for (const k of ["name", "credit", "language"]) if (typeof p[k] !== "string" || !(p[k] as string).trim()) out.push(`${k} is missing`);
  if (p.url !== undefined && (typeof p.url !== "string" || !/^https:\/\//.test(p.url))) out.push("url must start with https://");
  for (const [k, max] of Object.entries(TEXT_LIMITS)) {
    const v = p[k];
    if (typeof v !== "string") continue;
    if (v.length > max) out.push(`${k} must be at most ${max} characters`);
    if (BAD_TEXT.test(v)) out.push(`${k} must not hold control characters or angle brackets`);
  }
  if (p.version !== undefined && !(Number.isInteger(p.version) && (p.version as number) > 0)) out.push("version must be a whole number above 0");
  return out;
}

const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
/** exactly `n` finite numbers */
const nums = (v: unknown, n: number): boolean => Array.isArray(v) && v.length === n && v.every(finite);
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/** how many numbers a value holds, giving up past `cap` or when it nests too deep; a non-finite number counts as too many */
function size(v: unknown, cap: number, depth = 0): number {
  if (depth > 6) return Infinity;
  if (typeof v === "number") return Number.isFinite(v) ? 1 : Infinity;
  if (Array.isArray(v) || isObj(v)) {
    let n = 0;
    for (const x of Array.isArray(v) ? v : Object.values(v)) {
      n += size(x, cap, depth + 1);
      if (n > cap) return Infinity;
    }
    return n;
  }
  return 0;
}

function armProblem(a: unknown): string | null {
  if (a === null) return null;
  if (!isObj(a)) return "an arm must be an object or null";
  if (!nums(a.sh, 3)) return "an arm's sh must be 3 numbers";
  if (a.hd !== undefined && a.hd !== null && !nums(a.hd, 3)) return "an arm's hd must be 3 numbers or null";
  if (a.elbow !== undefined && a.elbow !== null && !nums(a.elbow, 2)) return "an arm's elbow must be 2 numbers or null";
  for (const k of ["elbowSure", "face"]) if (a[k] !== undefined && !finite(a[k])) return `an arm's ${k} must be a number`;
  return null;
}

function handProblem(h: unknown): string | null {
  if (h === null) return null;
  if (!isObj(h)) return "a hand must be an object or null";
  if (!nums(h.rot, 4)) return "a hand's rot must be 4 numbers";
  if (!nums(h.angles, HAND_ANGLES)) return `a hand's angles must be ${HAND_ANGLES} numbers`;
  if (h.err !== undefined && !finite(h.err)) return "a hand's err must be a number";
  return null;
}

function faceProblem(v: unknown, what: string): string | null {
  if (v === null || v === undefined) return null;
  if (!Array.isArray(v) || v.length > MAX_FACE || !v.every(finite)) return `${what} must be null or at most ${MAX_FACE} numbers`;
  return null;
}

/** what is wrong with one frame, or null */
function frameProblem(f: unknown, last: number): string | null {
  if (!isObj(f)) return "not an object";
  if (!finite(f.t) || f.t < last || f.t > MAX_SPAN_MS) return "t must be a number that never goes back";
  if (!nums(f.torso, 2)) return "torso must be 2 numbers";
  if (f.head === undefined) return "torso, head, arms and hands are required";
  if (f.head !== null && !nums(f.head, 4)) return "head must be null or 4 numbers";
  const face = faceProblem(f.face, "face");
  if (face) return face;
  if (f.brow !== undefined && f.brow !== null && !nums(f.brow, 2)) return "brow must be null or 2 numbers";
  if (!isObj(f.arms) || !isObj(f.hands)) return "torso, head, arms and hands are required";
  for (const side of ["left", "right"] as const) {
    const a = armProblem(f.arms[side] ?? null) ?? handProblem(f.hands[side] ?? null);
    if (a) return `${side}: ${a}`;
  }
  // everything else in a frame (pair, body, sway...) is free in shape but bounded in size
  if (size(f, MAX_FRAME_NUMBERS) > MAX_FRAME_NUMBERS) return `holds more than ${MAX_FRAME_NUMBERS} numbers, or one that is not finite`;
  return null;
}

/** what is wrong with one line's motion; empty when it will play. At most a few problems are named. */
export function lineProblems(c: unknown): string[] {
  if (!isObj(c)) return ["not an object"];
  const clip = c as { poses?: unknown; neutral?: unknown; spanMs?: unknown; withHands?: unknown };
  const out: string[] = [];
  if (!Array.isArray(clip.poses) || clip.poses.length < 2) return ["poses must hold at least two frames"];
  if (clip.poses.length > MAX_FRAMES) return [`poses must hold at most ${MAX_FRAMES} frames`];
  if (!finite(clip.spanMs) || !(clip.spanMs > 0) || clip.spanMs > MAX_SPAN_MS) out.push(`spanMs must be a positive number up to ${MAX_SPAN_MS}`);
  if (typeof clip.withHands !== "number") out.push("withHands is missing");
  else if (!Number.isInteger(clip.withHands) || clip.withHands < 0 || clip.withHands > clip.poses.length) out.push("withHands must count frames");
  else if (clip.withHands === 0) out.push("no frame has a hand in it");
  if (!isObj(clip.neutral)) out.push("neutral is missing");
  else {
    const n = clip.neutral;
    if (n.head !== undefined && n.head !== null && !nums(n.head, 4)) out.push("neutral head must be null or 4 numbers");
    const face = faceProblem(n.face, "neutral face");
    if (face) out.push(face);
    if (n.brow !== undefined && n.brow !== null && !nums(n.brow, 2)) out.push("neutral brow must be null or 2 numbers");
  }
  let last = -Infinity;
  for (const [i, f] of (clip.poses as unknown[]).entries()) {
    if (out.length >= MAX_PROBLEMS) break;
    const bad = frameProblem(f, last);
    if (bad) {
      out.push(`frame ${i}: ${bad}`);
      // one broken frame usually means the rest are broken the same way; name the next kind of problem only
      if (bad.startsWith("t ")) break;
    } else last = (f as { t: number }).t;
  }
  return out.slice(0, MAX_PROBLEMS);
}

/** which lines of the script a pack does not have */
export const missingLines = (script: readonly string[], have: ReadonlySet<string>): string[] => script.filter((id) => !have.has(id));

/** the pack to play: the one asked for if it is installed, else the built-in one */
export const choosePack = (installed: readonly PackManifest[], wanted: string | null | undefined): PackManifest =>
  installed.find((p) => p.id === wanted) ?? installed.find((p) => p.id === BUILT_IN) ?? SIGN_SPEAK;
