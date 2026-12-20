// Saltwind Courier — hand-in program.
// Copies game/ and screenshots/ to the output directory and writes
// dossier.json with buildDossier from the kit vendor library.
import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const rootDir = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const gameDir = join(rootDir, 'game');
const screenshotsDir = join(rootDir, 'screenshots');

mkdirSync(outputDir, { recursive: true });
cpSync(gameDir, join(outputDir, 'game'), { recursive: true });
cpSync(screenshotsDir, join(outputDir, 'screenshots'), { recursive: true });

const dossierBytes = buildDossier(rootDir, { text_max_bytes: 163840 });
writeFileSync(join(outputDir, 'dossier.json'), dossierBytes);
console.log('Saltwind Courier handed in: game/, screenshots/, dossier.json -> ' + outputDir);
