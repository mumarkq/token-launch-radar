// Launch Radar's runner: one sealed snapshot in, one board out, in one place.
//
//   node main.ts [--input kit/input/snapshot.json] [--output out]
//
// With no flags it reads /input/snapshot.json and writes /output, the paths the
// harness gives it. It reads nothing else and writes nothing outside the output
// directory, and two runs on the same snapshot produce identical bytes: no
// clock, no randomness, no network, every output in a fixed order.
//
// It writes, in the output directory:
//   board.json     the ranked board: 200 rows, every watchlist slug covered
//   dashboard/     the page's source, with data.js built from the same board
//   screenshots/   the three screenshots the dossier covers
//   dossier.json   what buildDossier writes from dashboard/ and screenshots/
//
// Every file it writes is mode 0644, readable by every user.

import { chmodSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-board.ts';
import { boardIssue, buildRadar, dataScript, parseSnapshot } from './lib/model.ts';

/** The flags main.ts takes, each with a default the harness gives. */
interface Options {
  input: string;
  output: string;
}

const ROOT = dirname(fileURLToPath(import.meta.url));

/** The output's files, each named by its relative path. */
const OUTPUT_FILES = ['board.json', 'dossier.json'];

/** A usage line for a bad invocation. */
function usage(): string {
  return 'usage: node main.ts [--input <snapshot.json>] [--output <dir>]';
}

/** The flags from argv, or the harness's defaults. */
function parseArgs(argv: string[]): Options {
  const input = process.env.MAKEFUN_INPUT ?? '/input/snapshot.json';
  const output = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
  const opts: Options = { input, output };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (arg === '--input' && i + 1 < argv.length) opts.input = argv[++i]!;
    else if (arg === '--output' && i + 1 < argv.length) opts.output = argv[++i]!;
    else if (arg === '--help' || arg === '-h') {
      process.stdout.write(`${usage()}\n`);
      process.exit(0);
    } else throw new Error(`${usage()}: unknown argument ${arg}`);
  }
  return opts;
}

/** Every file under a directory, by relative path. */
function walk(dir: string, base = ''): string[] {
  const out: string[] = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const rel = base === '' ? e.name : `${base}/${e.name}`;
    if (e.isDirectory()) out.push(...walk(join(dir, e.name), rel));
    else if (e.isFile()) out.push(rel);
  }
  return out.sort();
}

/** A copy that keeps the bytes and the mode 0644. */
function copyTree(src: string, dest: string): void {
  mkdirSync(dest, { recursive: true });
  for (const rel of walk(src)) {
    const to = join(dest, rel);
    mkdirSync(dirname(to), { recursive: true });
    const bytes = readFileSync(join(src, rel));
    writeFileSync(to, bytes);
    chmodSync(to, 0o644);
  }
}

/** A JSON file, written with a fixed spelling so two runs agree byte for byte. */
function writeJson(path: string, value: unknown): void {
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
  chmodSync(path, 0o644);
}

/** A text file, written with a fixed spelling and mode 0644. */
function writeText(path: string, text: string): void {
  writeFileSync(path, text, 'utf8');
  chmodSync(path, 0o644);
}

/** The run: read the snapshot, score it, and write the whole output directory. */
function main(): void {
  const opts = parseArgs(process.argv.slice(2));
  const inputPath = resolve(opts.input);
  const outputDir = resolve(opts.output);
  if (!existsSync(inputPath)) throw new Error(`no snapshot at ${inputPath}: pass --input <snapshot.json>`);
  const snapshot = parseSnapshot(readFileSync(inputPath, 'utf8'));
  const { board, radar } = buildRadar(snapshot);
  const issue = boardIssue(board, snapshot);
  if (issue !== null) throw new Error(`the board is not one the gate takes: ${issue}`);

  mkdirSync(outputDir, { recursive: true });
  mkdirSync(join(outputDir, 'dashboard'), { recursive: true });
  mkdirSync(join(outputDir, 'screenshots'), { recursive: true });

  writeJson(join(outputDir, 'board.json'), board);
  writeText(join(outputDir, 'dashboard', 'data.js'), dataScript(radar));

  const pageDir = join(ROOT, 'dashboard');
  if (!existsSync(pageDir)) throw new Error(`no dashboard/ beside main.ts at ${pageDir}`);
  for (const rel of walk(pageDir)) {
    if (rel === 'data.js') continue;
    const to = join(outputDir, 'dashboard', rel);
    mkdirSync(dirname(to), { recursive: true });
    writeFileSync(to, readFileSync(join(pageDir, rel)));
    chmodSync(to, 0o644);
  }

  const shotsDir = join(ROOT, 'screenshots');
  if (!existsSync(shotsDir)) throw new Error(`no screenshots/ beside main.ts at ${shotsDir}`);
  const shots = walk(shotsDir).filter((n) => !n.startsWith('.'));
  if (shots.length === 0) throw new Error('screenshots/ holds no image: the first is the cover');
  copyTree(shotsDir, join(outputDir, 'screenshots'));

  const dossier = buildDossier(outputDir, { text_max_bytes: 65_536 });
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
  chmodSync(join(outputDir, 'dossier.json'), 0o644);

  const sizes = OUTPUT_FILES.map((f) => `${f} ${statSync(join(outputDir, f)).size} bytes`).join(', ');
  const dashBytes = walk(join(outputDir, 'dashboard')).reduce((n, f) => n + statSync(join(outputDir, 'dashboard', f)).size, 0);
  process.stdout.write(
    `board: ${board.length} rows (${radar.watchlist_size} watchlist, ${radar.early_size} early), ` +
      `top ${board[0]!.slug} $${board[0]!.implied_value_usd.toLocaleString('en-US')} implied, ` +
      `dashboard ${dashBytes} bytes, ${shots.length} screenshots, ${sizes}\n`,
  );
}

main();
