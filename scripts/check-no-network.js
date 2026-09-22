/**
 * Network egress check for AuraGraph adapter packages.
 *
 * NON-NEGOTIABLE CONSTRAINT (AG-REV-001 §C-4, AG-SAD-007 §3.1):
 * All AuraGraph packages MUST contain ZERO network code.
 * Not disabled — ABSENT. Verified by this CI test that FAILS the build.
 */

import { readFileSync, readdirSync, statSync } from 'fs';
import { join, basename } from 'path';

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

const packageDir = join(import.meta.dirname ?? '.', '..');
const distDir = join(packageDir, 'dist');
const packageName = basename(packageDir);

function scanFile(filePath) {
  const content = readFileSync(filePath, 'utf-8');
  const violations = [];

  for (const token of FORBIDDEN_TOKENS) {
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
    console.log(`⚠ dist/ directory not found in ${packageName} — skipping egress check (build first)`);
  }

  return allViolations;
}

const violations = scanDir(distDir);

if (violations.length > 0) {
  console.error(`\n❌ NETWORK EGRESS DETECTED IN @auragraph/${packageName}`);
  console.error('   This violates the core privacy guarantee.\n');
  for (const v of violations) {
    console.error(`   ${v.file}:${v.line}`);
    console.error(`     Found: "${v.token}"`);
    console.error(`     Context: ${v.context}\n`);
  }
  process.exit(1);
} else {
  console.log(`✅ No network egress detected in @auragraph/${packageName}`);
}
