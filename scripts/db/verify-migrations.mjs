#!/usr/bin/env node
/**
 * Learnova Static Migration & Schema-Drift Guard
 *
 * Verifies:
 * 1. Sequential migration numbering from 001..N with zero gaps or duplicates.
 * 2. Paired rollback scripts for all migrations >= 011.
 * 3. Every SECURITY DEFINER function (full statement, no truncation, comments stripped)
 *    pins an explicit `SET search_path = ...`.
 * 4. Every migration file is non-empty.
 */
import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_DIR = path.resolve(__dirname, '../../packages/db/migrations');

/**
 * Strips SQL comments (-- and /* ... *\/) and dollar-quoted / single-quoted literals
 * from SQL so top-level statements and function attributes (including attributes
 * placed after `$$ LANGUAGE ...` on arbitrarily long functions) can be inspected
 * without false positives from comments or string literals.
 */
export function stripCommentsAndBodies(sql) {
  let out = '';
  let i = 0;
  const n = sql.length;

  while (i < n) {
    // Line comment
    if (sql[i] === '-' && sql[i + 1] === '-') {
      while (i < n && sql[i] !== '\n') i++;
      out += ' ';
      continue;
    }
    // Block comment
    if (sql[i] === '/' && sql[i + 1] === '*') {
      i += 2;
      while (i < n && !(sql[i] === '*' && sql[i + 1] === '/')) i++;
      i += 2;
      out += ' ';
      continue;
    }
    // Single-quoted literal
    if (sql[i] === "'") {
      i++;
      while (i < n) {
        if (sql[i] === "'" && sql[i + 1] === "'") {
          i += 2;
        } else if (sql[i] === "'") {
          i++;
          break;
        } else {
          i++;
        }
      }
      out += " '' ";
      continue;
    }
    // Dollar-quoted block ($tag$...$tag$)
    if (sql[i] === '$') {
      const m = sql.slice(i).match(/^\$([A-Za-z0-9_]*)\$/);
      if (m) {
        const tag = m[0];
        const closeIdx = sql.indexOf(tag, i + tag.length);
        if (closeIdx !== -1) {
          i = closeIdx + tag.length;
          out += ' $$BODY$$ ';
          continue;
        }
      }
    }
    out += sql[i];
    i++;
  }
  return out;
}

/**
 * Scans complete CREATE [OR REPLACE] FUNCTION ...; statements without truncation.
 * Returns names of any SECURITY DEFINER functions missing `SET search_path = ...`.
 */
export function findUnpinnedSecurityDefinerFunctions(sql) {
  const cleaned = stripCommentsAndBodies(sql);
  const statements = cleaned.split(';');
  const unpinned = [];

  for (const stmt of statements) {
    const fnMatch = stmt.match(/\bCREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+([^\s(]+)/i);
    if (!fnMatch) continue;
    const fnName = fnMatch[1];
    const isSecDef = /\bSECURITY\s+DEFINER\b/i.test(stmt);
    const hasSearchPath = /\bSET\s+search_path\s*=/i.test(stmt);
    if (isSecDef && !hasSearchPath) {
      unpinned.push(fnName);
    }
  }

  return unpinned;
}

export function auditMigrationsDirectory(migrationsDir = MIGRATIONS_DIR) {
  const entries = fs.readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort();
  const forwardFiles = entries.filter((f) => !f.endsWith('_rollback.sql'));
  const rollbackFiles = new Set(entries.filter((f) => f.endsWith('_rollback.sql')));

  const errors = [];
  const seenPrefixes = new Set();

  if (forwardFiles.length === 0) {
    errors.push('No forward migration SQL files found.');
  }

  for (let idx = 0; idx < forwardFiles.length; idx++) {
    const file = forwardFiles[idx];
    const match = file.match(/^(\d{3})_([a-z0-9_]+)\.sql$/);
    if (!match) {
      errors.push(`Invalid migration filename format: ${file}`);
      continue;
    }

    const prefix = match[1];
    const num = Number.parseInt(prefix, 10);
    const expectedNum = idx + 1;

    if (seenPrefixes.has(prefix)) {
      errors.push(`Duplicate migration prefix '${prefix}': ${file}`);
    }
    seenPrefixes.add(prefix);

    if (num !== expectedNum) {
      errors.push(
        `Out-of-order or missing migration: expected ${String(expectedNum).padStart(3, '0')}_*.sql before ${file}`
      );
    }

    if (num >= 11) {
      const expectedRollback = file.replace(/\.sql$/, '_rollback.sql');
      if (!rollbackFiles.has(expectedRollback)) {
        errors.push(`Missing paired rollback script for ${file}: expected ${expectedRollback}`);
      }
    }

    const fullPath = path.join(migrationsDir, file);
    const sql = fs.readFileSync(fullPath, 'utf8');
    if (sql.trim().length < 20) {
      errors.push(`Migration ${file} appears empty or truncated.`);
    }

    const unpinned = findUnpinnedSecurityDefinerFunctions(sql);
    for (const fnName of unpinned) {
      errors.push(`SECURITY DEFINER function ${fnName} in ${file} is missing SET search_path.`);
    }
  }

  return {
    forwardCount: forwardFiles.length,
    rollbackCount: rollbackFiles.size,
    forwardFiles,
    errors,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = auditMigrationsDirectory();
  console.log(
    `[verify-migrations] Checked ${result.forwardCount} forward migrations and ${result.rollbackCount} rollback scripts.`
  );
  if (result.errors.length > 0) {
    console.error('[verify-migrations] FAILED:\n - ' + result.errors.join('\n - '));
    process.exit(1);
  }
  console.log('[verify-migrations] PASSED: sequence, rollbacks (>=011), and full-function SECURITY DEFINER search_path verified.');
}
