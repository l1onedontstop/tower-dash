#!/usr/bin/env node

/**
 * verify-meta.mjs — GDD v3.4 meta-progression data-layer verification.
 *
 * Orchestrates:
 *   1. tsc --noEmit type-check (zero errors required)
 *   2. Runtime assertion suite via tsx (scripts/verify-meta-asserts.ts)
 *
 * Usage: node scripts/verify-meta.mjs
 */

import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

let failures = 0;

function header(text) {
  console.log(`\n${'='.repeat(60)}`);
  console.log(`  ${text}`);
  console.log(`${'='.repeat(60)}`);
}

function run(label, cmd, cwd = ROOT) {
  try {
    const out = execSync(cmd, { cwd, stdio: 'pipe', timeout: 30_000 });
    console.log(`  PASS  ${label}`);
    return out.toString().trim();
  } catch (err) {
    failures++;
    console.log(`  FAIL  ${label}`);
    const stderr = err.stderr?.toString() ?? err.message;
    if (stderr) console.log(`        ${stderr.replace(/\n/g, '\n        ')}`);
    return null;
  }
}

// ── 1. TypeScript type-check ──────────────────────────────────
header('1. tsc --noEmit');
run('TypeScript compilation (zero errors)', 'npx tsc --noEmit');

// ── 2. Runtime assertions via tsx ─────────────────────────────
header('2. Runtime assertions (tsx)');
const assertsFile = join(__dirname, 'verify-meta-asserts.ts');
run('Runtime assertions', `npx tsx ${assertsFile}`);

// ── Summary ───────────────────────────────────────────────────
header('VERDICT');
if (failures === 0) {
  console.log('  ALL CHECKS PASSED — data layer ready for C2 integration.');
  process.exit(0);
} else {
  console.log(`  ${failures} check(s) FAILED. Fix before handing off to integration.`);
  process.exit(1);
}
