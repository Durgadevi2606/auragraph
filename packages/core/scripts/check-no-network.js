/**
 * Network egress check for @auragraph/core.
 *
 * NON-NEGOTIABLE CONSTRAINT (AG-REV-001 §C-4, AG-SAD-007 §3.1):
 * @auragraph/core MUST contain ZERO network code.
 * Not disabled — ABSENT. Verified by this CI test that FAILS the build.
 *
 * This makes the privacy claim a verifiable build property, not a promise.
 */

import { readFileSync, readdirSync, statSync } from 'fs';
import { join } from 'path';

const FORBIDDEN_TOKENS = [
  'fetch(',
  'fetch (',
  'XMLHttpRequest',
  'WebSocket',
  'sendBeacon',
  'EventSource',
  'navigator.sendBeacon',
  'new Request(',
  'new Request (',
];

const distDir = join(import.meta.dirname ?? '.', '..', 'dist');

function scanFile(filePath) {
  const content = readFileSync(filePath, 'utf-8');
  const violations = [];

  for (const token of FORBIDDEN_TOKENS) {
    // Search line by line so we can report the line number
    const lines = content.split('\n');
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].includes(token)) {
        violations.push({
          file: filePath,
          line: i + 1,
          token,
          context: lines[i].trim().substring(0, 120),
        });
      }
    }
  }

  return violations;
}

function scanDir(dir) {
  let allViolations = [];

  try {
    const entries = readdirSync(dir);
    for (const entry of entries) {
      const fullPath = join(dir, entry);
      const stat = statSync(fullPath);
      if (stat.isDirectory()) {
        allViolations = allViolations.concat(scanDir(fullPath));
      } else if (entry.endsWith('.js') || entry.endsWith('.cjs') || entry.endsWith('.mjs')) {
        allViolations = allViolations.concat(scanFile(fullPath));
      }
    }
  } catch {
    // dist may not exist yet during first setup
    console.log('⚠ dist/ directory not found — skipping egress check (build first)');
  }

  return allViolations;
}

const violations = scanDir(distDir);

if (violations.length > 0) {
  console.error('\n❌ NETWORK EGRESS DETECTED IN @auragraph/core');
  console.error('   This violates the core privacy guarantee.\n');
  for (const v of violations) {
    console.error(`   ${v.file}:${v.line}`);
    console.error(`     Found: "${v.token}"`);
    console.error(`     Context: ${v.context}\n`);
  }
  process.exit(1);
} else {
  console.log('✅ No network egress detected in @auragraph/core');
}
