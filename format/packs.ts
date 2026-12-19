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
};

export const SIGN_SPEAK: PackManifest = {
  format: PACK_FORMAT,
  id: BUILT_IN,
  name: "Sign-Speak",
  credit: "Signed by Sign-Speak's generation API",
  url: "https://sign-speak.com",
  language: "ASL",
};

const ID = /^[a-z0-9][a-z0-9-]{1,31}$/;

/** what is wrong with a manifest; empty when it can be installed */
export function manifestProblems(m: unknown): string[] {
  const out: string[] = [];
  if (!m || typeof m !== "object") return ["pack.json is not an object"];
  const p = m as Record<string, unknown>;
  if (p.format !== PACK_FORMAT) out.push(`format must be ${PACK_FORMAT}`);
  if (typeof p.id !== "string" || !ID.test(p.id)) out.push("id must be 2 to 32 lower-case letters, digits or hyphens");
  if (p.id === BUILT_IN) out.push(`id "${BUILT_IN}" is the built-in pack`);
  for (const k of ["name", "credit", "language"]) if (typeof p[k] !== "string" || !(p[k] as string).trim()) out.push(`${k} is missing`);
  if (p.url !== undefined && (typeof p.url !== "string" || !/^https:\/\//.test(p.url))) out.push("url must start with https://");
  return out;
}

/** what is wrong with one line's motion; empty when it will play */
export function lineProblems(c: unknown): string[] {
  if (!c || typeof c !== "object") return ["not an object"];
  const clip = c as { poses?: unknown; neutral?: unknown; spanMs?: unknown; withHands?: unknown };
  const out: string[] = [];
  if (!Array.isArray(clip.poses) || clip.poses.length < 2) return ["poses must hold at least two frames"];
  if (typeof clip.spanMs !== "number" || !(clip.spanMs > 0)) out.push("spanMs must be a positive number");
  if (typeof clip.withHands !== "number") out.push("withHands is missing");
  else if (clip.withHands === 0) out.push("no frame has a hand in it");
  if (!clip.neutral || typeof clip.neutral !== "object") out.push("neutral is missing");
  let last = -1;
  for (const [i, f] of (clip.poses as Record<string, unknown>[]).entries()) {
    if (!f || typeof f.t !== "number" || f.t < last) {
      out.push(`frame ${i}: t must be a number that never goes back`);
      break;
    }
    last = f.t;
    if (!f.arms || !f.hands || !Array.isArray(f.torso) || !Array.isArray(f.head)) {
      out.push(`frame ${i}: torso, head, arms and hands are required`);
      break;
    }
  }
  return out;
}

/** which lines of the script a pack does not have */
export const missingLines = (script: readonly string[], have: ReadonlySet<string>): string[] => script.filter((id) => !have.has(id));

/** the pack to play: the one asked for if it is installed, else the built-in one */
export const choosePack = (installed: readonly PackManifest[], wanted: string | null | undefined): PackManifest =>
  installed.find((p) => p.id === wanted) ?? installed.find((p) => p.id === BUILT_IN) ?? SIGN_SPEAK;
