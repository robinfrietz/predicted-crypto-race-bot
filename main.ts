// Batam Momentum — sandbox entrypoint (Node 22, standard library only).
// The live bot runs on the entrant's own machine (node/bot.mjs) against
// predicted.gg paper markets. This sandbox program only hands the signed
// bind receipt (PREDICTED.json) to the grader, byte for byte.

import { copyFileSync, mkdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const botDir = process.env.MAKEFUN_BOT_DIR ?? '/bot';
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const source = join(botDir, 'PREDICTED.json');
const target = join(outputDir, 'PREDICTED.json');

mkdirSync(outputDir, { recursive: true });
const size = statSync(source).size;
if (size === 0 || size > 16384) {
  console.error(`PREDICTED.json has implausible size ${size}`);
  process.exit(1);
}
copyFileSync(source, target);
console.log(`copied PREDICTED.json (${size} bytes) to ${target}`);
