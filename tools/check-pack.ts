/**
 * Check a pack folder before you send it or open it in Pack Studio.
 *
 *   npx tsx tools/check-pack.ts path/to/your-pack
 *
 * The folder holds pack.json and lines/<id>.json. This runs the same checker
 * the game runs (format/packs.ts) and reports which lines of the script are
 * missing. It reads files and prints; it changes nothing and sends nothing.
 */
import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { lineProblems, manifestProblems, missingLines } from "../format/packs";

/** a line file larger than this is refused unread: the longest line the game accepts is far smaller */
const MAX_LINE_BYTES = 16 * 1024 * 1024;

const dir = process.argv[2];
if (!dir || !existsSync(join(dir, "pack.json"))) {
  console.error("Give the folder that holds pack.json:  npx tsx tools/check-pack.ts path/to/your-pack");
  process.exit(2);
}

const here = dirname(fileURLToPath(import.meta.url));
const script = (JSON.parse(readFileSync(join(here, "../script.json"), "utf8")) as { id: string }[]).map((l) => l.id);

const read = (path: string): unknown => {
  if (statSync(path).size > MAX_LINE_BYTES) throw new Error("file is larger than 16 MB");
  return JSON.parse(readFileSync(path, "utf8"));
};

let bad = 0;
const say = (where: string, problems: string[]) => {
  for (const p of problems) console.log(`  ${where}: ${p}`);
  bad += problems.length;
};

try {
  say("pack.json", manifestProblems(read(join(dir, "pack.json"))));
} catch (e) {
  say("pack.json", [`could not be read (${(e as Error).message})`]);
}

const linesDir = join(dir, "lines");
const files = existsSync(linesDir) ? readdirSync(linesDir).filter((f) => f.endsWith(".json")) : [];
const have = new Set<string>();
for (const f of files.sort()) {
  const id = f.slice(0, -5);
  if (!script.includes(id)) {
    say(`lines/${f}`, ["is not a line of the script"]);
    continue;
  }
  try {
    const problems = lineProblems(read(join(linesDir, f)));
    if (problems.length) say(`lines/${f}`, problems);
    else have.add(id);
  } catch (e) {
    say(`lines/${f}`, [`could not be read (${(e as Error).message})`]);
  }
}

const missing = missingLines(script, have);
console.log(`${have.size} of ${script.length} lines will play.`);
if (missing.length) console.log(`Not signed yet (${missing.length}): ${missing.slice(0, 12).join(", ")}${missing.length > 12 ? ", ..." : ""}`);
if (bad) {
  console.log(`${bad} problem${bad === 1 ? "" : "s"} to fix.`);
  process.exit(1);
}
console.log(missing.length ? "No problems in the lines you have. The game plays Sign-Speak's signing for the rest." : "The pack is complete and passes every check.");
