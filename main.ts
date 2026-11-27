// Token Radar (radar-2): the entrypoint the grader runs.
//
// Reads the sealed DefiLlama snapshot (default /input/snapshot.json), scores the
// pre-token protocols with the model in lib/model.ts, and writes the ranked board,
// the dashboard dataset, the dashboard itself, the screenshots and the dossier
// the judge reads into the output directory (default /output, or
// MAKEFUN_OUTPUT_DIR when set). Node 22, standard library only, no network.
//
//   MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json
//
// The run is deterministic: same snapshot in, same bytes out. Anything the gate
// would refuse (a board missing watchlist rows, a bad rank order, a farm step
// outside 20..600 characters) stops the run with a non-zero exit instead of
// writing a board the scorer would reject.

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardIssue, buildRadar, dataScript, parseSnapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const REPO_ROOT = fileURLToPath(new URL('.', import.meta.url));

// The scorer's caps, as main.ts needs them: the dossier text cap shapes the
// bytes the judge reads; the screenshot and dashboard caps only refuse.
const TEXT_MAX_BYTES = 65_536;
const SCREENSHOT_LIMIT = { max: 4, max_bytes: 524_288 };
const DASHBOARD_LIMIT = { max_files: 400, max_bytes: 4_194_304 };
const SHOT_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;
/** The screenshot gate's own limits: each image at most 512 KiB, long edge at most
 * 1440 px, short edge at least 800 px. The dossier's caps refuse an oversize
 * file, but a wrong shape only fails the gate, so check the shape here too. */
const SHOT_MAX_BYTES = 524_288;
const SHOT_LONG_EDGE = 1440;
const SHOT_SHORT_EDGE = 800;

/** A PNG's pixel size out of its IHDR chunk, or null when it is not a PNG. */
function pngSize(bytes: Buffer): { width: number; height: number } | null {
  if (bytes.length < 33 || bytes.readUInt32BE(0) !== 0x89504e47 || bytes.readUInt32BE(4) !== 0x0d0a1a0a) return null;
  if (bytes.toString('ascii', 12, 16) !== 'IHDR') return null;
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

/** The value after `--name value` or `--name=value`, else `fallback`. */
function flag(name: string, fallback: string): string {
  const i = process.argv.indexOf(`--${name}`);
  if (i >= 0 && i + 1 < process.argv.length) return process.argv[i + 1]!;
  const joined = process.argv.find((a) => a.startsWith(`--${name}=`));
  return joined === undefined ? fallback : joined.slice(name.length + 3);
}

/** Stop the run with a message on stderr and a non-zero exit. */
function fail(message: string): never {
  process.stderr.write(`token-radar: ${message}\n`);
  process.exit(1);
}

const inputArg = flag('input', '/input');
const snapshotPath = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
if (!existsSync(snapshotPath)) {
  fail(`no snapshot at ${snapshotPath}: pass --input <snapshot.json|directory> or mount the sealed /input`);
}
const outDir = flag('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const snapshot = parseSnapshot(readFileSync(snapshotPath, 'utf8'));
const { board, radar } = buildRadar(snapshot);
const problem = boardIssue(board, snapshot);
if (problem !== null) fail(`the model wrote a board the gate refuses: ${problem}`);

mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'board.json'), `${JSON.stringify({ rows: board })}\n`);
writeFileSync(join(outDir, 'data.js'), dataScript(radar));

/** Copy a directory's regular files into `to`, skipping dotfiles; return the names copied. */
function copyDir(from: string, to: string): string[] {
  if (!existsSync(from)) return [];
  mkdirSync(to, { recursive: true });
  const names: string[] = [];
  for (const name of readdirSync(from)) {
    if (name.startsWith('.')) continue;
    const path = join(from, name);
    if (!statSync(path).isFile()) continue;
    copyFileSync(path, join(to, name));
    names.push(name);
  }
  return names;
}

const dashFiles = copyDir(join(REPO_ROOT, 'dashboard'), join(outDir, 'dashboard'));
const shots = copyDir(join(REPO_ROOT, 'screenshots'), join(outDir, 'screenshots'));
if (shots.length < 3) {
  fail(`screenshots/ holds ${shots.length} image${shots.length === 1 ? '' : 's'}: hand in 3, the board, a detail view and a filtered view`);
}
for (const name of shots) {
  if (!SHOT_NAME.test(name)) fail(`screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters`);
  const bytes = readFileSync(join(outDir, 'screenshots', name));
  if (bytes.length > SHOT_MAX_BYTES) fail(`screenshots/${name} is ${bytes.length} bytes, over the 512 KiB a screenshot may be`);
  const size = pngSize(bytes);
  if (size === null) fail(`screenshots/${name} is not a PNG`);
  const longEdge = Math.max(size.width, size.height);
  const shortEdge = Math.min(size.width, size.height);
  if (longEdge > SHOT_LONG_EDGE || shortEdge < SHOT_SHORT_EDGE) {
    fail(`screenshots/${name} is ${size.width}x${size.height}: the long edge must be at most ${SHOT_LONG_EDGE} px and the short edge at least ${SHOT_SHORT_EDGE} px`);
  }
}

// The dossier is written last: the scorer rebuilds it from this /output and
// compares it byte for byte, so what is written here is what is graded.
writeFileSync(
  join(outDir, 'dossier.json'),
  buildDossier(outDir, { text_max_bytes: TEXT_MAX_BYTES, screenshots: SCREENSHOT_LIMIT, dashboard: DASHBOARD_LIMIT }),
);

process.stdout.write(
  `token-radar: ${snapshot.protocols.length} protocols, ${snapshot.watchlist.length} on the watchlist, ` +
    `${board.length} rows scored (${radar.early_size} early, ${radar.live_size} live set aside)\n` +
    `token-radar: wrote ${join(outDir, 'board.json')}, ${join(outDir, 'data.js')}, ` +
    `${join(outDir, 'dashboard')} (${dashFiles.length} files), ${join(outDir, 'screenshots')} ` +
    `(${shots.length} images) and ${join(outDir, 'dossier.json')}\n`,
);
