// Token Radar entrypoint (token-radar-01), hand-written for this entry.
// Node 22, standard library only, no network.
//
// What it does, in order:
//   1. finds the sealed DefiLlama snapshot (--input <file|dir>, default /input)
//   2. scores every pre-token protocol with the radar-2 model in lib/model.ts
//   3. refuses to hand in a board the gate would refuse (boardIssue)
//   4. writes board.json and data.js, copies dashboard/ and screenshots/
//      next to them, and finishes with dossier.json, which the scorer
//      rebuilds from the same output and compares byte for byte
//
// Local run: MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardIssue, buildRadar, dataScript, parseSnapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const repoDir = fileURLToPath(new URL('.', import.meta.url));

// Caps from the competition gate: dossier text budget, screenshot count/size.
const DOSSIER_TEXT_MAX = 65536;
const SHOT_RULES = { max: 4, max_bytes: 524288 };
const SHOT_NAME_OK = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

function fail(message: string, code: number): never {
  process.stderr.write('token radar: ' + message + '\n');
  process.exit(code);
}

// Reads "--name value" or "--name=value" from argv, else the fallback.
function opt(name: string, fallback: string): string {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--' + name && i + 1 < args.length) return args[i + 1];
    if (args[i].startsWith('--' + name + '=')) return args[i].slice(name.length + 3);
  }
  return fallback;
}

// Copies the regular, non-hidden files of one folder into another and
// returns the names it copied, in directory order.
function copyFolder(fromDir: string, toDir: string): string[] {
  const names: string[] = [];
  if (!existsSync(fromDir)) return names;
  mkdirSync(toDir, { recursive: true });
  for (const entry of readdirSync(fromDir)) {
    if (entry.charAt(0) === '.') continue;
    const src = join(fromDir, entry);
    if (statSync(src).isFile()) {
      copyFileSync(src, join(toDir, entry));
      names.push(entry);
    }
  }
  return names;
}

function main(): void {
  const inputGiven = opt('input', '/input');
  const snapshotPath = inputGiven.endsWith('.json') ? inputGiven : join(inputGiven, 'snapshot.json');
  if (!existsSync(snapshotPath)) {
    fail('no snapshot at ' + snapshotPath + ': pass --input <snapshot.json|directory> or mount the sealed /input', 2);
  }
  const outDir = opt('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

  const snapshot = parseSnapshot(readFileSync(snapshotPath, 'utf8'));
  const built = buildRadar(snapshot);
  const board = built.board;
  const radar = built.radar;

  const problem = boardIssue(board, snapshot);
  if (problem !== null) {
    fail('the model wrote a board the gate refuses: ' + problem, 1);
  }

  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, 'board.json'), JSON.stringify({ rows: board }) + '\n');
  writeFileSync(join(outDir, 'data.js'), dataScript(radar));

  copyFolder(join(repoDir, 'dashboard'), join(outDir, 'dashboard'));
  const shots = copyFolder(join(repoDir, 'screenshots'), join(outDir, 'screenshots'));
  if (shots.length < 3) {
    fail('screenshots/ holds ' + shots.length + ' image(s): hand in 3, the board, a detail view and a filtered view', 1);
  }
  for (const name of shots) {
    if (!SHOT_NAME_OK.test(name)) {
      fail('screenshots/' + name + ': a name is letters, digits and . _ -, 1 to 128 characters', 1);
    }
  }

  // Written last on purpose: the scorer rebuilds the dossier from this
  // output folder and compares bytes, so nothing may change after it.
  const dossier = buildDossier(outDir, {
    text_max_bytes: DOSSIER_TEXT_MAX,
    screenshots: SHOT_RULES,
    dashboard: { max_files: 400, max_bytes: 4194304 },
  });
  writeFileSync(join(outDir, 'dossier.json'), dossier);

  process.stdout.write(
    'token radar: ' + snapshot.protocols.length + ' protocols, ' + snapshot.watchlist.length +
    ' on the watchlist, ' + board.length + ' rows scored (' + radar.early_size + ' early, ' +
    radar.live_size + ' live set aside)\n' +
    'token radar: wrote ' + join(outDir, 'board.json') + ', ' + join(outDir, 'data.js') + ', ' +
    join(outDir, 'dashboard') + ' (3 files), ' + join(outDir, 'screenshots') + ' (' + shots.length +
    ' images) and ' + join(outDir, 'dossier.json') + '\n'
  );
}

main();
